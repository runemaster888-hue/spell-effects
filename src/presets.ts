import type { PresetId } from "./shaders";

export type RGB = [number, number, number];

export interface Preset {
  id: PresetId;
  label: string;
  /** Dark / main / highlight colours (0-1) */
  colors: [RGB, RGB, RGB];
}

export const PRESETS: Preset[] = [
  {
    id: "fire",
    label: "Fire",
    colors: [
      [0.35, 0.02, 0.0],
      [1.0, 0.35, 0.0],
      [1.0, 0.9, 0.45],
    ],
  },
  {
    id: "frost",
    label: "Frost",
    colors: [
      [0.35, 0.55, 0.75],
      [0.7, 0.85, 0.97],
      [0.97, 0.99, 1.0],
    ],
  },
  {
    id: "arcane",
    label: "Arcane",
    colors: [
      [0.2, 0.05, 0.4],
      [0.65, 0.25, 1.0],
      [0.95, 0.8, 1.0],
    ],
  },
  {
    id: "poison",
    label: "Poison",
    colors: [
      [0.08, 0.25, 0.05],
      [0.35, 0.8, 0.15],
      [0.8, 1.0, 0.5],
    ],
  },
  {
    id: "lightning",
    label: "Lightning",
    colors: [
      [0.1, 0.15, 0.45],
      [0.4, 0.6, 1.0],
      [0.95, 0.97, 1.0],
    ],
  },
  {
    id: "radiant",
    label: "Radiant",
    colors: [
      [0.6, 0.35, 0.05],
      [1.0, 0.8, 0.3],
      [1.0, 0.98, 0.85],
    ],
  },
  {
    id: "necrotic",
    label: "Necrotic",
    colors: [
      [0.02, 0.0, 0.04],
      [0.25, 0.05, 0.35],
      [0.55, 0.9, 0.45],
    ],
  },
];

export function getPreset(id: string): Preset {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}

export function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  const c = (v: number) =>
    Math.round(Math.min(1, Math.max(0, v)) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Build a dark / main / highlight palette from a single custom colour */
export function paletteFromColor(hex: string): [RGB, RGB, RGB] {
  const [r, g, b] = hexToRgb(hex);
  return [
    [r * 0.3, g * 0.3, b * 0.3],
    [r, g, b],
    [r + (1 - r) * 0.65, g + (1 - g) * 0.65, b + (1 - b) * 0.65],
  ];
}
