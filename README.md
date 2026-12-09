# Spell Effects for Owlbear Rodeo

Draw animated spell areas on the map: **circle, square, cone, line and token auras**, with
**Fire, Frost, Arcane, Poison, Lightning, Radiant and Necrotic** effects.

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
- `src/geometry.ts`: turns a drag into a shape (circles and squares are Shape items;
  cones and lines are Curve polygons rotated to face the pointer).
- `src/reconcile.ts`: runs for every player. It watches for spell shapes and attaches
  a **local** animated effect to each one, so shaders never go over the network.
- `src/shaders.ts`: the SkSL shaders. All presets share one prelude (noise, shape masks)
  and each adds a short body. `coord` spans the attached shape's bounds.
- `src/presets.ts`: preset names and default colours.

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
