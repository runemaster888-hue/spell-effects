import OBR, {
  buildLabel,
  isEffect,
  isImage,
  isLabel,
  type Item,
  type KeyEvent,
  type ToolEvent,
  type Vector2,
} from "@owlbear-rodeo/sdk";
import { ART, artClip } from "./art";
import { applySpellToArt, buildSpellArt } from "./artItem";
import {
  asset,
  CAST_CHANNEL,
  HELLO_CHANNEL,
  HERE_CHANNEL,
  ID,
  PLACED_CHANNEL,
  readToolSettings,
  type ShapeKind,
  type SpellData,
  TOOL_ID,
} from "./constants";
import { applySpellToEffect, buildSpellEffect, buildSpellShape, type Geometry } from "./geometry";
import type { PresetId } from "./shaders";
import { copyShape } from "./tool";

/**
 * Placing a spell for another extension. Battle Cards sends the spell's shape and size;
 * the area then follows the pointer, one click puts it down, and the answer says which
 * item it became. Emanations need no aiming: they go straight onto the caster.
 */

export interface CastRequest {
  req: string;
  name: string;
  shape: ShapeKind;
  /** Feet, as spells give them: a 5-foot square is one grid square */
  size: number;
  width?: number;
  /** Feet the spell can reach, to warn when the pointer is further away */
  range?: number | null;
  /** Token the spell comes from */
  caster?: string | null;
  /** Damage type, which picks the effect */
  type?: string;
  /** Use animated art when there is some for this spell */
  art?: boolean;
  rounds?: number | null;
  /** Extra metadata for the finished shape */
  meta?: Record<string, unknown>;
}

const MODE_ID = `${ID}/mode/cast`;
const FT = 5;

const PRESET_FOR: Record<string, PresetId> = {
  fire: "fire", cold: "frost", lightning: "lightning", thunder: "lightning", poison: "poison", acid: "poison", radiant: "radiant", necrotic: "necrotic",
};
/** Spells whose animation has another name, and breath weapons by damage type */
const ART_FOR: Record<string, string> = {
  "sleet storm": "sleet", cloudkill: "stinking-cloud", "delayed blast fireball": "fireball", "gust of wind": "gust", "cloud of daggers": "daggers",
};
const BREATH: Record<string, string> = { "cone fire": "fire breath", "line fire": "fire breath", "cone cold": "cone of cold", "line lightning": "lightning bolt", "cone lightning": "lightning" };

const labelKey = (s: string) => s.toLowerCase().replace(/\s*\(.*$/, "").trim();
export function artForSpell(name: string, shape: ShapeKind, type = ""): string | null {
  const key = labelKey(name.replace(/^.*:\s*/, "")).replace(/^(evard|melf|otiluke|bigby|tasha|leomund)['’]s /, "");
  const fits = (id: string) => (artClip(id, shape) ? id : null);
  if (ART_FOR[key] && fits(ART_FOR[key])) return ART_FOR[key];
  const named = (label: string) => ART.find((a) => labelKey(a.label) === label && artClip(a.id, shape))?.id ?? null;
  return named(key) ?? (/\bbreath\b/.test(key) && BREATH[`${shape} ${type}`] ? named(BREATH[`${shape} ${type}`]) : null);
}

interface Cast {
  r: CastRequest;
  dpi: number;
  data: SpellData;
  caster: { center: Vector2; half: number } | null;
  before: { tool: string; mode?: string };
  preview: { parent: string; effect: string; label: string } | null;
}
let cast: Cast | null = null;
let next: Vector2 | null = null;
let pumping: Promise<void> | null = null;

const answer = (data: Record<string, unknown>) =>
  OBR.broadcast.sendMessage(PLACED_CHANNEL, data, { destination: "LOCAL" }).catch(() => {});

async function snapped(p: Vector2) {
  const settings = readToolSettings((await OBR.tool.getMetadata(TOOL_ID)) ?? {});
  return settings.snap ? OBR.scene.grid.snapPosition(p, 1, true, false) : p;
}

async function geometryAt(c: Cast, p: Vector2): Promise<Geometry> {
  const px = (ft: number) => (ft / FT) * c.dpi;
  const base = { inner: 0, width: 0, angle: 0 };
  const size = px(c.r.size);
  if (c.r.shape === "circle") {
    const origin = await snapped(p);
    return { ...base, kind: "circle", origin, size, topLeft: origin };
  }
  if (c.r.shape === "square") {
    const topLeft = await snapped({ x: p.x - size / 2, y: p.y - size / 2 });
    return { ...base, kind: "square", origin: topLeft, size, width: size, topLeft };
  }
  // cones and lines start on the edge of the caster's space and point at the mouse
  const from = c.caster?.center ?? p;
  const a = Math.atan2(p.y - from.y, p.x - from.x);
  const out = c.caster ? c.caster.half / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) : 0;
  const origin = { x: from.x + Math.cos(a) * out, y: from.y + Math.sin(a) * out };
  return { ...base, kind: c.r.shape, origin, size, width: px(c.r.width || FT), angle: (a * 180) / Math.PI, topLeft: origin };
}

function labelFor(c: Cast, p: Vector2) {
  const size = `${c.r.name}, ${c.r.size} ft`;
  if (!c.caster || !c.r.range || c.r.shape === "cone" || c.r.shape === "line") return size;
  // distance the way 5e counts it on a grid: the longer side
  const d = Math.max(Math.abs(p.x - c.caster.center.x), Math.abs(p.y - c.caster.center.y)) - c.caster.half;
  const ft = Math.max(0, Math.round(d / c.dpi)) * FT;
  return ft > c.r.range ? `${size}\n${ft} ft away, range is ${c.r.range}` : `${size}\n${ft} ft away`;
}

async function showAt(c: Cast, p: Vector2) {
  const geo = await geometryAt(c, p);
  if (cast !== c) return;
  const fresh = buildSpellShape(geo, c.data);
  if (!c.preview) {
    const effect = buildSpellArt(fresh, c.data, c.dpi, false) ?? buildSpellEffect(fresh, c.data, c.dpi, false);
    const label = buildLabel().plainText(labelFor(c, p)).position({ x: p.x, y: p.y - 24 }).pointerDirection("DOWN").pointerHeight(0)
      .padding(8).cornerRadius(16).backgroundColor("#1F1F1F").backgroundOpacity(0.8).fillColor("white").layer("POPOVER").disableHit(true).build();
    fresh.disableHit = true;
    c.preview = { parent: fresh.id, effect: effect.id, label: label.id };
    await OBR.scene.local.addItems([fresh, effect, label]);
    return;
  }
  const { parent, effect, label } = c.preview;
  const shaped = { ...fresh, id: parent } as Item;
  await OBR.scene.local.updateItems(
    [parent, effect, label],
    (items) => {
      for (const item of items) {
        if (item.id === parent) copyShape(item, fresh);
        else if (isLabel(item)) {
          item.position = { x: p.x, y: p.y - 24 };
          item.text.plainText = labelFor(c, p);
        } else if (isEffect(item)) applySpellToEffect(item, shaped, c.data, c.dpi);
        else if (isImage(item)) applySpellToArt(item, shaped, c.data, c.dpi);
      }
    },
    true,
  );
}

/** Follows the newest pointer position only, so slow updates never pile up */
function pump() {
  pumping ??= (async () => {
    while (next && cast) {
      const p = next;
      next = null;
      try {
        await showAt(cast, p);
      } catch (e) {
        console.error("[spell-effects] cast preview", e);
      }
    }
    pumping = null;
  })();
  return pumping;
}

/** Ends the placing: takes the preview away and gives back the tool that was in use */
async function stop(c: Cast, leaveTool = false) {
  cast = null;
  next = null;
  await pumping;
  if (c.preview) {
    const left = await OBR.scene.local.getItems(Object.values(c.preview));
    if (left.length) await OBR.scene.local.deleteItems(left.map((i) => i.id));
  }
  if (leaveTool) return;
  await OBR.tool.activateTool(c.before.tool);
  if (c.before.mode && c.before.tool === TOOL_ID) await OBR.tool.activateMode(TOOL_ID, c.before.mode);
}
async function cancel(leaveTool = false) {
  const c = cast;
  if (!c) return;
  await stop(c, leaveTool);
  await answer({ req: c.r.req, cancelled: true });
}

async function putDown(c: Cast, geo: Geometry) {
  const item = buildSpellShape(geo, c.data);
  item.name = c.r.name;
  Object.assign(item.metadata, c.r.meta ?? {});
  await OBR.scene.items.addItems([item]);
  await answer({ req: c.r.req, item: item.id });
}
async function placeAt(p: Vector2) {
  const c = cast;
  if (!c) return;
  cast = null; // a second click can't place it twice
  try {
    await putDown(c, await geometryAt(c, p));
  } catch (e) {
    console.error("[spell-effects] cast", e);
    await answer({ req: c.r.req, cancelled: true });
  }
  await stop(c);
}

async function start(r: CastRequest) {
  const earlier = cast?.before; // asked again mid-placing: still go back to the first tool
  await cancel(true);
  const [dpi, tool, mode] = await Promise.all([OBR.scene.grid.getDpi(), OBR.tool.getActiveTool(), OBR.tool.getActiveToolMode()]);
  let caster: Cast["caster"] = null;
  if (r.caster) {
    const b = await OBR.scene.items.getItemBounds([r.caster]).catch(() => null);
    if (b) caster = { center: b.center, half: Math.min(b.width, b.height) / 2 };
  }
  const data: SpellData = {
    shape: r.shape,
    preset: PRESET_FOR[r.type ?? ""] ?? "arcane",
    customColor: null,
    speed: 1,
    opacity: 0.85,
    art: r.art === false ? null : artForSpell(r.name, r.shape, r.type),
    rounds: r.rounds ?? null,
  };
  const c: Cast = { r, dpi, data, caster, before: earlier ?? { tool, mode: mode === MODE_ID ? undefined : mode }, preview: null };
  if (r.shape === "aura") {
    if (!caster) return answer({ req: r.req, cancelled: true });
    return putDown(c, { kind: "aura", inner: caster.half, attachTo: r.caster!, origin: caster.center, size: caster.half + (r.size / FT) * dpi, width: 0, angle: 0, topLeft: caster.center });
  }
  await OBR.tool.activateTool(TOOL_ID);
  await OBR.tool.activateMode(TOOL_ID, MODE_ID);
  cast = c;
}

const SHAPES = ["circle", "square", "cone", "line", "aura"];
const valid = (d: any): d is CastRequest => !!d && typeof d.req === "string" && SHAPES.includes(d.shape) && d.size > 0 && d.size <= 1000;

export async function registerCast() {
  await OBR.tool.createMode({
    id: MODE_ID,
    // only shows while a spell is being placed
    icons: [{ icon: asset("icon.svg"), label: "Place the spell", filter: { activeTools: [TOOL_ID], activeModes: [MODE_ID] } }],
    cursors: [{ cursor: "crosshair" }],
    onToolMove(_, e: ToolEvent) {
      if (!cast) return;
      next = e.pointerPosition;
      void pump();
    },
    onToolClick(_, e) {
      placeAt(e.pointerPosition).catch(console.error);
      return false;
    },
    // a click with a little movement in it counts as a click
    onToolDragMove(_, e) {
      if (!cast) return;
      next = e.pointerPosition;
      void pump();
    },
    onToolDragEnd(_, e) {
      placeAt(e.pointerPosition).catch(console.error);
    },
    onKeyDown(_, e: KeyEvent) {
      if (e.key === "Escape") cancel().catch(console.error);
    },
    onDeactivate() {
      cancel(true).catch(console.error);
    },
  });
  const here = () => OBR.broadcast.sendMessage(HERE_CHANNEL, { cast: 1 }, { destination: "LOCAL" }).catch(() => {});
  OBR.broadcast.onMessage(HELLO_CHANNEL, here);
  OBR.broadcast.onMessage(CAST_CHANNEL, ({ data }) => {
    const d = data as { req?: string; cancel?: boolean };
    if (d?.cancel) {
      if (!d.req || cast?.r.req === d.req) cancel().catch(console.error);
    } else if (valid(d)) {
      start(d).catch((e) => {
        console.error("[spell-effects] cast", e);
        answer({ req: d.req!, cancelled: true });
      });
    }
  });
  await here();
}
