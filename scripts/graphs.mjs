import fs from "node:fs";
import path from "node:path";
const rows = fs.readFileSync(path.join(process.cwd(), "results", "gas.csv"), "utf8")
  .trim().split(/\r?\n/).slice(1).map(l => l.split(";"));
const SIZES = [32, 1024, 10240, 30720];
const med = a => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const gas = {};
for (const r of rows) { if (r[4] !== "recordData") continue; const k = `${r[0]}|${r[1]}|${r[2]}`; (gas[k] ??= []).push(Number(r[5])); }
const val = (k, s) => med(gas[`${k}|${s}`]);
const W = 760, H = 420, L = 90, R = 20, T = 30, B = 60;
const x = i => L + i * (W - L - R) / (SIZES.length - 1);
function chart(title, series, yMax, yLabel) {
  const y = v => T + (1 - v / yMax) * (H - T - B);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="sans-serif"><rect width="${W}" height="${H}" fill="white"/>`;
  for (let t = 0; t <= 5; t++) { const v = yMax * t / 5, yy = y(v);
    s += `<line x1="${L}" y1="${yy}" x2="${W - R}" y2="${yy}" stroke="#ddd"/>`;
    s += `<text x="${L - 8}" y="${yy + 4}" text-anchor="end" font-size="11">${Math.round(v).toLocaleString("ru-RU")}</text>`; }
  SIZES.forEach((sz, i) => { s += `<text x="${x(i)}" y="${H - B + 18}" text-anchor="middle" font-size="11">${sz.toLocaleString("ru-RU")}</text>`; });
  s += `<text x="${(L + W - R) / 2}" y="${H - 12}" text-anchor="middle" font-size="12">объём данных, байт</text>`;
  s += `<text x="14" y="${(T + H - B) / 2}" font-size="12" transform="rotate(-90 14 ${(T + H - B) / 2})" text-anchor="middle">${yLabel}</text>`;
  series.forEach(([name, vals, color], si) => {
    s += `<polyline points="${vals.map((v, i) => `${x(i)},${y(v)}`).join(" ")}" fill="none" stroke="${color}" stroke-width="2"/>`;
    vals.forEach((v, i) => { s += `<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="${color}"/>`; });
    s += `<rect x="${L + 10}" y="${T + 8 + si * 18}" width="12" height="12" fill="${color}"/>`;
    s += `<text x="${L + 28}" y="${T + 18 + si * 18}" font-size="12">${name}</text>`; });
  s += `<text x="${L}" y="${T - 10}" font-size="13" font-weight="bold">${title}</text></svg>`;
  return s;
}
const gasSeries = [
  ["Протокол 1, классика", "classic|1", "#1f77b4"],
  ["Протокол 1, PQC", "pqc|1", "#d62728"],
  ["Протокол 4, классика", "classic|4", "#2ca02c"],
  ["Протокол 4, PQC", "pqc|4", "#ff7f0e"],
].map(([n, k, c]) => [n, SIZES.map(s => val(k, s)), c]);
const yMaxGas = Math.max(...gasSeries.flatMap(([, v]) => v)) * 1.1;
const ratioSeries = [
  ["Протокол 1", SIZES.map(s => val("pqc|1", s) / val("classic|1", s)), "#d62728"],
  ["Протокол 4", SIZES.map(s => val("pqc|4", s) / val("classic|4", s)), "#ff7f0e"],
];
const html = `<!doctype html><meta charset="utf-8"><title>Графики 2.5</title><body style="margin:20px">` +
  chart("Расход газа recordData от объёма данных", gasSeries, yMaxGas, "газ") +
  chart("Отношение стоимости PQC к классике", ratioSeries, 10, "отношение") + `</body>`;
fs.writeFileSync(path.join(process.cwd(), "results", "graphs.html"), html, "utf8");
console.log("results/graphs.html записан. Открой в браузере и сними два графика.");