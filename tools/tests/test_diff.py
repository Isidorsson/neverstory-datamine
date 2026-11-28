import unittest

from neverstory_mine.diff import diff_records, diff_values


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


if __name__ == "__main__":
    unittest.main()
