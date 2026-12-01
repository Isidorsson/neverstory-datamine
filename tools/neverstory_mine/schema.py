"""Type info from the decompiled C#: enum names, the declared type, tooltip, header and literal
default of each serialized field, and each class's numeric constants. Lets consumers show
`slot: MainHand` instead of `slot: 6`, and fall back to the client's defaults where no scene says otherwise."""

import re
from dataclasses import dataclass, field
from pathlib import Path

from .output import write_json

STRING_LITERAL = re.compile(r'@?"(?:[^"\\]|\\.)*"|\'(?:[^\'\\]|\\.)*\'')
TYPE_DECL = re.compile(r"^(?:\w+\s+)*?(?P<kind>class|struct|enum)\s+(?P<name>\w+)(?:\s*:\s*(?P<base>[\w.]+))?")
FIELD_DECL = re.compile(
    r"^(?:public|private|protected|internal)\s+(?:readonly\s+)?(?P<type>[\w.]+(?:<[\w.]+>)?(?:\[\])?)\s+(?P<name>\w+)\s*(?:=(?!>)\s*(?P<init>.*))?;$"  # "=>" is an expression-bodied property
)
CONST_DECL = re.compile(r"^(?:(?:public|private|protected|internal)\s+)+const\s+(?P<type>\w+)\s+(?P<name>\w+)\s*=\s*(?P<init>[^;]+);$")
NUMBER_LITERAL = re.compile(r"^(?P<number>-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)[fFdDmMuUlL]*$")
ENUM_MEMBER = re.compile(r"^(?P<name>\w+)\s*(?:=\s*(?P<value>[^,]+?))?\s*,?$")
ATTRIBUTE_TEXT = re.compile(r'^\[(?P<attr>Tooltip|Header)\("(?P<text>(?:[^"\\]|\\.)*)"')
LIST_TYPE = re.compile(r"^List<(?P<item>[\w.]+)>$")


@dataclass
class TypeScope:
    kind: str
    name: str  # qualified for nested types: Outer.Inner
    depth: int  # brace depth inside this type's body
    base: str | None = None
    flags: bool = False
    fields: dict[str, dict] = field(default_factory=dict)
    constants: dict[str, dict] = field(default_factory=dict)
    members: dict[int, str] = field(default_factory=dict)
    next_value: int = 0


def extract_schema(code_dir: Path, out_path: Path) -> dict:
    enums, classes = {}, {}
    for source in sorted(code_dir.rglob("*.cs")):
        file_enums, file_classes = parse_source(source.read_text(encoding="utf-8", errors="replace"))
        enums.update(file_enums)
        classes.update(file_classes)
    resolve_field_types(classes, enums)
    write_json(out_path, {"enums": enums, "classes": classes})
    return {"enums": len(enums), "classes": len(classes)}


def parse_source(text: str) -> tuple[dict, dict]:
    enums, classes = {}, {}
    stack: list[TypeScope] = []
    pending: TypeScope | None = None
    attributes: list[str] = []
    depth = 0
    for raw_line in text.splitlines():
        line = raw_line.strip()
        code = STRING_LITERAL.sub('""', line)
        current = stack[-1] if stack and depth == stack[-1].depth else None
        if line.startswith("["):
            attributes.append(line)
        elif pending is None and (decl := TYPE_DECL.match(code)) and "(" not in code:
            outer = stack[-1].name + "." if stack else ""
            pending = TypeScope(decl["kind"], outer + decl["name"], depth + 1, decl["base"],
                                flags=any(a.startswith("[Flags") for a in attributes))
            attributes = []
        elif current is not None and current.kind == "enum" and line not in ("{", "}"):
            add_enum_member(current, code)
            attributes = []
        elif current is not None and (match := CONST_DECL.match(code)):
            if (value := parse_literal(match["init"])) is not None:
                current.constants[match["name"]] = {"type": match["type"], "value": value}
            attributes = []
        elif current is not None and (match := FIELD_DECL.match(code)) and not is_static(code):
            spec = {"type": normalize_type(match["type"]), **read_attributes(attributes)}
            if match["init"] is not None and (value := parse_literal(match["init"])) is not None:
                spec["default"] = value
            current.fields[match["name"]] = spec
            attributes = []
        elif line:
            attributes = []
        depth, stack, pending = track_braces(code, depth, stack, pending, enums, classes)
    return enums, classes


def track_braces(code, depth, stack, pending, enums, classes):
    for char in code:
        if char == "{":
            depth += 1
            if pending is not None and depth == pending.depth:
                stack.append(pending)
                pending = None
        elif char == "}":
            if stack and depth == stack[-1].depth:
                close_scope(stack.pop(), enums, classes)
            depth -= 1
    return depth, stack, pending


def close_scope(scope: TypeScope, enums: dict, classes: dict) -> None:
    if scope.kind == "enum":
        enums[scope.name] = {"flags": scope.flags, "values": {str(v): n for v, n in scope.members.items()}}
    else:
        classes[scope.name] = {"base": scope.base, "fields": scope.fields}
        if scope.constants:
            classes[scope.name]["constants"] = scope.constants


def add_enum_member(scope: TypeScope, code: str) -> None:
    match = ENUM_MEMBER.match(code.rstrip(","))
    if not match:
        return
    value = evaluate_enum_value(match["value"], scope) if match["value"] else scope.next_value
    if value is None:
        return
    scope.members.setdefault(value, match["name"])
    scope.next_value = value + 1


def evaluate_enum_value(expression: str, scope: TypeScope) -> int | None:
    expression = expression.strip().strip("()")
    if shift := re.fullmatch(r"(\d+)\s*<<\s*(\d+)", expression):
        return int(shift[1]) << int(shift[2])
    try:
        return int(expression, 0)
    except ValueError:
        pass
    by_name = {name: value for value, name in scope.members.items()}
    parts = [p.strip() for p in expression.split("|")]
    if all(p in by_name for p in parts):
        result = 0
        for part in parts:
            result |= by_name[part]
        return result
    return None


def parse_literal(expression: str) -> int | float | bool | None:
    """A number or bool written as a C# literal (`0.75f`, `-2`, `1E-05f`, `true`); anything else is None."""
    text = expression.strip()
    if text in ("true", "false"):
        return text == "true"
    if not (match := NUMBER_LITERAL.match(text)):
        return None
    number = match["number"]
    return float(number) if any(c in number for c in ".eE") or text[-1] in "fFdDmM" else int(number)


def is_static(code: str) -> bool:
    return " static " in f" {code} " or " const " in f" {code} "


def normalize_type(type_name: str) -> str:
    if match := LIST_TYPE.match(type_name):
        return match["item"] + "[]"
    return type_name


def read_attributes(attributes: list[str]) -> dict:
    found = {}
    for attribute in attributes:
        if match := ATTRIBUTE_TEXT.match(attribute):
            found[match["attr"].lower()] = match["text"].replace('\\"', '"')
    return found


def resolve_field_types(classes: dict, enums: dict) -> None:
    """Qualify nested type names: a field of type `Kind` inside `Quest.Objective` may mean `Quest.Objective.Kind`."""
    known = set(classes) | set(enums)
    for class_name, info in classes.items():
        scopes = class_name.split(".")
        for spec in info["fields"].values():
            base_type = spec["type"].removesuffix("[]")
            suffix = spec["type"][len(base_type):]
            candidates = [".".join(scopes[:i] + [base_type]) for i in range(len(scopes), -1, -1)]
            resolved = next((c for c in candidates if c in known), base_type)
            spec["type"] = resolved + suffix
