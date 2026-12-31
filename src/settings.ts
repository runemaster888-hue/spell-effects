import OBR, { type Theme } from "@owlbear-rodeo/sdk";
import {
  asset,
  DEFAULT_SETTINGS,
  readToolSettings,
  type SpellData,
  SPELL_KEY,
  TOOL_ID,
  type ToolSettings,
} from "./constants";
import { getPreset, PRESETS, rgbToHex } from "./presets";
import { ART, artShapes, artThumb, GROUPS } from "./art";

/**
 * Popover UI. Two modes:
 *  - default: edits the tool's settings for the next spell you draw
 *  - ?edit=id1,id2: edits existing spell shapes (opened from the right-click menu)
 */

const params = new URLSearchParams(window.location.search);
const editIds = (params.get("edit") ?? "").split(",").filter(Boolean);
const editing = editIds.length > 0;

const style = document.createElement("style");
style.textContent = `
  :root { color-scheme: dark; --bg: #222639; --text: #fff; --muted: rgba(255,255,255,0.7); --accent: #bb99ff; --line: rgba(255,255,255,0.12); }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Roboto, system-ui, sans-serif; font-size: 13px; color: var(--text); background: transparent; }
  #app { padding: 14px 16px 16px; }
  h1 { font-size: 15px; font-weight: 500; margin: 0 0 12px; }
  .label { color: var(--muted); font-size: 12px; margin: 14px 0 6px; display: flex; justify-content: space-between; }
  .presets { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .preset { border: 2px solid transparent; border-radius: 10px; padding: 0; cursor: pointer; background: none; color: var(--text); font: inherit; font-size: 11px; }
  .preset .sw { display: block; height: 38px; border-radius: 8px; }
  .preset span { display: block; padding: 3px 0 2px; }
  .preset.active { border-color: var(--accent); }
  .row { display: flex; align-items: center; gap: 10px; }
  input[type=range] { width: 100%; accent-color: var(--accent); }
  input[type=color] { width: 40px; height: 28px; border: none; padding: 0; background: none; cursor: pointer; }
  input[type=number] { width: 60px; background: transparent; color: var(--text); border: 1px solid var(--line); border-radius: 6px; padding: 4px 6px; }
  label.check { display: flex; align-items: center; gap: 8px; cursor: pointer; }
  input[type=checkbox] { accent-color: var(--accent); }
  .hint { color: var(--muted); font-size: 11px; margin-top: 12px; line-height: 1.4; }
  .note { color: var(--muted); font-size: 11px; line-height: 1.35; }
  .hidden { display: none !important; }
  .art { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
  .art button { border: 2px solid transparent; border-radius: 10px; padding: 2px 0 3px; cursor: pointer; background: rgba(0,0,0,0.25); color: var(--text); font: inherit; font-size: 10.5px; line-height: 1.15; overflow-wrap: anywhere; min-width: 0; }
  .art button img { display: block; width: 44px; height: 44px; margin: 2px auto 1px; object-fit: contain; }
  .art button small { display: block; color: var(--muted); font-size: 10px; letter-spacing: 1px; }
  .art button.active { border-color: var(--accent); }
  .art button.off { display: flex; align-items: center; justify-content: center; min-height: 68px; color: var(--muted); }
  #artSearch { width: 100%; background: transparent; color: var(--text); border: 1px solid var(--line); border-radius: 6px; padding: 6px 8px; margin-bottom: 6px; font: inherit; }
  #artBox { max-height: 330px; overflow-y: auto; padding-right: 2px; }
  .art-group { color: var(--muted); font-size: 11px; margin: 8px 0 4px; grid-column: 1 / -1; }
  .credit { color: var(--muted); font-size: 10.5px; margin-top: 6px; line-height: 1.35; }
  .credit a { color: var(--muted); }
`;
document.head.appendChild(style);

function applyTheme(theme: Theme) {
  const root = document.documentElement.style;
  root.setProperty("--text", theme.text.primary);
  root.setProperty("--muted", theme.text.secondary);
  root.setProperty("--accent", theme.primary.main);
  root.setProperty("--line", theme.mode === "DARK" ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.15)");
  document.documentElement.style.colorScheme = theme.mode === "DARK" ? "dark" : "light";
}

const app = document.getElementById("app")!;
app.innerHTML = `
  <h1>${editing ? "Edit spell effect" : "Spell effect"}</h1>
  <div class="label">Effect</div>
  <div class="presets" id="presets"></div>

  <div class="label"><span>Animated art</span><span>shapes</span></div>
  <input id="artSearch" type="search" placeholder="Search ${ART.length} animations (fire, wolves, line…)" />
  <div id="artBox"><div class="art" id="art"></div></div>
  <div class="credit">Art plays on the shapes shown under it (○ circle, □ square, ◁ cone, ━ line; auras use ○); other shapes use the drawn effect above. Colour, speed and opacity change drawn effects only. Animations by <a href="https://www.patreon.com/JB2A" target="_blank" rel="noopener">JB2A</a> (free content, CC BY-NC-SA 4.0), except Conjure animals, made for this extension.</div>

  <div class="label">Colour</div>
  <div class="row">
    <label class="check"><input type="checkbox" id="useCustom" /> Custom colour</label>
    <input type="color" id="color" />
  </div>

  <div class="label"><span>Speed</span><span id="speedVal"></span></div>
  <input type="range" id="speed" min="0.25" max="3" step="0.05" />

  <div class="label"><span>Opacity</span><span id="opacityVal"></span></div>
  <input type="range" id="opacity" min="0.2" max="1" step="0.05" />

  <div class="label">Lasts (rounds)</div>
  <div class="row"><input type="number" id="rounds" min="1" max="600" step="1" placeholder="–" /><span class="note">Blank stays until you delete it. Battle Cards counts the rounds and clears it.</span></div>

  <div id="toolOnly">
    <div class="label">Line width (grid squares)</div>
    <input type="number" id="lineWidth" min="0.5" max="10" step="0.5" />
    <div class="label">Aura reach when you click a token (grid squares)</div>
    <input type="number" id="auraRadius" min="0.5" max="20" step="0.5" />
    <div class="label">Grid</div>
    <label class="check"><input type="checkbox" id="snap" /> Snap to grid (hold Alt to override)</label>
  </div>

  <div class="hint">${
    editing
      ? "Changes apply to the selected spells for everyone."
      : "Drag on the map to draw. In Aura mode, click a token (or drag out from it) and the aura follows it. Right-click a spell to change it later."
  }</div>
`;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const presetsEl = $("presets");
const useCustom = $<HTMLInputElement>("useCustom");
const color = $<HTMLInputElement>("color");
const speed = $<HTMLInputElement>("speed");
const opacity = $<HTMLInputElement>("opacity");
const lineWidth = $<HTMLInputElement>("lineWidth");
const snap = $<HTMLInputElement>("snap");
const rounds = $<HTMLInputElement>("rounds");
const auraRadius = $<HTMLInputElement>("auraRadius");
if (editing) $("toolOnly").classList.add("hidden");

let state: ToolSettings = { ...DEFAULT_SETTINGS };

for (const preset of PRESETS) {
  const [a, b, c] = preset.colors.map(rgbToHex);
  const btn = document.createElement("button");
  btn.className = "preset";
  btn.dataset.id = preset.id;
  btn.innerHTML = `<i class="sw" style="background: radial-gradient(circle at 40% 40%, ${c}, ${b} 45%, ${a})"></i><span>${preset.label}</span>`;
  btn.onclick = () => {
    state.preset = preset.id;
    state.art = null; // picking a drawn effect turns art off
    render();
    save(true);
  };
  presetsEl.appendChild(btn);
}

const artEl = $("art");
const artSearch = $<HTMLInputElement>("artSearch");
const shapeWords: Record<string, string> = { "○ □": "circle square aura round", "◁": "cone", "━": "line wall beam bolt ray" };
function makeArtButtons() {
  artEl.innerHTML = "";
  const q = artSearch.value.trim().toLowerCase();
  const terms = q.split(/\s+/).filter(Boolean);
  const off = document.createElement("button");
  off.className = "off";
  off.dataset.id = "";
  off.textContent = "Off";
  off.title = "No art: drawn effect only";
  off.onclick = () => {
    state.art = null;
    render();
    save(true);
  };
  if (!q) artEl.appendChild(off);
  for (const group of GROUPS) {
    const list = ART.filter((art) => {
      if (art.group !== group) return false;
      if (!terms.length) return true;
      const shapes = artShapes(art).split(" ").map((x) => shapeWords[x] ?? "").join(" ");
      const hay = `${art.label} ${art.group} ${art.id} ${shapes} ${shapeWords[artShapes(art)] ?? ""}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
    if (!list.length) continue;
    const head = document.createElement("div");
    head.className = "art-group";
    head.textContent = `${group} (${list.length})`;
    artEl.appendChild(head);
    for (const art of list) {
      const btn = document.createElement("button");
      btn.dataset.id = art.id;
      btn.title = art.label;
      btn.innerHTML = `<img alt="" loading="lazy" src="${asset(`art/thumbs/${artThumb(art)}.webp`)}"><span>${art.label}</span><small>${artShapes(art)}</small>`;
      btn.onclick = () => {
        state.art = state.art === art.id ? null : art.id;
        render();
        save(true);
      };
      artEl.appendChild(btn);
    }
  }
  render();
}
artSearch.oninput = () => makeArtButtons();

function render() {
  for (const el of presetsEl.querySelectorAll<HTMLElement>(".preset")) {
    el.classList.toggle("active", el.dataset.id === state.preset && !state.art);
  }
  for (const el of artEl.querySelectorAll<HTMLElement>("button")) {
    el.classList.toggle("active", (el.dataset.id || null) === (state.art ?? null));
  }
  useCustom.checked = state.customColor !== null;
  color.value = state.customColor ?? rgbToHex(getPreset(state.preset).colors[1]);
  color.disabled = !useCustom.checked;
  color.style.opacity = useCustom.checked ? "1" : "0.4";
  speed.value = String(state.speed);
  $("speedVal").textContent = `${state.speed.toFixed(2)}×`;
  opacity.value = String(state.opacity);
  $("opacityVal").textContent = `${Math.round(state.opacity * 100)}%`;
  lineWidth.value = String(state.lineWidth);
  snap.checked = state.snap;
  auraRadius.value = String(state.auraRadius);
  if (document.activeElement !== rounds) rounds.value = state.rounds ? String(state.rounds) : "";
}

let timer: number | undefined;
function save(immediate = false) {
  window.clearTimeout(timer);
  if (immediate) void write();
  else timer = window.setTimeout(write, 120);
}

async function write() {
  if (editing) {
    await OBR.scene.items.updateItems(editIds, (items) => {
      for (const item of items) {
        const current = item.metadata[SPELL_KEY] as SpellData | undefined;
        if (!current) continue;
        item.metadata[SPELL_KEY] = {
          ...current,
          preset: state.preset,
          customColor: state.customColor,
          speed: state.speed,
          opacity: state.opacity,
          art: state.art ?? null,
          rounds: state.rounds ?? null,
        };
      }
    });
  } else {
    await OBR.tool.setMetadata(TOOL_ID, { settings: state });
  }
}

useCustom.onchange = () => {
  state.customColor = useCustom.checked ? color.value : null;
  render();
  save(true);
};
color.oninput = () => {
  state.customColor = color.value;
  save();
};
speed.oninput = () => {
  state.speed = Number(speed.value);
  render();
  save();
};
opacity.oninput = () => {
  state.opacity = Number(opacity.value);
  render();
  save();
};
lineWidth.onchange = () => {
  state.lineWidth = Math.max(0.5, Number(lineWidth.value) || 1);
  render();
  save(true);
};
auraRadius.onchange = () => {
  state.auraRadius = Math.max(0.5, Number(auraRadius.value) || 2);
  render();
  save(true);
};
rounds.onchange = () => {
  const n = Math.round(Number(rounds.value));
  state.rounds = n > 0 ? Math.min(600, n) : null;
  save(true);
};
snap.onchange = () => {
  state.snap = snap.checked;
  save(true);
};

OBR.onReady(async () => {
  OBR.theme.getTheme().then(applyTheme);
  OBR.theme.onChange(applyTheme);

  if (editing) {
    const items = await OBR.scene.items.getItems(editIds);
    const first = items.map((i) => i.metadata[SPELL_KEY] as SpellData | undefined).find(Boolean);
    if (first) state = { ...state, ...first };
  } else {
    state = readToolSettings((await OBR.tool.getMetadata(TOOL_ID)) ?? {});
  }
  render();
});

makeArtButtons();
