import type { ShapeKind } from "./constants";
import catalog from "./art-catalog.json";

/**
 * Animated art: looping animations (public/art/) shown on a spell shape instead
 * of a drawn shader effect. Most are JB2A's free content (CC BY-NC-SA 4.0, see
 * public/art/CREDITS.md); the Conjure Animals spirits are made for this
 * extension from Battle Tokens art. Each option has videos for the shapes it
 * suits; any other shape keeps the drawn effect (the preset). Circles, squares
 * and auras share the "round" videos.
 *
 * Fit numbers say where the animation sits inside its frame (measured over the
 * whole loop), as fractions of the frame:
 *  round: `fill` = share of the frame the effect covers (1 = edge to edge)
 *  cone / line: `x0`..`x1` = from the caster to the far end along the frame's width,
 *  `yfill` = share of the frame's height the effect covers across the area
 * Clips with `ft` exist in several lengths (beams, bolts); the closest to the
 * drawn length is used.
 */

export interface ArtClip {
  file: string;
  w: number;
  h: number;
  ft?: number;
  fill?: number;
  x0?: number;
  x1?: number;
  yfill?: number;
}

export interface ArtOption {
  id: string;
  label: string;
  group: string;
  round?: ArtClip[];
  cone?: ArtClip[];
  line?: ArtClip[];
}

const r = (file: string, w: number, fill = 1): ArtClip[] => [{ file, w, h: w, fill }];

/** Hand-tuned favourites (also keep the ids of spells drawn with the first version) */
const FEATURED: ArtOption[] = [
  { id: "conjure-animals-wolves", label: "Conjure animals (wolves)", group: "Featured", round: r("conjure-animals-wolves", 600, 0.97) },
  { id: "conjure-animals-beasts", label: "Conjure animals (beasts)", group: "Featured", round: r("conjure-animals-beasts", 600, 0.97) },
  { id: "conjure-animals-birds", label: "Conjure animals (birds)", group: "Featured", round: r("conjure-animals-birds", 600, 0.97) },
  { id: "conjure-animals-serpents", label: "Conjure animals (serpents)", group: "Featured", round: r("conjure-animals-serpents", 600, 0.97) },
  { id: "fireball", label: "Fireball", group: "Featured", round: r("fireball", 800, 0.93) },
  {
    id: "fire-breath",
    label: "Fire breath",
    group: "Featured",
    cone: [{ file: "fire-breath-cone", w: 800, h: 800, x0: 0.05, x1: 0.94, yfill: 0.87 }],
    line: [{ file: "fire-breath-line", w: 1200, h: 400, x0: 0.03, x1: 0.95, yfill: 0.9 }],
  },
  {
    id: "wall-of-fire",
    label: "Wall of fire",
    group: "Featured",
    round: r("wall-fire-round", 400, 0.98),
    line: [{ file: "wall-fire-line", w: 500, h: 100, x0: 0.01, x1: 0.99, yfill: 0.39 }],
  },
  { id: "lava", label: "Lava", group: "Featured", line: [{ file: "lava-line", w: 1600, h: 600, x0: 0.07, x1: 0.93, yfill: 0.76 }] },
  {
    id: "lightning",
    label: "Lightning",
    group: "Featured",
    round: r("lightning-round", 700, 0.82),
    cone: [{ file: "lightning-cone", w: 800, h: 800, x0: 0.08, x1: 0.93, yfill: 0.64 }],
  },
  { id: "storm", label: "Storm cloud", group: "Featured", round: r("storm", 1000, 0.97) },
  { id: "sleet", label: "Sleet storm", group: "Featured", round: r("sleet", 800, 0.97) },
  { id: "wind-wall", label: "Wind wall", group: "Featured", line: [{ file: "wind-wall-line", w: 500, h: 100, x0: 0.01, x1: 0.99, yfill: 0.33 }] },
  { id: "gust", label: "Gust of wind", group: "Featured", line: [{ file: "gust-line", w: 1200, h: 200, x0: 0, x1: 1, yfill: 1 }] },
  { id: "fog", label: "Fog cloud", group: "Featured", round: r("fog", 800, 0.98) },
  { id: "stinking-cloud", label: "Stinking cloud", group: "Featured", round: r("stinking-cloud", 800, 0.9) },
  { id: "darkness", label: "Darkness", group: "Featured", round: r("darkness", 600, 0.99) },
  { id: "web", label: "Web", group: "Featured", round: r("web", 400, 0.96) },
  { id: "entangle", label: "Entangle", group: "Featured", round: r("entangle", 500, 0.92) },
  { id: "grease", label: "Grease", group: "Featured", round: r("grease", 600, 0.9) },
  { id: "tentacles", label: "Black tentacles", group: "Featured", round: r("tentacles", 600, 0.83) },
  { id: "daggers", label: "Cloud of daggers", group: "Featured", round: r("daggers", 400, 0.93) },
  { id: "moonbeam", label: "Moonbeam", group: "Featured", round: r("moonbeam", 400, 0.96) },
  { id: "guardians", label: "Spirit guardians", group: "Featured", round: r("guardians", 600, 0.99) },
  { id: "bless", label: "Bless", group: "Featured", round: r("bless", 400, 0.89) },
];

interface CatalogEntry {
  id: string;
  label: string;
  group: string;
  shape: "round" | "cone" | "line";
  clips: ArtClip[];
}

const GENERATED: ArtOption[] = (catalog as CatalogEntry[]).map((e) => ({
  id: e.id,
  label: e.label,
  group: e.group,
  [e.shape]: e.clips,
}));

export const GROUPS = [
  "Featured",
  "Spells",
  "Fire & lava",
  "Water & ice",
  "Energy & arcane",
  "Nature & creatures",
  "Smoke, fog & wind",
  "Magic circles & runes",
  "Auras & markers",
  "Templates",
  "Other",
];

export const ART: ArtOption[] = [...FEATURED, ...GENERATED];
const BY_ID = new Map(ART.map((a) => [a.id, a]));

export function getArt(id: string | null | undefined): ArtOption | undefined {
  return id ? BY_ID.get(id) : undefined;
}

function clipsFor(art: ArtOption, shape: ShapeKind): ArtClip[] | undefined {
  if (shape === "cone") return art.cone;
  if (shape === "line") return art.line;
  return art.round;
}

/**
 * The clip for this art on this shape, or undefined (then the drawn effect is used).
 * `lengthFt` picks among clips made for different lengths.
 */
export function artClip(id: string | null | undefined, shape: ShapeKind, lengthFt = 30): ArtClip | undefined {
  const art = getArt(id);
  const clips = art && clipsFor(art, shape);
  if (!clips?.length) return undefined;
  if (clips.length === 1 || clips[0].ft == null) return clips[0];
  return clips.reduce((best, c) => (Math.abs((c.ft ?? 0) - lengthFt) < Math.abs((best.ft ?? 0) - lengthFt) ? c : best));
}

/** Which shapes an art option has a video for, for the picker's badges */
export function artShapes(art: ArtOption): string {
  return [art.round && "○ □", art.cone && "◁", art.line && "━"].filter(Boolean).join(" ");
}

/** Thumbnail file for the picker */
export function artThumb(art: ArtOption): string {
  return art.id.startsWith("conjure-") || GENERATED.includes(art)
    ? art.id
    : (art.round ?? art.cone ?? art.line)![0].file;
}
