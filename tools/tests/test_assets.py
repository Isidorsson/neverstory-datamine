import unittest

from neverstory_mine.assets import rg16_image


class Rg16Test(unittest.TestCase):
    def test_channels_and_bottom_up_rows(self):
        # 1x2 image: bottom row (first in data) R=10 G=20, top row R=30 G=40
        image = rg16_image(bytes([10, 20, 30, 40]), 1, 2)
        self.assertEqual(image.mode, "RGB")
        self.assertEqual(image.getpixel((0, 0)), (30, 40, 0))
        self.assertEqual(image.getpixel((0, 1)), (10, 20, 0))


if __name__ == "__main__":
    unittest.main()
