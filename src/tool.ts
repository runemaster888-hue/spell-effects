import OBR, {
  buildLabel,
  isCurve,
  isEffect,
  isImage,
  isLabel,
  isShape,
  type GridScale,
  type Item,
  type ToolContext,
  type ToolEvent,
  type Vector2,
} from "@owlbear-rodeo/sdk";
import {
  asset,
  CONTEXT_MENU_ID,
  DEFAULT_SETTINGS,
  ID,
  POPOVER_ID,
  readToolSettings,
  SETTINGS_ACTION_ID,
  type ShapeKind,
  type SpellData,
  SPELL_KEY,
  TOOL_ID,
  type ToolSettings,
} from "./constants";
import {
  applySpellToEffect,
  buildSpellEffect,
  buildSpellShape,
  computeGeometry,
  type Geometry,
} from "./geometry";
import { applySpellToArt, buildSpellArt } from "./artItem";
import { registerCast } from "./cast";

const MODES: { kind: ShapeKind; label: string }[] = [
  { kind: "circle", label: "Circle (sphere / radius)" },
  { kind: "square", label: "Square (cube)" },
  { kind: "cone", label: "Cone" },
  { kind: "line", label: "Line" },
  { kind: "aura", label: "Aura (follows a token)" },
];

const modeId = (kind: ShapeKind) => `${ID}/mode/${kind}`;

interface Session {
  kind: ShapeKind;
  origin: Vector2;
  dpi: number;
  scale: GridScale;
  snap: boolean;
  lineWidth: number;
  data: SpellData;
  parentId: string;
  effectId: string;
  labelId: string;
  pointer: Vector2;
  altKey: boolean;
  aura?: { inner: number; tokenId: string };
}

let session: Promise<Session | null> | null = null;
let pending: { pointer: Vector2; altKey: boolean } | null = null;
let pumping: Promise<void> | null = null;

function geometryFor(s: Session): Geometry {
  // Holding Alt temporarily turns size snapping off
  const snap = s.snap && !s.altKey;
  return computeGeometry(s.kind, s.origin, s.pointer, s.dpi, snap, s.lineWidth, s.aura);
}

/** Tokens (and props) that an aura can follow */
function tokenTarget(event: ToolEvent): Item | null {
  const t = event.target;
  if (!t || t.type !== "IMAGE") return null;
  return t.layer === "CHARACTER" || t.layer === "MOUNT" || t.layer === "PROP" ? t : null;
}

/** Centre of the token and half its size, so auras are measured from the token's edge */
async function auraFor(token: Item) {
  const bounds = await OBR.scene.items.getItemBounds([token.id]);
  return { origin: bounds.center, inner: Math.min(bounds.width, bounds.height) / 2, tokenId: token.id };
}

function spellDataFrom(settings: ToolSettings, kind: ShapeKind): SpellData {
  return {
    shape: kind,
    preset: settings.preset,
    customColor: settings.customColor,
    speed: settings.speed,
    opacity: settings.opacity,
    art: settings.art ?? null,
    rounds: settings.rounds ?? null,
  };
}

/** Clicking a token in Aura mode drops an aura of the default size from Spell Settings */
async function placeAura(ctx: ToolContext, event: ToolEvent) {
  const token = tokenTarget(event);
  if (!token) {
    OBR.notification.show("Click or drag from a token to give it an aura", "INFO");
    return;
  }
  const settings = readToolSettings(ctx.metadata);
  const [dpi, aura] = await Promise.all([OBR.scene.grid.getDpi(), auraFor(token)]);
  const geo: Geometry = {
    kind: "aura",
    inner: aura.inner,
    attachTo: aura.tokenId,
    origin: aura.origin,
    size: aura.inner + Math.max(0.5, settings.auraRadius) * dpi,
    width: 0,
    angle: 0,
    topLeft: aura.origin,
  };
  await OBR.scene.items.addItems([buildSpellShape(geo, spellDataFrom(settings, "aura"))]);
}

function labelText(s: Session, geo: Geometry) {
  const { multiplier, unit, digits } = s.scale.parsed;
  const fmt = (px: number) => {
    const v = (px / s.dpi) * multiplier;
    return `${Number(v.toFixed(digits))}${unit}`;
  };
  switch (geo.kind) {
    case "circle":
      return `${fmt(geo.size)} radius`;
    case "square":
      return `${fmt(geo.size)} square`;
    case "cone":
      return `${fmt(geo.size)} cone`;
    case "line":
      return `${fmt(geo.size)} × ${fmt(geo.width)} line`;
    case "aura":
      return `${fmt(geo.size - geo.inner)} aura`;
  }
}

/** Copies position / size / points from a freshly built shape onto a draft */
export function copyShape(draft: Item, fresh: Item) {
  draft.position = fresh.position;
  draft.rotation = fresh.rotation;
  if (isShape(draft) && isShape(fresh)) {
    draft.width = fresh.width;
    draft.height = fresh.height;
  }
  if (isCurve(draft) && isCurve(fresh)) {
    draft.points = fresh.points;
  }
}

async function startSession(kind: ShapeKind, ctx: ToolContext, event: ToolEvent): Promise<Session | null> {
  const settings = readToolSettings(ctx.metadata);
  let aura: Session["aura"];
  let auraOrigin: Vector2 | null = null;
  if (kind === "aura") {
    const token = tokenTarget(event);
    if (!token) {
      OBR.notification.show("Start the drag on a token to give it an aura", "INFO");
      return null;
    }
    const a = await auraFor(token);
    aura = { inner: a.inner, tokenId: a.tokenId };
    auraOrigin = a.origin;
  }
  const [dpi, scale] = await Promise.all([OBR.scene.grid.getDpi(), OBR.scene.grid.getScale()]);
  const snap = settings.snap && !event.altKey;
  // Circles and squares start on grid intersections; cones and lines can start on a corner or a square's centre
  const origin =
    auraOrigin ??
    (snap
      ? await OBR.scene.grid.snapPosition(event.pointerPosition, 1, true, kind === "cone" || kind === "line")
      : event.pointerPosition);

  const data = spellDataFrom(settings, kind);
  const s: Session = {
    kind,
    origin,
    dpi,
    scale,
    snap: settings.snap,
    lineWidth: settings.lineWidth || DEFAULT_SETTINGS.lineWidth,
    data,
    parentId: "",
    effectId: "",
    labelId: "",
    pointer: event.pointerPosition,
    altKey: event.altKey,
    aura,
  };
  // The preview isn't attached to the token; only the finished aura is
  const geo = { ...geometryFor(s), attachTo: undefined };
  const parent = buildSpellShape(geo, data);
  const effect = buildSpellArt(parent, data, dpi, false) ?? buildSpellEffect(parent, data, dpi, false);
  const label = buildLabel()
    .plainText(labelText(s, geo))
    .position(event.pointerPosition)
    .pointerDirection("DOWN")
    .pointerHeight(0)
    .padding(8)
    .cornerRadius(16)
    .backgroundColor("#1F1F1F")
    .backgroundOpacity(0.8)
    .fillColor("white")
    .layer("POPOVER")
    .disableHit(true)
    .build();
  s.parentId = parent.id;
  s.effectId = effect.id;
  s.labelId = label.id;
  await OBR.scene.local.addItems([parent, effect, label]);
  return s;
}

async function applyPreview(s: Session) {
  const geo = { ...geometryFor(s), attachTo: undefined };
  const fresh = buildSpellShape(geo, s.data);
  const text = labelText(s, geo);
  // Give the fresh shape the preview's id so the effect's seed stays the same while dragging
  const shaped = { ...fresh, id: s.parentId };
  await OBR.scene.local.updateItems(
    [s.parentId, s.effectId, s.labelId],
    (items) => {
      for (const item of items) {
        if (item.id === s.parentId) {
          copyShape(item, fresh);
        } else if (item.id === s.effectId && isEffect(item)) {
          applySpellToEffect(item, shaped, s.data, s.dpi);
        } else if (item.id === s.effectId && isImage(item)) {
          applySpellToArt(item, shaped, s.data, s.dpi);
        } else if (isLabel(item)) {
          item.position = { x: s.pointer.x, y: s.pointer.y - 24 };
          item.text.plainText = text;
        }
      }
    },
    true,
  );
}

/** Applies only the newest pointer position so slow updates never pile up */
function pump(s: Session) {
  if (pumping) return pumping;
  pumping = (async () => {
    while (pending) {
      s.pointer = pending.pointer;
      s.altKey = pending.altKey;
      pending = null;
      try {
        await applyPreview(s);
      } catch (e) {
        console.error(e);
      }
    }
    pumping = null;
  })();
  return pumping;
}

async function removePreview(s: Session) {
  const local = await OBR.scene.local.getItems([s.parentId, s.effectId, s.labelId]);
  const ids = local.map((i) => i.id);
  if (ids.length) await OBR.scene.local.deleteItems(ids);
}

async function cancel() {
  const current = session;
  session = null;
  pending = null;
  const s = await current;
  if (s) await removePreview(s);
}

async function finish(event: ToolEvent) {
  const current = session;
  session = null;
  const s = await current;
  if (!s) return;
  pending = { pointer: event.pointerPosition, altKey: event.altKey };
  await pump(s);
  await removePreview(s);
  const geo = geometryFor(s);
  if (geo.size - geo.inner < s.dpi * 0.25) return; // treat tiny drags as a mis-click
  await OBR.scene.items.addItems([buildSpellShape(geo, s.data)]);
}

function openSettings(elementId: string, query = "") {
  OBR.popover.open({
    id: POPOVER_ID,
    url: asset(`settings.html${query}`),
    width: 300,
    height: query ? 620 : 760,
    anchorElementId: elementId,
    anchorOrigin: { horizontal: "CENTER", vertical: "BOTTOM" },
    transformOrigin: { horizontal: "CENTER", vertical: "TOP" },
  });
}

export async function registerTool() {
  await OBR.tool.create({
    id: TOOL_ID,
    icons: [{ icon: asset("icon.svg"), label: "Spell Effects" }],
    defaultMode: modeId("circle"),
    defaultMetadata: { settings: DEFAULT_SETTINGS },
  });

  for (const { kind, label } of MODES) {
    await OBR.tool.createMode({
      id: modeId(kind),
      icons: [{ icon: asset(`icons/${kind}.svg`), label, filter: { activeTools: [TOOL_ID] } }],
      cursors:
        kind === "aura"
          ? [
              { cursor: "pointer", filter: { target: [{ key: "type", value: "IMAGE" }] } },
              { cursor: "crosshair" },
            ]
          : [{ cursor: "crosshair" }],
      ...(kind === "aura"
        ? {
            onToolClick(ctx: ToolContext, event: ToolEvent) {
              placeAura(ctx, event).catch(console.error);
              return false;
            },
          }
        : {}),
      onToolDragStart(ctx, event) {
        if (session) cancel().catch(console.error);
        pending = null;
        session = startSession(kind, ctx, event).catch((e) => {
          console.error(e);
          return null;
        });
      },
      async onToolDragMove(_, event) {
        const current = session;
        if (!current) return;
        const s = await current;
        if (!s || session !== current) return;
        pending = { pointer: event.pointerPosition, altKey: event.altKey };
        pump(s);
      },
      onToolDragEnd(_, event) {
        finish(event).catch(console.error);
      },
      onToolDragCancel() {
        cancel().catch(console.error);
      },
      onDeactivate() {
        cancel().catch(console.error);
      },
    });
  }

  await registerCast();

  await OBR.tool.createAction({
    id: SETTINGS_ACTION_ID,
    icons: [{ icon: asset("icons/settings.svg"), label: "Spell Settings", filter: { activeTools: [TOOL_ID] } }],
    onClick(_, elementId) {
      openSettings(elementId);
    },
  });

  await OBR.contextMenu.create({
    id: CONTEXT_MENU_ID,
    icons: [
      {
        icon: asset("icon.svg"),
        label: "Edit Spell Effect",
        filter: {
          every: [{ key: ["metadata", SPELL_KEY], value: undefined, operator: "!=" }],
          permissions: ["UPDATE"],
        },
      },
    ],
    onClick(ctx, elementId) {
      const ids = ctx.items.map((i) => i.id).join(",");
      openSettings(elementId, `?edit=${encodeURIComponent(ids)}`);
    },
  });
}
