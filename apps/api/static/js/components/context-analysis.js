import { rouletteColor } from "../core/roulette-colors.js?v=3";

export const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const POS = new Map(WHEEL.map((n, i) => [n, i]));
const SECTORS = {
  Voisins: new Set([22, 18, 29, 7, 28, 12, 35, 3, 26, 0, 32, 15, 19, 4, 21, 2, 25]),
  Tiers: new Set([27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33]),
  Orphelins: new Set([1, 20, 14, 31, 9, 17, 34, 6]),
};
const SECTOR_SIZES = Object.fromEntries(Object.entries(SECTORS).map(([k, set]) => [k, set.size]));
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const PANO_GROUPS = ["Dúzia 1", "Dúzia 2", "Dúzia 3", "Coluna 1", "Coluna 2", "Coluna 3", "Baixos 1-18", "Altos 19-36", "Vermelho", "Preto", "Par", "Ímpar"];
const ARC_SIZES = [5, 7, 9, 13];

export function panoGroups(v) {
  if (v === 0) return [];
  return [
    `Dúzia ${v <= 12 ? 1 : v <= 24 ? 2 : 3}`,
    `Coluna ${v % 3 || 3}`,
    v <= 18 ? "Baixos 1-18" : "Altos 19-36",
    RED.has(v) ? "Vermelho" : "Preto",
    v % 2 === 0 ? "Par" : "Ímpar",
  ];
}

function wheelDistance(a, b) {
  const d = Math.abs(POS.get(a) - POS.get(b));
  return Math.min(d, 37 - d);
}

function bestArc(values, size) {
  const counts = new Array(37).fill(0);
  values.forEach((v) => { counts[POS.get(v)] += 1; });
  let best = { count: -1, start: 0 };
  for (let s = 0; s < 37; s++) {
    let c = 0;
    for (let j = 0; j < size; j++) c += counts[(s + j) % 37];
    if (c > best.count) best = { count: c, start: s };
  }
  return { size, share: best.count / values.length, numbers: Array.from({ length: size }, (_, j) => WHEEL[(best.start + j) % 37]) };
}

/** items: mais recente primeiro. Analisa os `lastCount` giros mais recentes. */
export function analyzeContext(items, { lastCount = 3, span = 5 } = {}) {
  const vals = items.map((item) => Number(item.value ?? item.result));
  const windows = [];
  for (let i = lastCount - 1; i >= 0 && i < vals.length; i--) {
    const prev = vals.findIndex((v, j) => j > i && v === vals[i]);
    if (prev < 0) { windows.push({ value: vals[i], missing: true }); continue; }
    windows.push({
      value: vals[i],
      gap: prev - i,
      before: vals.slice(prev + 1, prev + 1 + span).reverse(),
      after: vals.slice(Math.max(0, prev - span), prev).reverse(),
    });
  }
  const pool = windows.flatMap((w) => (w.missing ? [] : [...w.before, ...w.after]));
  if (!pool.length) return { windows, pool, empty: true };
  const n = pool.length;

  const sectors = Object.fromEntries(Object.entries(SECTORS).map(([k, s]) => [k, pool.filter((v) => s.has(v)).length / n]));
  // Os setores têm tamanhos diferentes (17, 12 e 8 números). A nota usa a concentração por número
  // do setor em relação à roda inteira (37), dividida por 3 para ficar na mesma escala das outras notas.
  const sectorLift = Object.fromEntries(Object.entries(sectors).map(([k, share]) => [k, share / (SECTOR_SIZES[k] / 37)]));
  const sectorScore = Object.fromEntries(Object.entries(sectorLift).map(([k, lift]) => [k, lift / 3]));
  const zero = pool.filter((v) => v === 0).length / n;
  const panoCounts = Object.fromEntries(PANO_GROUPS.map((g) => [g, 0]));
  pool.forEach((v) => panoGroups(v).forEach((g) => { panoCounts[g] += 1; }));
  const pano = Object.fromEntries(PANO_GROUPS.map((g) => [g, panoCounts[g] / n]));

  const occurrences = new Map();
  pool.forEach((v) => occurrences.set(v, (occurrences.get(v) || 0) + 1));

  const ranking = WHEEL.map((x) => {
    const roda = pool.filter((y) => wheelDistance(x, y) <= 2).length / n;
    const setor = Object.entries(SECTORS).find(([, s]) => s.has(x))?.[0];
    const groups = panoGroups(x);
    const panoScore = groups.length ? groups.reduce((sum, g) => sum + pano[g], 0) / groups.length : 0;
    return { value: x, roda, setor: sectorScore[setor], pano: panoScore, total: (roda + sectorScore[setor] + panoScore) / 3, seen: occurrences.get(x) || 0 };
  }).sort((a, b) => b.total - a.total || a.value - b.value);

  return { windows, pool, arcs: ARC_SIZES.map((k) => bestArc(pool, k)), sectors, sectorLift, zero, pano, ranking };
}

const pct = (x) => `${(x * 100).toFixed(1).replace(".", ",")}%`;

function chip(value, extra = "") {
  const el = document.createElement("span");
  el.className = `ctx-chip ctx-chip--${rouletteColor(value)} ${extra}`.trim();
  el.textContent = String(value);
  el.dataset.value = String(value);
  return el;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function chipRow(values) {
  const row = el("div", "ctx-group__row");
  values.forEach((v) => row.append(chip(v)));
  if (!values.length) row.append(el("em", "", "—"));
  return row;
}

function barList(entries, highlightMax = true, extras = {}) {
  const max = Math.max(...entries.map(([k, v]) => extras[k]?.rank ?? v));
  const box = el("div", "ana-bars");
  entries.forEach(([label, value]) => {
    const rankValue = extras[label]?.rank ?? value;
    const row = el("div", `ana-bar${highlightMax && rankValue === max ? " ana-bar--top" : ""}`);
    const fill = el("span", "ana-bar__fill");
    fill.style.width = `${Math.round(value * 100)}%`;
    row.append(el("span", "ana-bar__label", label), el("span", "ana-bar__track"), el("strong", "ana-bar__value", extras[label]?.text ?? pct(value)));
    row.children[1].append(fill);
    box.append(row);
  });
  return box;
}

function section(title, ...children) {
  const box = el("section", "ana-section");
  box.append(el("h3", "", title), ...children);
  return box;
}

export function renderAnalysis(container, items) {
  const result = analyzeContext(items);
  const body = el("div", "ana-body");

  const windows = el("div", "ana-windows");
  result.windows.forEach((w) => {
    const card = el("div", "ana-window");
    const head = el("div", "ana-window__head");
    head.append(chip(w.value, "ctx-chip--main"));
    head.append(el("small", "", w.missing ? "sem ocorrência anterior" : `ocorrência anterior há ${w.gap} giros`));
    card.append(head);
    if (!w.missing) {
      const g1 = el("div", "ctx-group"); g1.append(el("small", "", "5 antes"), chipRow(w.before));
      const g2 = el("div", "ctx-group"); g2.append(el("small", "", "5 depois"), chipRow(w.after));
      card.append(g1, g2);
    }
    windows.append(card);
  });
  body.append(section("Janelas de cada giro (ocorrência anterior)", windows));

  if (result.empty) {
    body.append(el("p", "ctx-row__note", "Ainda não há ocorrências anteriores suficientes para analisar."));
    container.replaceChildren(body);
    return;
  }

  const n = result.pool.length;
  const arcs = el("div", "ana-arcs");
  result.arcs.forEach((a) => {
    const line = el("div", "ana-arc");
    line.append(el("strong", "", `Arco de ${a.size}: ${pct(a.share)}`));
    const row = el("div", "ctx-group__row"); a.numbers.forEach((v) => row.append(chip(v)));
    line.append(row);
    arcs.append(line);
  });
  body.append(section(`Concentração na roda (${n} números)`, arcs));
  const sectorExtras = Object.fromEntries(Object.entries(result.sectors).map(([k, share]) => [
    k, { rank: result.sectorLift[k], text: `${pct(share)} · ${(result.sectorLift[k]).toFixed(2).replace(".", ",")}×` },
  ]));
  body.append(section("Setores da roda", barList([
    ...Object.entries(result.sectors), ["Zero", result.zero],
  ], true, sectorExtras), el("p", "ana-note", `Porcentagem dos números e, ao lado, a concentração por número do setor (1,00× = proporcional ao tamanho: Voisins ${SECTOR_SIZES.Voisins}, Tiers ${SECTOR_SIZES.Tiers} e Orphelins ${SECTOR_SIZES.Orphelins} números). O destaque e a classificação usam esse valor.`)));
  body.append(section("Layout do pano", barList(Object.entries(result.pano))));

  const table = el("table", "ana-table");
  const thead = el("thead");
  const hr = el("tr");
  ["#", "Número", "Roda", "Setor", "Pano", "Total", "Saiu"].forEach((t) => hr.append(el("th", "", t)));
  thead.append(hr);
  const tbody = el("tbody");
  result.ranking.forEach((r, i) => {
    const tr = el("tr");
    const num = el("td"); num.append(chip(r.value));
    const total = el("td", "ana-table__total", pct(r.total));
    tr.append(el("td", "", String(i + 1)), num, el("td", "", pct(r.roda)), el("td", "", pct(r.setor)), el("td", "", pct(r.pano)), total, el("td", "", r.seen ? `${r.seen}x` : "—"));
    tbody.append(tr);
  });
  table.append(thead, tbody);
  const rankingBox = section("Classificação dos 37 números", table,
    el("p", "ana-note", "Total = média de roda (vizinhos até 2 casas), setor (concentração por número, já ajustada ao tamanho do setor) e pano. O zero não pertence a dúzia, coluna, cor, alto/baixo nem par/ímpar, por isso sua nota de pano é 0."));
  body.append(rankingBox);

  container.replaceChildren(body);
}
