import {
  buildCurve,
  buildEffect,
  buildShape,
  isCurve,
  isShape,
  type Effect,
  type Item,
  type Vector2,
} from "@owlbear-rodeo/sdk";
import { EFFECT_KEY, SHAPE_CODES, type ShapeKind, type SpellData, SPELL_KEY } from "./constants";
import { getPreset, paletteFromColor, rgbToHex } from "./presets";
import { SHADERS } from "./shaders";
import { artClip, getArt } from "./art";

/** Outline colour for spells shown with animated art */
const ART_COLORS: Record<string, string> = {
  fireball: "#ff7a1a", "fire-breath": "#ff7a1a", "wall-of-fire": "#ffb020", lava: "#ff6a00",
  lightning: "#6f8cff", storm: "#8fa6c8", sleet: "#bfe6ff", "wind-wall": "#dfefff", gust: "#dfefff",
  fog: "#dfe7ee", "stinking-cloud": "#7ad83a", darkness: "#5a3a7a", web: "#e8e8e8", entangle: "#5fae3a",
  grease: "#8a6a3a", tentacles: "#9a3ad8", daggers: "#7ab0ff", moonbeam: "#9ff0ff", guardians: "#ffd77a",
  bless: "#ffe9a0", "conjure-animals-wolves": "#5fe6a0", "conjure-animals-beasts": "#5fe6a0",
  "conjure-animals-birds": "#5fe6a0", "conjure-animals-serpents": "#5fe6a0",
  Spells: "#c9b8ff", "Fire & lava": "#ff8a2a", "Water & ice": "#8fd0ff", "Energy & arcane": "#a88bff",
  "Nature & creatures": "#6fd06a", "Smoke, fog & wind": "#d8dee6", "Magic circles & runes": "#ffd060",
  "Auras & markers": "#7fe0e0", Templates: "#c9b8ff", Other: "#ffffff",
};

export interface Geometry {
  kind: ShapeKind;
  /** Aura only: half the token's size in pixels (the aura is measured from the token's edge) */
  inner: number;
  /** Aura only: the token this aura follows */
  attachTo?: string;
  origin: Vector2;
  /** Radius (circle), side (square) or length (cone/line) in pixels */
  size: number;
  /** Line width in pixels (line only) */
  width: number;
  /** Rotation in degrees (cone/line) */
  angle: number;
  /** Top-left corner (square only) */
  topLeft: Vector2;
}

/**
 * Work out a spell area from where the drag started and where the pointer is.
 * Sizes snap to whole grid cells unless `snap` is false.
 */
export function computeGeometry(
  kind: ShapeKind,
  origin: Vector2,
  pointer: Vector2,
  dpi: number,
  snap: boolean,
  lineWidthCells: number,
  aura?: { inner: number; tokenId: string },
): Geometry {
  const dx = pointer.x - origin.x;
  const dy = pointer.y - origin.y;
  const dist = Math.hypot(dx, dy);
  const snapSize = (px: number) => (snap ? Math.max(1, Math.round(px / dpi)) * dpi : px);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;

  if (kind === "aura") {
    const inner = aura?.inner ?? 0;
    const reach = snap ? snapSize(Math.max(0, dist - inner)) : Math.max(1, dist - inner);
    return { kind, inner, attachTo: aura?.tokenId, origin, size: inner + reach, width: 0, angle: 0, topLeft: origin };
  }

  if (kind === "square") {
    const side = snapSize(Math.max(Math.abs(dx), Math.abs(dy)));
    return {
      kind,
      inner: 0,
      origin,
      size: side,
      width: side,
      angle: 0,
      topLeft: {
        x: dx < 0 ? origin.x - side : origin.x,
        y: dy < 0 ? origin.y - side : origin.y,
      },
    };
  }
  return {
    kind,
    inner: 0,
    origin,
    size: snapSize(dist),
    width: lineWidthCells * dpi,
    angle: kind === "circle" ? 0 : angle,
    topLeft: origin,
  };
}

const OUTLINE_STYLE = {
  fillOpacity: 0.04,
  strokeOpacity: 0.7,
  strokeWidth: 3,
  strokeDash: [] as number[],
};

function spellColor(data: SpellData) {
  const art = getArt(data.art);
  if (art && artClip(data.art, data.shape)) return ART_COLORS[art.id] ?? ART_COLORS[art.group] ?? "#ffffff";
  if (data.customColor) return data.customColor;
  return rgbToHex(getPreset(data.preset).colors[1]);
}

/** The visible, selectable shape that carries the spell (shared with everyone) */
export function buildSpellShape(geo: Geometry, data: SpellData): Item {
  const color = spellColor(data);
  const art = artClip(data.art, geo.kind) ? getArt(data.art) : undefined;
  const name = `${art ? art.label : getPreset(data.preset).label} ${geo.kind}`;
  const metadata = { [SPELL_KEY]: data };

  if (geo.kind === "circle" || geo.kind === "square" || geo.kind === "aura") {
    const round = geo.kind !== "square";
    const d = round ? geo.size * 2 : geo.size;
    const builder = buildShape();
    // Auras ride along with their token: moved, hidden and deleted with it
    if (geo.attachTo) builder.attachedTo(geo.attachTo);
    return builder
      .shapeType(round ? "CIRCLE" : "RECTANGLE")
      // Circles are positioned by their centre, rectangles by their top-left
      .position(round ? geo.origin : geo.topLeft)
      .width(d)
      .height(d)
      .fillColor(color)
      .strokeColor(color)
      .fillOpacity(OUTLINE_STYLE.fillOpacity)
      .strokeOpacity(OUTLINE_STYLE.strokeOpacity)
      .strokeWidth(OUTLINE_STYLE.strokeWidth)
      .strokeDash(OUTLINE_STYLE.strokeDash)
      .layer("DRAWING")
      .name(name)
      .metadata(metadata)
      .build();
  }

  // Cone and line are polygons drawn from the caster (the item's position) along +x,
  // then rotated to face the pointer. Points are relative to the position.
  const L = geo.size;
  const half = geo.kind === "cone" ? L / 2 : geo.width / 2;
  const points =
    geo.kind === "cone"
      ? [
          { x: 0, y: 0 },
          { x: L, y: -half },
          { x: L, y: half },
        ]
      : [
          { x: 0, y: -half },
          { x: L, y: -half },
          { x: L, y: half },
          { x: 0, y: half },
        ];

  return buildCurve()
    .points(points)
    .position(geo.origin)
    .rotation(geo.angle)
    .closed(true)
    .tension(0)
    .fillColor(color)
    .strokeColor(color)
    .fillOpacity(OUTLINE_STYLE.fillOpacity)
    .strokeOpacity(OUTLINE_STYLE.strokeOpacity)
    .strokeWidth(OUTLINE_STYLE.strokeWidth)
    .strokeDash(OUTLINE_STYLE.strokeDash)
    .layer("DRAWING")
    .name(name)
    .metadata(metadata)
    .build();
}

/** Simple string hash -> 0..100 so each spell's pattern is a little different */
function seedFrom(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 100;
}

/** The shape's exact size in its own (unscaled) units: what the shader fills */
export function areaOf(parent: Item): Vector2 {
  if (isShape(parent)) return { x: parent.width, y: parent.height };
  if (isCurve(parent) && parent.points.length) {
    const xs = parent.points.map((p) => p.x);
    const ys = parent.points.map((p) => p.y);
    return { x: Math.max(...xs) - Math.min(...xs), y: Math.max(...ys) - Math.min(...ys) };
  }
  return { x: 0, y: 0 };
}

export function spellUniforms(data: SpellData, dpi: number, parent: Item) {
  const area = areaOf(parent);
  const [a, b, c] = data.customColor
    ? paletteFromColor(data.customColor)
    : getPreset(data.preset).colors;
  const v3 = ([x, y, z]: number[]) => ({ x, y, z });
  return [
    { name: "area", value: { x: area.x, y: area.y } },
    { name: "shape", value: SHAPE_CODES[data.shape] },
    { name: "colA", value: v3(a) },
    { name: "colB", value: v3(b) },
    { name: "colC", value: v3(c) },
    { name: "speed", value: data.speed },
    { name: "intensity", value: data.opacity },
    { name: "dpi", value: dpi },
    { name: "seed", value: seedFrom(parent.id) },
    { name: "angle", value: (parent.rotation * Math.PI) / 180 },
    { name: "scl", value: { x: parent.scale.x || 1, y: parent.scale.y || 1 } },
  ];
}

/**
 * The animated shader for a spell shape. Always a local item.
 * It sits exactly on the shape (same position, rotation and scale) so the
 * shader's `model` uniform maps screen pixels into the shape's own coordinates.
 */
export function buildSpellEffect(parent: Item, data: SpellData, dpi: number, attach = true): Effect {
  const builder = buildEffect();
  // Attached effects follow their shape live while it's dragged or rotated in Owlbear.
  // The drawing preview passes attach=false and moves the effect itself instead;
  // doing both would apply every rotation twice.
  if (attach) builder.attachedTo(parent.id);
  return builder
    .effectType("VIEWPORT")
    .position(parent.position)
    // Rotation and scale are handled in the shader (see `angle` / `scl`)
    .rotation(0)
    .scale({ x: 1, y: 1 })
    .layer(parent.layer)
    .zIndex(parent.zIndex - 0.5)
    .visible(parent.visible)
    .locked(true)
    .disableHit(true)
    .disableAutoZIndex(true)
    .disableAttachmentBehavior(["COPY", "ROTATION", "SCALE"])
    .sksl(SHADERS[getPreset(data.preset).id])
    .uniforms(spellUniforms(data, dpi, parent))
    .metadata({ [EFFECT_KEY]: parent.id })
    .build();
}

/** Applies new SpellData to an existing effect in place (for updateItems drafts) */
export function applySpellToEffect(effect: Effect, parent: Item, data: SpellData, dpi: number) {
  const sksl = SHADERS[getPreset(data.preset).id];
  if (effect.sksl !== sksl) effect.sksl = sksl;
  effect.uniforms = spellUniforms(data, dpi, parent);
  effect.position = parent.position;
  effect.rotation = 0;
  effect.scale = { x: 1, y: 1 };
  effect.visible = parent.visible;
  effect.layer = parent.layer;
  effect.zIndex = parent.zIndex - 0.5;
}
