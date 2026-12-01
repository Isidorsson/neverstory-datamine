import unittest

from neverstory_mine.schema import parse_source, resolve_field_types

SOURCE = '''
using System;

namespace DesertRPG.Quests;

[Flags]
public enum Services
{
\tNone = 0,
\tBank = 1,
\tShop = 1 << 1,
\tBoth = Bank | Shop
}

public enum Slot
{
\tHair,
\tTop,
\tBoots = 5,
\tCape
}

public class QuestDefinition : ScriptableObject
{
\t[Serializable]
\tpublic class Objective
\t{
\t\tpublic enum Kind
\t\t{
\t\t\tKill,
\t\t\tTalk
\t\t}

\t\tpublic Kind kind;

\t\tpublic int quantity = 1;
\t}

\t[Header("Who")]
\t[Tooltip("Empty = the \\"giver\\".")]
\tpublic NpcDefinition turnIn;

\tpublic List<Objective> objectives = new List<Objective> { };

\tpublic Slot[] slots;

\tpublic static int Count;

\tprivate const string Prefix = "QST_";

\tprivate const float SecondShare = 0.5f;

\tpublic const int MaxSteps = 3;

\t[Range(0f, 1f)]
\tpublic float share = 0.75f;

\tpublic float tiny = 1E-05f;

\tpublic int offset = -2;

\tpublic bool repeatable = true;

\tpublic string title = "x";

\tpublic string Label => "x";

\tpublic void Do()
\t{
\t\tint local = 0;
\t}
}
'''


class ParseSourceTest(unittest.TestCase):
    def setUp(self):
        self.enums, self.classes = parse_source(SOURCE)
        resolve_field_types(self.classes, self.enums)

    def test_enum_values_implicit_explicit_shift_and_or(self):
        self.assertEqual(self.enums["Slot"]["values"], {"0": "Hair", "1": "Top", "5": "Boots", "6": "Cape"})
        services = self.enums["Services"]
        self.assertTrue(services["flags"])
        self.assertEqual(services["values"], {"0": "None", "1": "Bank", "2": "Shop", "3": "Both"})

    def test_fields_lists_arrays_and_attributes(self):
        fields = self.classes["QuestDefinition"]["fields"]
        self.assertEqual(self.classes["QuestDefinition"]["base"], "ScriptableObject")
        self.assertEqual(fields["turnIn"], {"type": "NpcDefinition", "header": "Who", "tooltip": 'Empty = the "giver".'})
        self.assertEqual(fields["objectives"]["type"], "QuestDefinition.Objective[]")
        self.assertEqual(fields["slots"]["type"], "Slot[]")

    def test_static_const_properties_and_locals_are_skipped(self):
        self.assertEqual(set(self.classes["QuestDefinition"]["fields"]),
                         {"turnIn", "objectives", "slots", "share", "tiny", "offset", "repeatable", "title"})

    def test_literal_initializers_become_defaults(self):
        fields = self.classes["QuestDefinition"]["fields"]
        self.assertEqual(fields["share"], {"type": "float", "default": 0.75})
        self.assertEqual(fields["tiny"]["default"], 1e-05)
        self.assertEqual(fields["offset"]["default"], -2)
        self.assertIs(fields["repeatable"]["default"], True)
        self.assertEqual(self.classes["QuestDefinition.Objective"]["fields"]["quantity"]["default"], 1)
        self.assertNotIn("default", fields["title"])
        self.assertNotIn("default", fields["objectives"])
        self.assertNotIn("default", fields["turnIn"])

    def test_numeric_constants_are_recorded(self):
        self.assertEqual(self.classes["QuestDefinition"]["constants"],
                         {"SecondShare": {"type": "float", "value": 0.5}, "MaxSteps": {"type": "int", "value": 3}})
        self.assertNotIn("constants", self.classes["QuestDefinition.Objective"])

    def test_nested_types_are_qualified(self):
        objective = self.classes["QuestDefinition.Objective"]["fields"]
        self.assertEqual(objective["kind"]["type"], "QuestDefinition.Objective.Kind")
        self.assertEqual(self.enums["QuestDefinition.Objective.Kind"]["values"], {"0": "Kill", "1": "Talk"})


if __name__ == "__main__":
    unittest.main()
