// Compiles every shader with Skia (CanvasKit) and renders a contact sheet.
// Usage: node test/render.ts <time> <out.png>
import CanvasKitInit from "canvaskit-wasm";
import { writeFileSync } from "node:fs";
import { SHADERS } from "../src/shaders.ts";
import { PRESETS } from "../src/presets.ts";

const time = Number(process.argv[2] ?? 100);
const out = process.argv[3] ?? "sheet.png";
const CK = await CanvasKitInit();
const dpi = 40;
const shapes = [
  { code: 0, w: 320, h: 320 }, // circle r=4
  { code: 1, w: 240, h: 240 }, // square 6
  { code: 2, w: 320, h: 320 }, // cone 8
  { code: 3, w: 320, h: 40 }, // line 8x1
];
const W = 1320, H = PRESETS.length * 340 + 10;
const surface = CK.MakeSurface(W, H)!;
const canvas = surface.getCanvas();
canvas.clear(CK.Color(52, 58, 50, 1));
// faint grid like a battle map
const gp = new CK.Paint(); gp.setColor(CK.Color(90, 96, 86, 1)); gp.setStrokeWidth(1); gp.setStyle(CK.PaintStyle.Stroke);
for (let x = 0; x < W; x += dpi) canvas.drawLine(x, 0, x, H, gp);
for (let y = 0; y < H; y += dpi) canvas.drawLine(0, y, W, y, gp);
let failed = 0;
PRESETS.forEach((preset, row) => {
  let errs = "";
  const eff = CK.RuntimeEffect.Make(SHADERS[preset.id], (e: string) => (errs += e));
  if (!eff) { console.error(`✗ ${preset.id}: ${errs}`); failed++; return; }
  console.log(`✓ ${preset.id} compiled (${eff.getUniformFloatCount()} floats)`);
  let x = 10;
  shapes.forEach((s, i) => {
    const [a, b, c] = preset.colors;
    const u = [s.w, s.h, time, s.code, ...a, ...b, ...c, 1, 1, dpi, 0.37 + i];
    const shader = eff.makeShader(u);
    const paint = new CK.Paint();
    paint.setShader(shader);
    canvas.save();
    canvas.translate(x, row * 340 + 10);
    canvas.drawRect(CK.LTRBRect(0, 0, s.w, s.h), paint);
    canvas.restore();
    x += s.w + 20;
  });
});
writeFileSync(out, surface.makeImageSnapshot().encodeToBytes()!);
console.log(failed ? `${failed} failed` : "all shaders compiled", "->", out);
process.exit(failed ? 1 : 0);
