import type { ShapeKind } from "./constants";

/**
 * Animated art: looping JB2A animations (public/art/, CC BY-NC-SA 4.0, see
 * public/art/CREDITS.md) shown on a spell shape instead of a drawn shader effect.
 * Each art option has a video for the shapes it suits; any other shape keeps the
 * drawn effect (the preset). Circles, squares and auras share the "round" video.
 *
 * Fit numbers come from where the animation sits inside its frame (measured over
 * the whole loop), as fractions of the frame:
 *  round: `fill` = share of the frame the effect covers (1 = edge to edge)
 *  cone / line: `x0`..`x1` = from the caster to the far end along the frame's width,
 *  `yfill` = share of the frame's height the effect covers across the area
 */

export interface ArtClip {
  file: string;
  w: number;
  h: number;
  fill?: number;
  x0?: number;
  x1?: number;
  yfill?: number;
}

export interface ArtOption {
  id: string;
  label: string;
  round?: ArtClip;
  cone?: ArtClip;
  line?: ArtClip;
}

const r = (file: string, w: number, fill = 1): ArtClip => ({ file, w, h: w, fill });

export const ART: ArtOption[] = [
  { id: "fireball", label: "Fireball", round: r("fireball", 800, 0.93) },
  {
    id: "fire-breath",
    label: "Fire breath",
    cone: { file: "fire-breath-cone", w: 800, h: 800, x0: 0.05, x1: 0.94, yfill: 0.87 },
    line: { file: "fire-breath-line", w: 1200, h: 400, x0: 0.03, x1: 0.95, yfill: 0.9 },
  },
  {
    id: "wall-of-fire",
    label: "Wall of fire",
    round: r("wall-fire-round", 400, 0.98),
    line: { file: "wall-fire-line", w: 500, h: 100, x0: 0.01, x1: 0.99, yfill: 0.39 },
  },
  { id: "lava", label: "Lava", line: { file: "lava-line", w: 1600, h: 600, x0: 0.07, x1: 0.93, yfill: 0.76 } },
  {
    id: "lightning",
    label: "Lightning",
    round: r("lightning-round", 700, 0.82),
    cone: { file: "lightning-cone", w: 800, h: 800, x0: 0.08, x1: 0.93, yfill: 0.64 },
  },
  { id: "storm", label: "Storm cloud", round: r("storm", 1000, 0.97) },
  { id: "sleet", label: "Sleet storm", round: r("sleet", 800, 0.97) },
  { id: "wind-wall", label: "Wind wall", line: { file: "wind-wall-line", w: 500, h: 100, x0: 0.01, x1: 0.99, yfill: 0.33 } },
  { id: "gust", label: "Gust of wind", line: { file: "gust-line", w: 1200, h: 200, x0: 0, x1: 1, yfill: 1 } },
  { id: "fog", label: "Fog cloud", round: r("fog", 800, 0.98) },
  { id: "stinking-cloud", label: "Stinking cloud", round: r("stinking-cloud", 800, 0.9) },
  { id: "darkness", label: "Darkness", round: r("darkness", 600, 0.99) },
  { id: "web", label: "Web", round: r("web", 400, 0.96) },
  { id: "entangle", label: "Entangle", round: r("entangle", 500, 0.92) },
  { id: "grease", label: "Grease", round: r("grease", 600, 0.9) },
  { id: "tentacles", label: "Black tentacles", round: r("tentacles", 600, 0.83) },
  { id: "daggers", label: "Cloud of daggers", round: r("daggers", 400, 0.93) },
  { id: "moonbeam", label: "Moonbeam", round: r("moonbeam", 400, 0.96) },
  { id: "guardians", label: "Spirit guardians", round: r("guardians", 600, 0.99) },
  { id: "bless", label: "Bless", round: r("bless", 400, 0.89) },
];

export function getArt(id: string | null | undefined): ArtOption | undefined {
  return id ? ART.find((a) => a.id === id) : undefined;
}

/** The clip for this art on this shape, or undefined (then the drawn effect is used) */
export function artClip(id: string | null | undefined, shape: ShapeKind): ArtClip | undefined {
  const art = getArt(id);
  if (!art) return undefined;
  if (shape === "cone") return art.cone;
  if (shape === "line") return art.line;
  return art.round;
}

/** Which shapes an art option has a video for, for the picker's badges */
export function artShapes(art: ArtOption): string {
  return [art.round && "○ □", art.cone && "◁", art.line && "━"].filter(Boolean).join(" ");
}
