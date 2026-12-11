import { buildImage, isShape, type Image, type Item, type Vector2 } from "@owlbear-rodeo/sdk";
import { asset, EFFECT_KEY, type SpellData } from "./constants";
import { artClip, type ArtClip } from "./art";
import { areaOf } from "./geometry";

/**
 * Animated art on a spell shape: a local video Image laid exactly over the shape.
 * The image's grid dpi equals its pixel width, so at scale 1 it is one grid cell
 * wide; `scale` then stretches it to the shape. `offset` (in image pixels) is the
 * anchor that sits on the shape's position: the centre for circles and auras,
 * the top-left corner for squares, the caster for cones and lines.
 */

interface Placement {
  scale: Vector2;
  offset: Vector2;
}

function placement(parent: Item, data: SpellData, clip: ArtClip, dpi: number): Placement {
  const area = areaOf(parent);
  const ax = area.x * (parent.scale.x || 1);
  const ay = area.y * (parent.scale.y || 1);
  let W: number, H: number, ox: number, oy: number;
  if (data.shape === "cone" || data.shape === "line") {
    // cone: area.x = length, area.y = width at the far end; line: area.y = line width
    const span = Math.max(0.05, (clip.x1 ?? 1) - (clip.x0 ?? 0));
    W = ax / span;
    H = ay / Math.max(0.05, clip.yfill ?? 1);
    ox = (clip.x0 ?? 0) * clip.w;
    oy = clip.h / 2;
  } else {
    const fill = Math.max(0.05, clip.fill ?? 1);
    W = ax / fill;
    H = ay / fill;
    const square = isShape(parent) && parent.shapeType === "RECTANGLE";
    ox = square ? ((1 - fill) / 2) * clip.w : clip.w / 2;
    oy = square ? ((1 - fill) / 2) * clip.h : clip.h / 2;
  }
  return {
    scale: { x: W / dpi, y: (H * clip.w) / (clip.h * dpi) },
    offset: { x: ox, y: oy },
  };
}

/** The art clip a spell shape uses (sized clips are picked by the drawn length) */
export function clipFor(parent: Item, data: SpellData, dpi: number): ArtClip | undefined {
  const area = areaOf(parent);
  const along = data.shape === "cone" || data.shape === "line" ? area.x * (parent.scale.x || 1) : area.x * (parent.scale.x || 1) / 2;
  return artClip(data.art, data.shape, (along / dpi) * 5);
}

export function artUrl(clip: ArtClip) {
  return asset(`art/${clip.file}.webm`);
}

/** The art video for a spell shape, or undefined when its art has no clip for this shape */
export function buildSpellArt(parent: Item, data: SpellData, dpi: number, attach = true): Image | undefined {
  const clip = clipFor(parent, data, dpi);
  if (!clip) return undefined;
  const p = placement(parent, data, clip, dpi);
  const builder = buildImage(
    { width: clip.w, height: clip.h, mime: "video/webm", url: artUrl(clip) },
    { dpi: clip.w, offset: p.offset },
  );
  // the drawing preview moves the art itself (attach = false), like the drawn effect
  if (attach) builder.attachedTo(parent.id);
  return builder
    .position(parent.position)
    .rotation(parent.rotation)
    .scale(p.scale)
    .layer(parent.layer)
    .zIndex(parent.zIndex - 0.5)
    .visible(parent.visible)
    .locked(true)
    .disableHit(true)
    .disableAutoZIndex(true)
    // follows the shape when it's moved or rotated; size is set here from the shape
    .disableAttachmentBehavior(["COPY", "SCALE"])
    .name("Spell art")
    .metadata({ [EFFECT_KEY]: parent.id })
    .build();
}

/** Re-fit an existing art image to its shape (same clip) */
export function applySpellToArt(image: Image, parent: Item, data: SpellData, dpi: number) {
  const clip = clipFor(parent, data, dpi);
  if (!clip) return;
  if (!image.image.url.endsWith(`/${clip.file}.webm`)) {
    image.image = { width: clip.w, height: clip.h, mime: "video/webm", url: artUrl(clip) };
  }
  const p = placement(parent, data, clip, dpi);
  image.position = parent.position;
  image.rotation = parent.rotation;
  image.scale = p.scale;
  image.grid = { dpi: clip.w, offset: p.offset };
  image.visible = parent.visible;
  image.layer = parent.layer;
  image.zIndex = parent.zIndex - 0.5;
}
