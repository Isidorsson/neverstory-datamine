import json
import tempfile
import unittest
from pathlib import Path

from neverstory_mine.game import GameInstall, parse_boot_config, parse_unity_version
from neverstory_mine.output import UniqueNames, record_diff, record_step, safe_filename


class GameTest(unittest.TestCase):
    def test_unity_version_from_header(self):
        header = b"\x00\x00\x00\x00\x00\x00\x16\x00" + b"6000.6.2f1\x00" + b"\x00" * 8
        self.assertEqual(parse_unity_version(header), "6000.6.2f1")

    def test_missing_unity_version_raises(self):
        with self.assertRaises(ValueError):
            parse_unity_version(b"\x00" * 32)

    def test_boot_config(self):
        config = parse_boot_config("gfx-jobs=1\nbuild-guid=abc123\nnot a pair\n")
        self.assertEqual(config["build-guid"], "abc123")
        self.assertNotIn("not a pair", config)


class OutputTest(unittest.TestCase):
    def test_safe_filename(self):
        self.assertEqual(safe_filename('a/b:c*?"', "x"), "a_b_c___")
        self.assertEqual(safe_filename(" .. ", "fallback"), "fallback")

    def test_unique_names_add_path_id_on_case_insensitive_repeat(self):
        names = UniqueNames()
        self.assertEqual(names.claim("Icon", 1, ".png"), "Icon.png")
        self.assertEqual(names.claim("icon", 2, ".png"), "icon_2.png")



class ManifestTest(unittest.TestCase):
    def setUp(self):
        self.snapshot = Path(tempfile.mkdtemp())
        install = GameInstall(Path("."), Path("."), "0.1.2", "6000.6.2f1", "guid", ())
        record_step(self.snapshot, install, "data", {"types": 3})

    def manifest(self) -> dict:
        return json.loads((self.snapshot / "manifest.json").read_text(encoding="utf-8"))

    def test_record_step_writes_the_game_and_keeps_other_steps(self):
        record_step(self.snapshot, GameInstall(Path("."), Path("."), "0.1.2", "6000.6.2f1", "guid", ()), "code", {"files": 1})
        manifest = self.manifest()
        self.assertEqual(manifest["game"], {"client_version": "0.1.2", "unity_version": "6000.6.2f1", "build_guid": "guid"})
        self.assertEqual(manifest["steps"]["data"]["types"], 3)
        self.assertEqual(manifest["steps"]["code"]["files"], 1)

    def test_record_diff_leaves_the_game_alone(self):
        before = self.manifest()["game"]
        record_diff(self.snapshot, "diff-from-0.1.1", {"changed": 2})
        manifest = self.manifest()
        self.assertEqual(manifest["game"], before)
        self.assertEqual(manifest["steps"]["diff-from-0.1.1"]["changed"], 2)
        self.assertIn("finished_at", manifest["steps"]["diff-from-0.1.1"])


if __name__ == "__main__":
    unittest.main()
