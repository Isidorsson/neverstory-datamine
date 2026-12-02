// Where each map marker's name goes: the first free spot above, below or one line further up.

export const MARKER_FONT = 20;
export const AREA_FONT = 26;
const ABOVE = -20;
/** In order of preference. */
const OFFSETS = [ABOVE, 34, ABOVE - MARKER_FONT - 2] as const;
/** Average glyph width as a share of the font size, a little wide to leave a gap between names. */
const GLYPH_WIDTH = 0.55;

export type MapLabel = { x: number; y: number; text: string };
type Box = { left: number; right: number; top: number; bottom: number };

const boxOf = ({ x, y, text }: MapLabel, font: number): Box => {
  const half = (text.length * font * GLYPH_WIDTH) / 2;
  return { left: x - half, right: x + half, top: y - font, bottom: y };
};

const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** The vertical offset of every marker's label, in marker order. */
export function labelOffsets(markers: MapLabel[], areas: MapLabel[]): number[] {
  const taken = areas.map((area) => boxOf(area, AREA_FONT));
  return markers.map((marker) => {
    const at = (offset: number) => boxOf({ ...marker, y: marker.y + offset }, MARKER_FONT);
    const offset = OFFSETS.find((o) => !taken.some((box) => overlaps(box, at(o)))) ?? ABOVE;
    taken.push(at(offset));
    return offset;
  });
}
