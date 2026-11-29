import json
import tempfile
import unittest
from pathlib import Path

from neverstory_mine.__main__ import run_diff
from neverstory_mine.diff import diff_code, diff_records, diff_settings, diff_snapshots, diff_values, write_diff


class DiffTest(unittest.TestCase):
    def test_added_removed_and_changed_records(self):
        old = {"SK_a": {"cooldown": 5, "_asset": "x#1"}, "SK_b": {"cooldown": 1}}
        new = {"SK_a": {"cooldown": 4, "_asset": "x#2"}, "SK_c": {"cooldown": 1}}
        result = diff_records(old, new)
        self.assertEqual(result["added"], ["SK_c"])
        self.assertEqual(result["removed"], ["SK_b"])
        self.assertEqual(result["changed"], {"SK_a": {"cooldown": [5, 4]}})  # _asset ignored

    def test_nested_paths(self):
        old = {"stats": {"defense": 3}, "entries": [{"chance": 0.1}]}
        new = {"stats": {"defense": 5}, "entries": [{"chance": 0.2}]}
        self.assertEqual(diff_values(old, new, ""), {"stats.defense": [3, 5], "entries[0].chance": [0.1, 0.2]})

    def test_list_length_change_reports_whole_list(self):
        self.assertEqual(diff_values({"a": [1]}, {"a": [1, 2]}, ""), {"a": [[1], [1, 2]]})

    def test_identical_records_have_no_changes(self):
        self.assertEqual(diff_records({"x": {"v": 1}}, {"x": {"v": 1}})["changed"], {})


def write(path: Path, content) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content if isinstance(content, str) else json.dumps(content), encoding="utf-8")


def scene(*placed: dict) -> dict:
    return {"scene": "S", "file": "f", "unity_path": "p", "object_count": len(placed), "placed": list(placed), "props": {}}


def placed(path: str, components: dict, position=(0, 0, 0)) -> dict:
    return {"path": path, "active": True, "position": list(position), "rotation": [0, 0, 0, 1], "components": components}


class SettingsDiffTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def test_component_field_changes_are_listed_per_object(self):
        write(self.tmp / "old/Core.json", scene(placed("Player", {"PlayerCombat": {"beltBasicSword": 12, "beltAtkBow": 15}})))
        write(self.tmp / "new/Core.json", scene(placed("Player", {"PlayerCombat": {"beltBasicSword": 13, "beltAtkBow": 15}})))
        self.assertEqual(
            diff_settings(self.tmp / "old", self.tmp / "new"),
            [{"scene": "Core", "object": "Player", "fields": {"PlayerCombat.beltBasicSword": [12, 13]}}],
        )

    def test_moved_objects_and_the_scene_index_are_ignored(self):
        write(self.tmp / "old/Core.json", scene(placed("Tree", {}, position=(1, 0, 0))))
        write(self.tmp / "new/Core.json", scene(placed("Tree", {}, position=(2, 0, 0))))
        write(self.tmp / "old/index.json", {"Core": {"objects": 1}})
        write(self.tmp / "new/index.json", {"Core": {"objects": 2}})
        self.assertEqual(diff_settings(self.tmp / "old", self.tmp / "new"), [])

    def test_repeated_object_paths_are_matched_in_order(self):
        old = scene(placed("Spawner", {"Spawn": {"count": 1}}), placed("Spawner", {"Spawn": {"count": 2}}))
        new = scene(placed("Spawner", {"Spawn": {"count": 1}}), placed("Spawner", {"Spawn": {"count": 3}}))
        write(self.tmp / "old/Core.json", old)
        write(self.tmp / "new/Core.json", new)
        self.assertEqual(
            diff_settings(self.tmp / "old", self.tmp / "new"),
            [{"scene": "Core", "object": "Spawner #2", "fields": {"Spawn.count": [2, 3]}}],
        )

    def test_missing_scenes_folder_means_no_settings(self):
        self.assertEqual(diff_settings(self.tmp / "none", self.tmp / "new"), [])


class CodeDiffTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def test_changed_added_and_removed_files_with_line_counts(self):
        write(self.tmp / "old/A/Same.cs", "a\nb\n")
        write(self.tmp / "new/A/Same.cs", "a\nb\n")
        write(self.tmp / "old/A/Edit.cs", "a\nb\nc\n")
        write(self.tmp / "new/A/Edit.cs", "a\nB\nc\nd\n")
        write(self.tmp / "old/A/Gone.cs", "x\ny\n")
        write(self.tmp / "new/A/New.cs", "z\n")
        write(self.tmp / "new/A/notes.txt", "not code\n")
        self.assertEqual(
            diff_code(self.tmp / "old", self.tmp / "new"),
            [
                {"path": "A/Edit.cs", "status": "changed", "added": 2, "removed": 1},
                {"path": "A/Gone.cs", "status": "removed", "added": 0, "removed": 2},
                {"path": "A/New.cs", "status": "added", "added": 1, "removed": 0},
            ],
        )


class SnapshotDiffTest(unittest.TestCase):
    def test_report_has_data_settings_and_code_and_the_summary_counts_them(self):
        tmp = Path(tempfile.mkdtemp())
        write(tmp / "old/data/SkillDefinition.json", [{"m_Name": "SK_a", "damage": 1}])
        write(tmp / "new/data/SkillDefinition.json", [{"m_Name": "SK_a", "damage": 2}])
        write(tmp / "old/scenes/Core.json", scene(placed("P", {"C": {"v": 1}})))
        write(tmp / "new/scenes/Core.json", scene(placed("P", {"C": {"v": 2}})))
        write(tmp / "old/code/X.cs", "a\n")
        write(tmp / "new/code/X.cs", "b\n")
        report = diff_snapshots(tmp / "old", tmp / "new")
        self.assertEqual(report["data"], {"SkillDefinition": {"added": [], "removed": [], "changed": {"SK_a": {"damage": [1, 2]}}}})
        self.assertEqual(len(report["settings"]), 1)
        self.assertEqual(len(report["code"]), 1)
        summary = write_diff(tmp / "old", tmp / "new", tmp / "diff.json")
        self.assertEqual(summary, {"types_changed": 1, "added": 0, "removed": 0, "changed": 1, "settings_changed": 1, "code_files_changed": 1})
        self.assertEqual(json.loads((tmp / "diff.json").read_text(encoding="utf-8")), report)


class RunDiffTest(unittest.TestCase):
    def test_diffs_an_older_snapshot_against_the_one_before_it(self):
        snapshots = Path(tempfile.mkdtemp())
        for version, damage in (("0.1.9", 1), ("0.1.10", 2), ("0.1.11", 3)):
            write(snapshots / version / "data/SkillDefinition.json", [{"m_Name": "SK_a", "damage": damage}])
        write(snapshots / "0.1.10/manifest.json", {"game": {"client_version": "0.1.10"}, "steps": {}})
        run_diff(snapshots, "0.1.10", None)
        report = json.loads((snapshots / "0.1.10/diff-from-0.1.9.json").read_text(encoding="utf-8"))
        self.assertEqual(report["data"]["SkillDefinition"]["changed"], {"SK_a": {"damage": [1, 2]}})
        manifest = json.loads((snapshots / "0.1.10/manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(manifest["game"], {"client_version": "0.1.10"})
        self.assertEqual(manifest["steps"]["diff-from-0.1.9"]["changed"], 1)


if __name__ == "__main__":
    unittest.main()
