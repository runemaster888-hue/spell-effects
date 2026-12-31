# Spell Effects for Owlbear Rodeo

Draw animated spell areas on the map: **circle, square, cone, line and token auras**, with
**Fire, Frost, Arcane, Poison, Lightning, Radiant and Necrotic** effects.

Optionally, pick **animated art** instead: about 230 looping animations, searchable and
grouped (Featured, Spells, Fire & lava, Water & ice, Energy & arcane, Nature & creatures,
Smoke, fog & wind, Magic circles & runes, Auras & markers…). Almost all are JB2A's free
content: area spells in their colour variants, bolts and beams (Eldritch blast, Fire bolt,
Witch bolt, Scorching ray, Lightning bolt… drawn as a line from caster to target, with the
clip made for the closest length), magic circles, auras and more. **Conjure animals** comes
in four spectral packs (wolves, mixed beasts, birds, serpents) made for this extension from
Battle Tokens art. Each animation plays on the shapes it has a clip for (shown under it in
Spell Settings); other shapes keep the drawn effect.

Everyone in the room sees the animation. Spells are ordinary drawings, so you
can select, move, rotate, hide and delete them like any other shape.

## Using it

1. Click the **Spell Effects** tool (sparkle icon) in the toolbar.
2. Pick a shape: Circle, Square, Cone or Line.
3. Open **Spell Settings** (sliders icon) to choose the effect, colour, speed and opacity.
4. Drag on the map. A label shows the size as you drag.
   - Circle: drag out from the centre (radius)
   - Square: drag from one corner
   - Cone / Line: drag from the caster toward the target
   - Aura: click a token to give it an aura of the default size (set in Spell Settings),
     or drag out from a token to size it. Auras are measured from the token's edge, like a
     5e emanation, and follow the token when it moves. Deleting the token deletes its aura.
   - Sizes snap to whole grid squares. Hold **Alt** while dragging to turn snapping off.
5. To change a spell later, right-click it and choose **Edit Spell Effect**.

## Areas that end by themselves

**Lasts (rounds)** in Spell Settings, or on a spell you're editing, gives it a time limit. The
Battle Cards extension counts the rounds and clears it; without Battle Cards it stays.

## Casting from Battle Cards

**Place** on a Battle Cards card hands the spell to this extension: the right shape and size
follows the pointer (cones and lines start at the caster's edge), one click puts it down, Escape
calls it off, and Battle Cards ticks whoever is inside. `src/cast.ts` has the messages.

## Animated art

In **Spell Settings → Animated art**, search (e.g. "wolves", "fire line", "cone") or scroll
the groups, and pick an animation (pick it again, or **Off**, to go
back to the drawn effects; picking a drawn effect also turns art off). The symbols under
each one show its shapes: ○ circle (and auras), □ square, ◁ cone, ━ line. Drawing a shape
the art doesn't cover uses the drawn effect you have selected. Colour, speed and opacity
only change drawn effects. Right-click → **Edit Spell Effect** switches existing spells
between art and drawn effects.

The animations are looping videos in `public/art/`. `src/art.ts` has the hand-tuned
Featured list; `src/art-catalog.json` the rest (made by measuring each clip's frame). They are from [JB2A](https://www.patreon.com/JB2A)'s free content,
licensed **CC BY-NC-SA 4.0** (Conjure animals is not JB2A's and has no such limit): free to use and share non-commercially with credit (see
`public/art/CREDITS.md`). Don't sell anything that includes them. JB2A's Patreon has
hundreds more, which can be added the same way for your own use.

## Running it locally

```bash
npm install
npm run dev
```

In Owlbear Rodeo: Profile → Add Extension → `http://localhost:5173/manifest.json`,
then enable it in your room.

## Publishing on GitHub Pages

1. Push this folder to a new GitHub repo.
2. Repo **Settings → Pages → Source: GitHub Actions**.
3. Pushing to `main` builds and deploys automatically.
4. Add `https://<your-user>.github.io/<repo>/manifest.json` in Owlbear Rodeo.

Before publishing, change `ID` in `src/constants.ts` to something unique to you.

## How it works

- `src/tool.ts`: the toolbar tool, shape modes, drag preview, settings button and right-click menu.
- `src/cast.ts`: placing a spell another extension asks for.
- `src/geometry.ts`: turns a drag into a shape (circles and squares are Shape items;
  cones and lines are Curve polygons rotated to face the pointer).
- `src/reconcile.ts`: runs for every player. It watches for spell shapes and attaches
  a **local** animated effect to each one, so shaders never go over the network.
- `src/shaders.ts`: the SkSL shaders. All presets share one prelude (noise, shape masks)
  and each adds a short body. `coord` spans the attached shape's bounds.
- `src/presets.ts`: preset names and default colours.
- `src/art.ts`, `src/artItem.ts`: the animated art options and the local video item that
  is fitted over a spell shape (instead of the shader) when its art has that shape.

### Adding a new effect

1. Write a body in `src/shaders.ts` (see `FIRE` for the pattern) and add it to `SHADERS`.
2. Add a matching entry with three colours (dark, main, highlight) to `PRESETS` in `src/presets.ts`.
3. Run `npm run test:shaders`. It compiles every shader with Skia (the renderer Owlbear uses)
   and writes `shader-preview.png` so you can see them without opening Owlbear.

## Troubleshooting

- **The animation is offset from the outline on rotated cones or lines:** the effect fills
  the attached item's bounds. If your Owlbear version measures bounds differently, check
  `buildSpellShape` in `src/geometry.ts`.
- **Nothing animates:** open the browser console (F12) and look for `[spell-effects]` errors.
  A shader compile error shows up there.
