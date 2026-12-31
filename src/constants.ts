import type { PresetId } from "./shaders";

/** Change this to your own reverse-domain ID before publishing */
export const ID = "com.runemaster888-hue.spell-effects";

export const TOOL_ID = `${ID}/tool`;
export const SETTINGS_ACTION_ID = `${ID}/settings-action`;
export const CONTEXT_MENU_ID = `${ID}/context-menu`;
export const POPOVER_ID = `${ID}/popover`;

/** Metadata key on the shared shape: holds its SpellData */
export const SPELL_KEY = `${ID}/spell`;
/** Metadata key on the local effect items this extension creates */
export const EFFECT_KEY = `${ID}/effect`;

/** Messages between extensions on this computer (Battle Cards asks, cast.ts answers) */
export const HELLO_CHANNEL = `${ID}/hello`; // "are you there?"
export const HERE_CHANNEL = `${ID}/here`;
export const CAST_CHANNEL = `${ID}/cast`; // a CastRequest, or { req, cancel: true }
export const PLACED_CHANNEL = `${ID}/placed`; // { req, item } or { req, cancelled: true }

export type ShapeKind = "circle" | "square" | "cone" | "line" | "aura";

export const SHAPE_CODES: Record<ShapeKind, number> = {
  circle: 0,
  square: 1,
  cone: 2,
  line: 3,
  aura: 0, // an aura is a circle that follows a token
};

/** What's stored on each spell shape (shared with every player) */
export interface SpellData {
  shape: ShapeKind;
  preset: PresetId;
  /** Hex colour, or null to use the preset's colours */
  customColor: string | null;
  speed: number;
  opacity: number;
  /** Animated art id (src/art.ts) shown instead of the drawn effect, where it has this shape */
  art?: string | null;
  /** How many rounds it lasts; Battle Cards counts them down. Null = until someone deletes it */
  rounds?: number | null;
}

/** The tool's settings for the next spell you draw */
export interface ToolSettings {
  preset: PresetId;
  customColor: string | null;
  speed: number;
  opacity: number;
  /** Width of the line shape in grid cells */
  lineWidth: number;
  /** Snap origins and sizes to the grid */
  snap: boolean;
  /** Aura reach beyond the token's edge in grid cells (used when you click a token) */
  auraRadius: number;
  /** Animated art id, or null for the drawn effect */
  art: string | null;
  /** Rounds the next spell lasts, or null for no limit */
  rounds: number | null;
}

export const DEFAULT_SETTINGS: ToolSettings = {
  preset: "fire",
  customColor: null,
  speed: 1,
  opacity: 0.85,
  lineWidth: 1,
  snap: true,
  auraRadius: 2,
  art: null,
  rounds: null,
};

/** Absolute URL for a file in /public (works on GitHub Pages sub-paths) */
export function asset(path: string) {
  return new URL(path, window.location.href).href;
}

export function readToolSettings(metadata: Record<string, unknown>): ToolSettings {
  const stored = (metadata.settings ?? {}) as Partial<ToolSettings>;
  return { ...DEFAULT_SETTINGS, ...stored };
}
