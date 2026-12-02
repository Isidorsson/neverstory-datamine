import tempfile
import unittest
from pathlib import Path

from neverstory_mine.planner_sources import changed_planner_sources, referenced_names


def write(root: Path, relative: str, text: str) -> None:
    path = root / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


class PlannerSourcesTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_names_come_from_file_names_members_and_camel_case_words(self):
        write(self.root / "skills", "formulas.ts", "// Projectile.cs caps bursts; CombatMath.Offensive; PlayerStats / PlayerMana\nconst x = 1;")
        write(self.root / "skills", "skills.test.ts", "// TestOnlyThing.cs")
        names = referenced_names(self.root / "skills")
        self.assertTrue({"Projectile", "CombatMath", "PlayerStats", "PlayerMana"} <= names)
        self.assertNotIn("TestOnlyThing", names)

    def test_names_are_collected_from_every_folder(self):
        write(self.root / "skills", "formulas.ts", "// Projectile.cs")
        write(self.root / "clientMath", "experience.ts", "// Experience.cs")
        names = referenced_names(self.root / "skills", self.root / "clientMath")
        self.assertTrue({"Projectile", "Experience"} <= names)

    def test_reports_changed_added_and_removed_referenced_files_only(self):
        old, new = self.root / "old", self.root / "new"
        write(old, "Combat/PlayerCombat.cs", "int a = 1;")
        write(new, "Combat/PlayerCombat.cs", "int a = 2;")
        write(old, "Combat/Projectile.cs", "same")
        write(new, "Combat/Projectile.cs", "same")
        write(old, "UI/ShopWindow.cs", "old")
        write(new, "UI/ShopWindow.cs", "new")
        write(new, "Combat/CombatMath.cs", "added")
        write(old, "Combat/PlayerMana.cs", "removed")
        names = {"PlayerCombat", "Projectile", "CombatMath", "PlayerMana"}
        self.assertEqual(
            changed_planner_sources(old, new, names),
            ["Combat/CombatMath.cs", "Combat/PlayerCombat.cs", "Combat/PlayerMana.cs"],
        )


if __name__ == "__main__":
    unittest.main()
