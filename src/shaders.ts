/**
 * SkSL shaders for the animated spell areas.
 *
 * Every effect is a VIEWPORT effect placed on the spell shape's position and
 * rotation (the same approach as Owlbear's own Ranges extension). The built-in
 * `model` uniform turns each screen pixel into the shape's own local
 * coordinates, and `area` holds the shape's exact size, so the animation lines
 * up with the outline no matter how the shape is moved, rotated or scaled.
 * Each preset is the shared PRELUDE + one BODY dropped into the shared main().
 *
 * Shape codes (uniform `shape`):
 *   0 = circle   (bounds are the circle's box)
 *   1 = square   (bounds are the square)
 *   2 = cone     (apex at the middle of the left edge, opening toward +x)
 *   3 = line     (starts on the left edge, runs toward +x)
 */

const PRELUDE = /* glsl */ `
uniform mat3 model;
uniform vec2 area;
uniform float time;
uniform float shape;
uniform vec3 colA;
uniform vec3 colB;
uniform vec3 colC;
uniform float speed;
uniform float intensity;
uniform float dpi;
uniform float seed;
uniform float angle; // the shape's rotation in radians
uniform vec2 scl;    // the shape's scale

// Hash without sine (Dave Hoskins) - stable for large inputs
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

const mat2 ROT = mat2(0.8, 0.6, -0.6, 0.8);

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 5; i++) {
    v += amp * vnoise(p);
    p = ROT * p * 2.03 + 17.1;
    amp *= 0.5;
  }
  return v / 0.96875;
}

// Ridged noise: bright thin creases where the noise crosses 0.5
float ridge(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
    v += amp * n * n;
    p = ROT * p * 2.1 + 5.3;
    amp *= 0.5;
  }
  return v / 0.9375;
}

// Returns (distance to nearest cell point, distance to second nearest)
vec2 voronoi(vec2 p) {
  vec2 g = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y));
      vec2 r = o + hash22(g + o) - f;
      float d = dot(r, r);
      if (d < d1) {
        d2 = d1;
        d1 = d;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  return sqrt(vec2(d1, d2));
}

// Twinkling points: one possible point per noise cell
float sparkles(vec2 p, float t, float density) {
  vec2 g = floor(p);
  vec2 f = fract(p);
  vec2 h = hash22(g + seed);
  float on = step(1.0 - density, h.x);
  vec2 pos = 0.2 + 0.6 * hash22(g + 31.7);
  float tw = 0.5 + 0.5 * sin(t * (2.0 + h.y * 5.0) + h.x * 40.0);
  float d = length(f - pos);
  return on * tw * tw * smoothstep(0.12, 0.0, d);
}

// Star-shaped glint: a bright core with a cross flare that flashes on and off
float starGlint(vec2 p, float t, float density) {
  vec2 g = floor(p);
  vec2 f = fract(p);
  vec2 h = hash22(g + seed + 4.0);
  float on = step(1.0 - density, h.x);
  vec2 dd = f - (0.25 + 0.5 * hash22(g + 19.3));
  float tw = pow(0.5 + 0.5 * sin(t * (1.5 + h.y * 3.0) + h.x * 50.0), 2.5);
  float core = smoothstep(0.1, 0.0, length(dd));
  float flare = smoothstep(0.02, 0.0, abs(dd.x)) * smoothstep(0.38, 0.0, abs(dd.y))
              + smoothstep(0.02, 0.0, abs(dd.y)) * smoothstep(0.38, 0.0, abs(dd.x));
  return on * tw * (core + flare) * 1.4;
}

// One feathery frost arm along +x: a slightly bent, tapering spine with side
// fronds at 60 degrees. freq = frond spacing, bend = curve/wobble, asym = how
// much longer the fronds are on one side than the other.
float frostArm(vec2 r, float len, float freq, float bend, float asym) {
  float u = r.x;
  if (u < 0.0 || u > len) {
    return 0.0;
  }
  float yb = r.y - sin(u * 6.0 + bend * 20.0) * 0.04 * u - bend * u * 0.18;
  float v = abs(yb);
  float tip = 1.0 - u / len;
  float spine = smoothstep(0.016 + 0.028 * tip, 0.0, v);
  // Fronds grow outward at 60 degrees; u0 is where each one leaves the spine
  float u0 = u - v * 0.577;
  float frond = 0.0;
  if (u0 > 0.03 && u0 < len) {
    float q = u0 * freq;
    float dq = abs(fract(q + 0.5) - 0.5) / freq * 0.866;
    float side = yb > 0.0 ? asym : 2.0 - asym;
    // some fronds are missing or stunted
    float fh = hash12(vec2(floor(q + 0.5), bend * 97.0 + (yb > 0.0 ? 1.0 : 2.0)));
    float reach = (len - u0) * 0.5 * side * (0.35 + 0.65 * fh) * step(0.2, fh);
    frond = smoothstep(0.014, 0.0, dq) * smoothstep(reach, reach * 0.5, v);
  }
  return max(spine, frond * 0.75);
}

// A layer of scattered, irregular frost crystals (3x3 neighbours so they overlap).
// grow (0-1) is how far the frost has spread at this pixel; each crystal also
// breathes in and out on its own timing. Arms vary in length, angle and shape,
// and some are stunted, so no two crystals match.
float frostCrystals(vec2 p, float s, float grow, float t) {
  vec2 g = floor(p);
  vec2 f = fract(p);
  float acc = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y));
      vec2 id = g + o;
      vec2 h = hash22(id + s);
      if (h.x < 0.8) {
        vec2 r = f - (o + 0.15 + 0.7 * hash22(id + s + 11.0));
        float ang = h.y * 6.2831;
        float ca = cos(ang);
        float sa = sin(ang);
        r = vec2(r.x * ca + r.y * sa, -r.x * sa + r.y * ca);
        float th = atan(r.y, r.x);
        float k = floor((th + 0.5236) / 1.0472);
        vec2 ah = hash22(id + k * 3.1 + s);
        vec2 ah2 = hash22(id + k * 7.7 + s + 2.0);
        float thm = th - k * 1.0472 - (ah2.x - 0.5) * 0.45;
        vec2 rr = vec2(cos(thm), sin(thm)) * length(r);
        float breathe = 0.75 + 0.25 * sin(t * 0.8 + h.y * 40.0);
        float len = (0.22 + 0.63 * ah.x) * (ah.y < 0.15 ? 0.35 : 1.0) * grow * breathe;
        acc = max(acc, frostArm(rr, len, 8.0 + 7.0 * ah2.y, ah.y - 0.5, 0.55 + 0.9 * ah2.x));
      }
    }
  }
  return acc;
}

// Distance (in world pixels) from q to the shape's edge; negative = outside
float edgeDist(vec2 q) {
  if (shape < 0.5) {
    float r = min(area.x, area.y) * 0.5;
    return r - length(q - area * 0.5);
  }
  if (shape > 1.5 && shape < 2.5) {
    float k = (area.y * 0.5) / max(area.x, 1.0);
    float y = abs(q.y - area.y * 0.5);
    float side = (k * q.x - y) / sqrt(1.0 + k * k);
    return min(side, area.x - q.x);
  }
  return min(min(q.x, area.x - q.x), min(q.y, area.y - q.y));
}

// Shift from the shape's local origin to the (0,0)-(area) box the shapes are defined in:
// circles are centred on their position, squares start at their top-left,
// cones and lines start at the caster in the middle of their left edge
vec2 areaOffset() {
  if (shape < 0.5) {
    return area * 0.5;
  }
  if (shape > 1.5) {
    return vec2(0.0, area.y * 0.5);
  }
  return vec2(0.0);
}

// Where the spell originates: centre for circle/square, caster for cone/line
vec2 originPt() {
  if (shape > 1.5) {
    return vec2(0.0, area.y * 0.5);
  }
  return area * 0.5;
}

// Cone and line effects stream away from the caster
vec2 flowDir() {
  return shape > 1.5 ? vec2(1.0, 0.0) : vec2(0.0, 0.0);
}

// Rough area of the area in pixels (radius or length)
float extentPx() {
  if (shape > 1.5) {
    return area.x;
  }
  return min(area.x, area.y) * 0.5;
}
`;

const MAIN_START = /* glsl */ `
half4 main(float2 screen) {
  // The effect itself is never rotated or scaled; it sits on the shape's position
  // and we undo the shape's rotation and scale here, so the result doesn't depend
  // on how Owlbear transforms effects.
  vec2 lp = (model * vec3(screen, 1.0)).xy;
  float ca = cos(angle);
  float sa = sin(angle);
  lp = vec2(lp.x * ca + lp.y * sa, -lp.x * sa + lp.y * ca) / scl;
  vec2 coord = lp + areaOffset();
  if (coord.x < 0.0 || coord.y < 0.0 || coord.x > area.x || coord.y > area.y) {
    return half4(0.0);
  }
  float d = edgeDist(coord);
  if (d <= 0.0) {
    return half4(0.0);
  }
  float cell = max(dpi, 1.0);
  vec2 p = coord / cell + seed * 13.17;
  vec2 rel = (coord - originPt()) / cell;
  float ext = max(extentPx() / cell, 0.5);
  float t = time * speed;
  float inside = smoothstep(0.0, cell * 0.12, d);
  float rim = 1.0 - smoothstep(0.0, cell * 0.45, d);
  vec2 w = flowDir();
  vec3 col = vec3(0.0);
  float a = 0.0;
`;

const MAIN_END = /* glsl */ `
  a = clamp(a, 0.0, 1.0) * inside * intensity;
  col = clamp(col, 0.0, 1.0);
  return half4(col * a, a);
}
`;

const FIRE = /* glsl */ `
  float n1 = fbm(p * 1.3 - w * t * 1.1 + vec2(t * 0.11, -t * 0.07));
  float n2 = fbm(p * 2.7 + n1 * 1.8 - w * t * 1.9 + vec2(-t * 0.23, t * 0.19));
  float heat = n2 * 0.85 + n1 * 0.35 - 0.15;
  float core = clamp(d / (cell * 1.5), 0.0, 1.0);
  heat += core * 0.25 + rim * 0.15;
  heat = clamp(heat, 0.0, 1.0);
  col = mix(colA, colB, smoothstep(0.25, 0.6, heat));
  col = mix(col, colC, smoothstep(0.62, 0.92, heat));
  a = smoothstep(0.15, 0.55, heat) * 0.8 + 0.08;
  float e = sparkles(p * 3.0 - w * t * 2.5 - vec2(0.0, t * 0.6), t, 0.12);
  col += colC * e;
  a = max(a, e);
`;

const FROST = /* glsl */ `
  // Rime frost: small, irregular feathery ice crystals over a pale frosted haze.
  // A ragged frost front creeps in from the edges, fills the area, then slowly
  // pulls back, while each crystal breathes in and out. Runs at half speed.
  float tf = t * 0.5;
  float patches = fbm(p * 0.45 + seed);
  float depth = d / cell + (patches - 0.5) * 1.6;
  float cycle = 0.5 - 0.5 * cos(tf * 0.35);
  float front = ext * (0.2 + 0.95 * cycle);
  float grow = smoothstep(front + 0.9, front - 0.9, depth);
  float big = frostCrystals(p * 0.9, seed, grow, tf);
  float small = frostCrystals(p * 2.1 + 3.3, seed + 5.0, grow, tf);
  float edge = clamp(1.0 - d / (cell * 1.6), 0.0, 1.0);
  float cover = smoothstep(0.2, 0.8, patches * 0.9 + edge * 0.6) * (0.25 + 0.75 * grow);
  float crystals = max(big, small * 0.75) * (0.45 + 0.55 * cover);
  float mist = fbm(p * 0.8 + vec2(tf * 0.07, -tf * 0.04) - w * tf * 0.15);
  float shimmer = 0.85 + 0.15 * sin(tf * 0.9 + patches * 6.0);
  float haze = 0.15 + cover * 0.32 + mist * 0.15;
  col = mix(colA, colB, 0.6 + mist * 0.4);
  col = mix(col, colC, clamp(crystals + cover * 0.3, 0.0, 1.0));
  a = haze + crystals * 0.7 * shimmer + rim * 0.2;
  // Sparkle: scattered glints across the frost, plus fine glitter on the crystals
  float g1 = starGlint(p * 2.6, tf * 2.2, 0.35) * (0.5 + cover);
  float g2 = starGlint(p * 5.0 + 7.0, tf * 3.0, 0.4) * clamp(crystals * 1.5 + cover * 0.4, 0.0, 1.0);
  float glint = clamp(g1 + g2, 0.0, 1.0);
  col += colC * glint;
  a = max(a, glint);
`;

const ARCANE = /* glsl */ `
  float r = length(rel);
  float ang = r * 0.55 - t * 0.6;
  float cs = cos(ang);
  float sn = sin(ang);
  vec2 sw = vec2(cs * rel.x - sn * rel.y, sn * rel.x + cs * rel.y);
  float swirl = fbm(sw * 1.4 + seed * 7.0);
  float band = abs(fract(r * 0.7 - t * 0.4) - 0.5);
  float ring = 1.0 - smoothstep(0.0, 0.06, band);
  float th = atan(rel.y, rel.x);
  float runes = ring * (0.4 + 0.6 * step(0.2, sin(th * 14.0 - t * 1.3 + r)));
  col = mix(colA, colB, swirl);
  col = mix(col, colC, clamp(runes * 0.8 + rim * 0.4, 0.0, 1.0));
  a = 0.3 + swirl * 0.35 + runes * 0.5 + rim * 0.35;
  float s = sparkles(sw * 3.5, t, 0.15);
  col += colC * s;
  a = max(a, s);
`;

const POISON = /* glsl */ `
  vec2 q2 = p * 0.9 - w * t * 0.4;
  float n1 = fbm(q2 + vec2(t * 0.08, t * 0.05));
  float n2 = fbm(q2 * 1.9 + n1 * 2.2 - vec2(t * 0.12, -t * 0.09));
  float cloud = smoothstep(0.25, 0.85, n2 * 0.75 + n1 * 0.45);
  col = mix(colA, colB, cloud);
  col = mix(col, colC, smoothstep(0.7, 1.0, n2) * 0.6);
  a = 0.25 + cloud * 0.55 + rim * 0.2;
  float b = sparkles(p * 2.2 - vec2(t * 0.2, t * 0.3) - w * t * 0.5, t * 0.8, 0.1);
  col += colC * b * 0.6;
  a = max(a, b * 0.7);
`;

const LIGHTNING = /* glsl */ `
  float tick = floor(t * 9.0);
  vec2 o1 = hash22(vec2(tick, seed)) * 50.0;
  float bolt = pow(ridge(p * 0.6 + o1 - w * t * 0.5), 3.5);
  float bolt2 = pow(ridge(p * 1.3 + o1.yx * 1.3), 5.0);
  float flash = 0.6 + 0.4 * hash12(vec2(tick, 3.0 + seed));
  float haze = fbm(p * 1.2 + vec2(t * 0.2, 0.0));
  float arcs = smoothstep(0.25, 0.75, bolt * 1.3 + bolt2 * 0.7);
  col = mix(colA, colB, haze * 0.8);
  col = mix(col, colC, arcs);
  a = 0.2 + haze * 0.2 + arcs * flash + rim * 0.25;
`;

const RADIANT = /* glsl */ `
  float r = length(rel);
  vec2 dir = rel / max(r, 0.001);
  float th = atan(rel.y, rel.x);
  float wob = fbm(dir * 1.5 + vec2(t * 0.15));
  float rays = pow(0.5 + 0.5 * sin(th * 7.0 + wob * 5.0 - t * 0.3), 4.0) * 0.6
             + pow(0.5 + 0.5 * sin(th * 13.0 - wob * 4.0 + t * 0.45), 6.0) * 0.5;
  rays *= 0.6 + 0.4 * fbm(rel * 0.8 - dir * t * 0.8);
  float pulse = 0.85 + 0.15 * sin(t * 2.2);
  float glow = exp(-r / (ext * 0.6));
  col = mix(colA, colB, 0.4 + 0.6 * glow);
  col = mix(col, colC, clamp(rays * 0.6 * pulse + glow * 0.4, 0.0, 1.0));
  a = (0.25 + rays * 0.35 + glow * 0.35) * pulse + rim * 0.3;
  float m = sparkles(p * 3.0 - vec2(0.0, t * 0.5) - w * t * 0.6, t, 0.16);
  col += colC * m;
  a = max(a, m);
`;

const NECROTIC = /* glsl */ `
  float n1 = fbm(p * 1.2 + vec2(t * 0.07, -t * 0.05) - w * t * 0.3);
  float n2 = fbm(p * 2.2 + n1 * 2.5 + vec2(-t * 0.15, t * 0.1));
  float wisps = pow(ridge(p * 1.4 + n1 * 1.5 + vec2(t * 0.1, t * 0.13)), 5.0);
  float smoke = smoothstep(0.2, 0.8, n2);
  col = mix(colA, colB, smoke * 0.8);
  col = mix(col, colC, clamp(wisps * 0.7, 0.0, 1.0));
  a = 0.45 + smoke * 0.35 + wisps * 0.3 + rim * 0.15;
`;

function build(body: string) {
  return PRELUDE + MAIN_START + body + MAIN_END;
}

export const SHADERS = {
  fire: build(FIRE),
  frost: build(FROST),
  arcane: build(ARCANE),
  poison: build(POISON),
  lightning: build(LIGHTNING),
  radiant: build(RADIANT),
  necrotic: build(NECROTIC),
} as const;

export type PresetId = keyof typeof SHADERS;
