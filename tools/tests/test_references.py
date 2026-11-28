import unittest
from types import SimpleNamespace

from neverstory_mine.references import describe_reference, resolve_references


class ResolveReferencesTest(unittest.TestCase):
    def setUp(self):
        self.file = SimpleNamespace(name="resources.assets",
                                    externals=[SimpleNamespace(path="library/sharedassets0.assets")])
        self.names = {("resources.assets", 5): "Sprite:icon", ("sharedassets0.assets", 7): "MonoBehaviour:CLS_mage"}

    def test_null_reference(self):
        self.assertIsNone(describe_reference({"m_FileID": 0, "m_PathID": 0}, self.file, self.names))

    def test_local_and_external_references(self):
        self.assertEqual(describe_reference({"m_FileID": 0, "m_PathID": 5}, self.file, self.names), "Sprite:icon")
        self.assertEqual(describe_reference({"m_FileID": 1, "m_PathID": 7}, self.file, self.names),
                         "MonoBehaviour:CLS_mage")

    def test_unknown_object_falls_back_to_file_and_id(self):
        self.assertEqual(describe_reference({"m_FileID": 1, "m_PathID": 99}, self.file, self.names),
                         "sharedassets0.assets#99")

    def test_unknown_file_id_does_not_raise(self):
        self.assertEqual(describe_reference({"m_FileID": 9, "m_PathID": 3}, self.file, self.names),
                         "resources.assets:file9#3")

    def test_nested_values_and_header_fields(self):
        data = {"m_Script": {"m_FileID": 0, "m_PathID": 5}, "icons": [{"m_FileID": 0, "m_PathID": 5}],
                "blob": b"\x01\xff"}
        self.assertEqual(resolve_references(data, self.file, self.names), {"icons": ["Sprite:icon"], "blob": "01ff"})


if __name__ == "__main__":
    unittest.main()
