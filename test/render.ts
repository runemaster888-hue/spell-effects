// Compiles every shader with Skia (CanvasKit) and renders a contact sheet.
// Each spell is drawn like Owlbear does it: a full-viewport shader whose `model`
// uniform maps screen pixels into the shape's local space (inverse of its
// position + rotation). The shape's outline is drawn on top in white so you can
// check that the animation fills it exactly.
// Usage: node test/render.ts <time> <out.png>
import CanvasKitInit from "canvaskit-wasm";
import { writeFileSync } from "node:fs";
import { SHADERS } from "../src/shaders.ts";
import { PRESETS } from "../src/presets.ts";

const time = Number(process.argv[2] ?? 100);
const out = process.argv[3] ?? "shader-preview.png";
const CK = await CanvasKitInit();
const dpi = 40;
const CELL_W = 1420;
const ROW_H = 360;

// kind code, local area, screen position of the shape's origin, rotation in degrees
const shapes = [
  { code: 0, area: [320, 320], pos: [180, 180], rot: 0 }, // circle r=4 (origin = centre)
  { code: 1, area: [240, 240], pos: [370, 60], rot: 0 }, // square 6 (origin = top-left)
  { code: 2, area: [320, 320], pos: [650, 250], rot: -30 }, // cone 8, rotated
  { code: 3, area: [320, 40], pos: [1000, 300], rot: -40 }, // line 8x1, rotated
];

function outline(code: number, [w, h]: number[]): number[][] {
  if (code === 0) {
    const r = w / 2;
    return Array.from({ length: 64 }, (_, i) => [Math.cos((i / 64) * Math.PI * 2) * r, Math.sin((i / 64) * Math.PI * 2) * r]);
  }
  if (code === 1) return [[0, 0], [w, 0], [w, h], [0, h]];
  if (code === 2) return [[0, 0], [w, -h / 2], [w, h / 2]];
  return [[0, -h / 2], [w, -h / 2], [w, h / 2], [0, h / 2]];
}

const H = PRESETS.length * ROW_H + 10;
const surface = CK.MakeSurface(CELL_W, H)!;
const canvas = surface.getCanvas();
canvas.clear(CK.Color(52, 58, 50, 1));
const gp = new CK.Paint();
gp.setColor(CK.Color(90, 96, 86, 1));
gp.setStyle(CK.PaintStyle.Stroke);
for (let x = 0; x < CELL_W; x += dpi) canvas.drawLine(x, 0, x, H, gp);
for (let y = 0; y < H; y += dpi) canvas.drawLine(0, y, CELL_W, y, gp);
const op = new CK.Paint();
op.setColor(CK.Color(255, 255, 255, 0.9));
op.setStyle(CK.PaintStyle.Stroke);
op.setStrokeWidth(2);
op.setAntiAlias(true);

let failed = 0;
PRESETS.forEach((preset, row) => {
  let errs = "";
  const eff = CK.RuntimeEffect.Make(SHADERS[preset.id], (e: string) => (errs += e));
  if (!eff) {
    console.error(`✗ ${preset.id}: ${errs}`);
    failed++;
    return;
  }
  console.log(`✓ ${preset.id} compiled`);
  const oy = row * ROW_H + 10;
  shapes.forEach((s, i) => {
    const a = (s.rot * Math.PI) / 180;
    const [px, py] = [s.pos[0], s.pos[1] + oy];
    // model = inverse(translate(px,py) * rotate(a)); column-major mat3
    const c = Math.cos(a), sn = Math.sin(a);
    const tx = -(c * px + sn * py), ty = -(-sn * px + c * py);
    const model = [c, -sn, 0, sn, c, 0, tx, ty, 1];
    const [ca, cb, cc] = preset.colors;
    const u = [...model, ...s.area, time, s.code, ...ca, ...cb, ...cc, 1, 1, dpi, 0.37 + i];
    const paint = new CK.Paint();
    paint.setShader(eff.makeShader(u));
    canvas.drawRect(CK.LTRBRect(0, oy - 10, CELL_W, oy + ROW_H - 10), paint);
    // outline in the same transform
    const pts = outline(s.code, s.area).map(([x, y]) => [px + x * c - y * sn, py + x * sn + y * c]);
    const path = new CK.Path();
    path.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) path.lineTo(p[0], p[1]);
    path.close();
    canvas.drawPath(path, op);
  });
});
writeFileSync(out, surface.makeImageSnapshot().encodeToBytes()!);
console.log(failed ? `${failed} failed` : "all shaders compiled", "->", out);
process.exit(failed ? 1 : 0);
