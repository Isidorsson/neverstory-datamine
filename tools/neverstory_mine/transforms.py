"""Local-to-world transform math for Unity's Transform hierarchy (pure functions)."""

from dataclasses import dataclass

Vec3 = tuple[float, float, float]
Quat = tuple[float, float, float, float]  # x, y, z, w


@dataclass(frozen=True)
class Pose:
    position: Vec3 = (0.0, 0.0, 0.0)
    rotation: Quat = (0.0, 0.0, 0.0, 1.0)
    scale: Vec3 = (1.0, 1.0, 1.0)


def compose(parent: Pose, local: Pose) -> Pose:
    """World pose of a child. Scale is component-wise, which ignores the shear Unity
    would produce under rotated non-uniform scale; fine for placement data."""
    scaled = tuple(p * s for p, s in zip(local.position, parent.scale))
    offset = rotate(parent.rotation, scaled)
    return Pose(
        position=tuple(p + o for p, o in zip(parent.position, offset)),
        rotation=multiply(parent.rotation, local.rotation),
        scale=tuple(p * s for p, s in zip(parent.scale, local.scale)),
    )


def multiply(a: Quat, b: Quat) -> Quat:
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return (
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
        aw * bw - ax * bx - ay * by - az * bz,
    )


def rotate(q: Quat, v: Vec3) -> Vec3:
    x, y, z, w = q
    conjugate = (-x, -y, -z, w)
    rx, ry, rz, _ = multiply(multiply(q, (*v, 0.0)), conjugate)
    return (rx, ry, rz)


def pose_from_transform(data: dict) -> Pose:
    p, r, s = data["m_LocalPosition"], data["m_LocalRotation"], data["m_LocalScale"]
    return Pose((p["x"], p["y"], p["z"]), (r["x"], r["y"], r["z"], r["w"]), (s["x"], s["y"], s["z"]))


def rounded(values, digits: int = 3) -> list[float]:
    return [round(v, digits) + 0.0 for v in values]  # + 0.0 turns -0.0 into 0.0
