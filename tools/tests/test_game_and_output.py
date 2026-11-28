import unittest

from neverstory_mine.game import parse_boot_config, parse_unity_version
from neverstory_mine.output import UniqueNames, safe_filename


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


if __name__ == "__main__":
    unittest.main()
