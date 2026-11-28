import math
import unittest

from neverstory_mine.transforms import Pose, compose, pose_from_transform, rotate, rounded

HALF = math.sqrt(0.5)
YAW_90 = (0.0, HALF, 0.0, HALF)  # 90 degrees around +Y


class TransformsTest(unittest.TestCase):
    def assertVec(self, actual, expected):
        for a, e in zip(actual, expected):
            self.assertAlmostEqual(a, e, places=5)

    def test_rotate_90_degrees_around_y(self):
        self.assertVec(rotate(YAW_90, (1.0, 0.0, 0.0)), (0.0, 0.0, -1.0))

    def test_child_inherits_parent_translation_rotation_and_scale(self):
        parent = Pose(position=(10.0, 0.0, 0.0), rotation=YAW_90, scale=(2.0, 2.0, 2.0))
        child = compose(parent, Pose(position=(1.0, 0.0, 0.0)))
        self.assertVec(child.position, (10.0, 0.0, -2.0))
        self.assertVec(child.scale, (2.0, 2.0, 2.0))
        self.assertVec(child.rotation, YAW_90)

    def test_identity_parent_keeps_local_pose(self):
        local = Pose((1.0, 2.0, 3.0), YAW_90, (1.0, 3.0, 1.0))
        self.assertEqual(compose(Pose(), local), Pose(local.position, local.rotation, local.scale))

    def test_pose_from_transform_dict(self):
        data = {"m_LocalPosition": {"x": 1, "y": 2, "z": 3}, "m_LocalRotation": {"x": 0, "y": 0, "z": 0, "w": 1},
                "m_LocalScale": {"x": 1, "y": 1, "z": 1}}
        self.assertEqual(pose_from_transform(data).position, (1, 2, 3))

    def test_rounded_drops_negative_zero(self):
        self.assertEqual([str(v) for v in rounded([-0.0001, 1.23456])], ["0.0", "1.235"])


if __name__ == "__main__":
    unittest.main()
