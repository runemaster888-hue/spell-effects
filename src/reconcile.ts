import OBR, { isEffect, isImage, type Item } from "@owlbear-rodeo/sdk";
import { EFFECT_KEY, type SpellData, SPELL_KEY } from "./constants";
import { applySpellToEffect, areaOf, buildSpellEffect } from "./geometry";
import { applySpellToArt, buildSpellArt, clipFor } from "./artItem";

/**
 * Every player runs this. It watches the shared scene for spell shapes and keeps
 * a local animated effect attached to each one. Effects stay local so the
 * shader never has to travel over the network; only the shape and its
 * settings are shared.
 */

interface Tracked {
  effectId: string;
  signature: string;
  /** "effect" (drawn shader) or the art clip's file name; a change rebuilds the item */
  kind: string;
}

/** Animated art when the spell's art has a clip for its shape, else the drawn effect */
function kindOf(parent: Item, data: SpellData) {
  // art vs drawn effect; a different clip of the same art is swapped in place
  return clipFor(parent, data, dpi) ? `art:${data.art}` : "effect";
}

function buildFor(parent: Item, data: SpellData): Item {
  return buildSpellArt(parent, data, dpi) ?? buildSpellEffect(parent, data, dpi);
}

const tracked = new Map<string, Tracked>();
let dpi = 150;
let queue: Promise<void> = Promise.resolve();
let latestItems: Item[] | null = null;

function signature(parent: Item, data: SpellData) {
  return JSON.stringify([
    data,
    parent.visible,
    parent.layer,
    parent.zIndex,
    parent.position,
    parent.rotation,
    parent.scale,
    areaOf(parent),
    dpi,
  ]);
}

async function reconcile(items: Item[]) {
  const additions: Item[] = [];
  const updates = new Map<string, { parent: Item; data: SpellData }>();
  const seen = new Set<string>();
  const replaced: string[] = [];

  for (const parent of items) {
    const data = parent.metadata[SPELL_KEY] as SpellData | undefined;
    if (!data) continue;
    seen.add(parent.id);
    const sig = signature(parent, data);
    const existing = tracked.get(parent.id);
    const kind = kindOf(parent, data);
    if (existing && existing.kind !== kind) {
      // switched between drawn effect and art (or to other art): replace the item
      replaced.push(existing.effectId);
    }
    if (!existing || existing.kind !== kind) {
      const effect = buildFor(parent, data);
      additions.push(effect);
      tracked.set(parent.id, { effectId: effect.id, signature: sig, kind });
    } else if (existing.signature !== sig) {
      existing.signature = sig;
      updates.set(existing.effectId, { parent, data });
    }
  }

  const removed: string[] = [...replaced];
  for (const [parentId, t] of tracked) {
    if (!seen.has(parentId)) {
      removed.push(t.effectId);
      tracked.delete(parentId);
    }
  }

  if (removed.length) {
    // Attachments may already be gone if Owlbear deleted them with the parent
    const stillThere = await OBR.scene.local.getItems(removed);
    if (stillThere.length) await OBR.scene.local.deleteItems(stillThere.map((i) => i.id));
  }
  if (additions.length) {
    await OBR.scene.local.addItems(additions);
  }
  if (updates.size) {
    await OBR.scene.local.updateItems([...updates.keys()], (effects) => {
      for (const effect of effects) {
        const u = updates.get(effect.id);
        if (!u) continue;
        if (isEffect(effect)) applySpellToEffect(effect, u.parent, u.data, dpi);
        else if (isImage(effect)) applySpellToArt(effect, u.parent, u.data, dpi);
      }
    });
  }
}

/** Runs reconciles one at a time, always with the newest item list */
function schedule(items: Item[]) {
  latestItems = items;
  queue = queue.then(async () => {
    const next = latestItems;
    latestItems = null;
    if (!next) return;
    try {
      await reconcile(next);
    } catch (e) {
      console.error("[spell-effects] reconcile failed", e);
    }
  });
}

async function resetScene() {
  tracked.clear();
  // Clear any effects left behind by a previous load of the extension
  const stale = await OBR.scene.local.getItems((item) => item.metadata[EFFECT_KEY] !== undefined);
  if (stale.length) await OBR.scene.local.deleteItems(stale.map((i) => i.id));
  dpi = await OBR.scene.grid.getDpi();
  schedule(await OBR.scene.items.getItems());
}

export function startReconciler() {
  const onReady = (ready: boolean) => {
    if (ready) {
      queue = queue.then(resetScene).catch((e) => console.error(e));
    } else {
      tracked.clear();
    }
  };
  OBR.scene.isReady().then(onReady);
  OBR.scene.onReadyChange(onReady);
  OBR.scene.items.onChange(schedule);
  OBR.scene.grid.onChange((grid) => {
    if (grid.dpi !== dpi) {
      dpi = grid.dpi;
      OBR.scene.items.getItems().then(schedule);
    }
  });
}
