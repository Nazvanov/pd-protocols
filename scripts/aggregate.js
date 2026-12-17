const fs = require("fs");
const path = require("path");

const read = (name) => fs.readFileSync(path.join(__dirname, "..", "results", name), "utf8")
  .trim().split(/\r?\n/).slice(1).map(l => l.split(";"));

const med = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

const gas = read("gas.csv");
const time = read("timing.csv");

const g = new Map();
for (const r of gas) {
  if (r[4] === "deploy") continue;
  const k = [r[0], r[1], r[2], r[4]].join(";");
  if (!g.has(k)) g.set(k, []);
  g.get(k).push(Number(r[5]));
}
console.log("=== Медианный газ, таблица для 2.5 ===");
console.log("variant;protocol;payload;function;medianGas;progonov");
for (const [k, v] of g) console.log(`${k};${med(v)};${v.length}`);

const rec = new Map();
for (const [k, v] of g) {
  const [vr, proto, pay, fn] = k.split(";");
  if (fn !== "recordData") continue;
  rec.set(`${proto};${pay};${vr}`, med(v));
}
console.log("\n=== Надбавка PQC над классикой, recordData ===");
console.log("protocol;payload;classic;pqc;delta;ratio");
for (const p of [1, 4]) for (const s of [32, 1024, 10240, 30720]) {
  const c = rec.get(`${p};${s};classic`), q = rec.get(`${p};${s};pqc`);
  if (c && q) console.log(`${p};${s};${c};${q};${q - c};${(q / c).toFixed(2)}`);
}

const t = new Map();
for (const r of time) {
  if (Number(r[3]) === 1) continue;
  const ms = Number(r[5]);
  if (!ms) continue;
  const k = [r[0], r[2], r[4]].join(";");
  if (!t.has(k)) t.set(k, []);
  t.get(k).push(ms);
}
console.log("\n=== Медианное время, мс, прогон 1 отброшен ===");
console.log("variant;payload;operation;medianMs");
for (const [k, v] of [...t].sort((a, b) => a[0].localeCompare(b[0]))) console.log(`${k};${med(v).toFixed(3)}`);