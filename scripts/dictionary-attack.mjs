import { keccak256, getBytes } from "ethers";
import * as classic from "../lib/crypto-classic.mjs";
import * as pqc from "../lib/crypto-pqc.mjs";
import crypto from "node:crypto";
const H = (b) => Buffer.from(getBytes(keccak256(b)));

const idC = crypto.randomBytes(32);
const secret = "8345671";
const target = H(Buffer.concat([Buffer.from(secret), idC]));
const t0 = performance.now();
let found = null, tries = 0;
for (let i = 0; i < 10000000; i++) {
  const cand = String(i).padStart(7, "0");
  tries++;
  if (H(Buffer.concat([Buffer.from(cand), idC])).equals(target)) { found = cand; break; }
}
const dt = (performance.now() - t0) / 1000;
const rate = tries / dt;
console.log("=== Словарная атака на H* ===");
console.log("восстановлено:", found, "| попыток:", tries, "| время, с:", dt.toFixed(2));
console.log("скорость, хеш/с:", Math.round(rate));
console.log("экстраполяция 10^9 (СНИЛС), мин:", (1e9 / rate / 60).toFixed(1));
console.log("экстраполяция 10^11, ч:", (1e11 / rate / 3600).toFixed(1));

for (const [name, C] of [["classic", classic], ["pqc", pqc]]) {
  const kem = C.kemGen();
  const archive = [0, 1, 2].map(k => {
    const e = C.encap(kem.pk);
    return { ct: e.ct, blob: C.seal(e.ss, Buffer.from("record-" + k)) };
  });
  const ok = archive.filter(r => C.open(C.decap(r.ct, kem.sk), r.blob).toString().startsWith("record-")).length;
  console.log(name + ": раскрыт ключ, расшифровано прошлых записей:", ok, "из 3");
}
const kab = crypto.randomBytes(32);
const arch4 = [0, 1, 2].map(k => classic.seal(kab, Buffer.from("p4-" + k)));
console.log("protocol4: раскрыт Kab, расшифровано:", arch4.filter(b => classic.open(kab, b).toString().startsWith("p4-")).length, "из 3");