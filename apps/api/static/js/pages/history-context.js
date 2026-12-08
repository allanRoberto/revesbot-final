import { fetchHistory, fetchRoulettes } from "../core/api-client.js?v=3";
import { ResultsSocket } from "../core/results-socket.js?v=3";
import { setLiveStatus } from "../components/live-status.js?v=3";
import { bindRoulettePicker, fillRouletteCounts } from "../components/roulette-selector.js?v=4";
import { rouletteColor } from "../core/roulette-colors.js?v=3";
import { renderAnalysis } from "../components/context-analysis.js?v=3";

const SPAN = 5;
const LOAD = 2000;
const app = document.querySelector("#history-app");
const slug = app.dataset.slug;
const list = document.querySelector("#context-list");
const viewport = document.querySelector("#context-viewport");
const analysisBox = document.querySelector("#analysis-content");
const empty = document.querySelector("#empty-state");
const summary = document.querySelector("#results-summary");
const limitSelect = document.querySelector("#result-limit");
const status = document.querySelector("#live-status");
const statusText = document.querySelector("#live-status-text");
const socketToggle = document.querySelector("#socket-toggle");
const socketToggleIcon = document.querySelector("#socket-toggle-icon");
const settingsMenu = document.querySelector("#history-settings");
let items = []; // mais recente primeiro
let paused = false;

const val = (item) => Number(item.value ?? item.result);

function chip(value, extra = "") {
  const el = document.createElement("span");
  el.className = `ctx-chip ctx-chip--${rouletteColor(value)} ${extra}`.trim();
  el.textContent = String(value);
  el.dataset.value = String(value);
  return el;
}

let selectedValue = null;
let hoveredValue = null;

function applyHighlight() {
  viewport.querySelectorAll(".ctx-chip").forEach((el) => {
    const v = Number(el.dataset.value);
    el.classList.toggle("ctx-chip--hl", v === selectedValue || v === hoveredValue);
  });
}

function chipValue(event) {
  const el = event.target.closest(".ctx-chip");
  return el && viewport.contains(el) ? Number(el.dataset.value) : null;
}

viewport.addEventListener("mouseover", (event) => {
  const v = chipValue(event);
  if (v === hoveredValue) return;
  hoveredValue = v;
  applyHighlight();
});
viewport.addEventListener("mouseleave", () => { hoveredValue = null; applyHighlight(); });
viewport.addEventListener("click", (event) => {
  const v = chipValue(event);
  if (v === null) return;
  if (selectedValue === v) { selectedValue = null; hoveredValue = null; }
  else selectedValue = v;
  applyHighlight();
});

function group(label, values) {
  const box = document.createElement("div");
  box.className = "ctx-group";
  const title = document.createElement("small");
  title.textContent = label;
  const row = document.createElement("div");
  row.className = "ctx-group__row";
  values.forEach((v) => row.append(chip(v)));
  if (!values.length) row.append(Object.assign(document.createElement("em"), { textContent: "—" }));
  box.append(title, row);
  return box;
}

function buildRow(index) {
  const value = val(items[index]);
  const row = document.createElement("article");
  row.className = "ctx-row";
  const head = chip(value, "ctx-chip--main");
  row.append(head);

  let prev = -1;
  for (let i = index + 1; i < items.length; i++) if (val(items[i]) === value) { prev = i; break; }

  if (prev < 0) {
    const note = document.createElement("p");
    note.className = "ctx-row__note";
    note.textContent = "Sem ocorrência anterior no período carregado";
    row.append(note);
    return row;
  }
  // items é do mais novo para o mais antigo: "posteriores" = índices menores
  const before = items.slice(prev + 1, prev + 1 + SPAN).reverse().map(val);
  const afterChrono = items.slice(Math.max(0, prev - SPAN), prev).map(val).reverse();
  const mid = chip(value, "ctx-chip--main ctx-chip--ref");
  const wrap = document.createElement("div");
  wrap.className = "ctx-row__context";
  wrap.append(group(`${SPAN} anteriores`, before), mid, group(`${SPAN} posteriores`, afterChrono));
  row.append(wrap);
  return row;
}

function render() {
  const shown = Math.min(Number(limitSelect.value), items.length);
  const frag = document.createDocumentFragment();
  for (let i = 0; i < shown; i++) frag.append(buildRow(i));
  list.replaceChildren(frag);
  renderAnalysis(analysisBox, items);
  applyHighlight();
  summary.textContent = `${shown.toLocaleString("pt-BR")} resultados`;
  empty.hidden = shown > 0;
}

async function loadHistory() {
  summary.textContent = "Carregando…";
  try {
    const payload = await fetchHistory(slug, Math.max(LOAD, Number(limitSelect.value) + 500));
    items = payload.items || (payload.results || []).map((value) => ({ value }));
    render();
  } catch (_) {
    summary.textContent = "Não foi possível carregar";
    empty.hidden = false;
  }
}

const socket = new ResultsSocket({
  slug,
  onStatus: (state) => setLiveStatus(status, statusText, paused ? "paused" : state),
  onResult: (event) => {
    const item = event.full_result || { value: event.result };
    if (item._id && items.some((c) => c._id === item._id)) return;
    items.unshift(item);
    render();
  },
});

bindRoulettePicker({
  dialog: document.querySelector("#roulette-picker"),
  openButton: document.querySelector("#roulette-picker-open"),
  closeButton: document.querySelector("#roulette-picker-close"),
});

limitSelect.addEventListener("change", () => { settingsMenu.open = false; loadHistory(); });
socketToggle.addEventListener("click", async () => {
  paused = !paused;
  const label = paused ? "Retomar resultados ao vivo" : "Pausar resultados ao vivo";
  socketToggleIcon.textContent = paused ? "▶" : "⏸";
  socketToggle.setAttribute("aria-label", label);
  socketToggle.title = label;
  if (paused) { socket.disconnect(); setLiveStatus(status, statusText, "paused"); }
  else { await loadHistory(); socket.resume(); }
});

const root = document.documentElement;
const savedTheme = localStorage.getItem("revesbot-theme");
if (savedTheme) root.dataset.theme = savedTheme;
document.querySelector("#theme-toggle").addEventListener("click", () => {
  root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
  localStorage.setItem("revesbot-theme", root.dataset.theme);
});

fetchRoulettes().then((data) => fillRouletteCounts(document.querySelector("#roulette-list"), data)).catch(() => {});
await loadHistory();
socket.connect();
