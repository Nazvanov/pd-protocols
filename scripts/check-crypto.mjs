import * as classic from "../lib/crypto-classic.mjs";
import * as pqc from "../lib/crypto-pqc.mjs";

const time = (f) => { const t = performance.now(); const r = f(); return [r, performance.now() - t]; };
const rows = [];

for (const C of [classic, pqc]) {
  console.log("\n=== " + C.name + " ===");

  const [keys, tKey]   = time(() => C.kemGen());
  const [skeys, tSKey] = time(() => C.signGen());
  const [enc, tEnc]    = time(() => C.encap(keys.pk));

  const dataC = Buffer.alloc(32, 0x07);
  const idC   = Buffer.alloc(32, 0x09);
  const plain = Buffer.concat([dataC, idC]);

  const [blob, tSeal] = time(() => C.seal(enc.ss, plain));
  const M1 = Buffer.concat([Buffer.from(enc.ct), blob]);
  const h1 = C.H(idC);
  const hs = C.H(plain);
  const msg = Buffer.concat([M1, h1]);

  const [sig, tSign] = time(() => C.sign(msg, skeys.sk));
  const [ok, tVer]   = time(() => C.verify(msg, sig, skeys.pk));

  const ss2  = C.decap(enc.ct, keys.sk);
  const back = C.open(ss2, blob);

  const badSig = Buffer.from(sig); badSig[0] ^= 0xff;
  const forgedOk = C.verify(msg, badSig, skeys.pk);

  const badBlob = Buffer.from(blob); badBlob[20] ^= 0xff;
  let tamperCaught = false;
  try { C.open(ss2, badBlob); } catch { tamperCaught = true; }

  console.log("ключ KEM, Б      :", keys.pk.length);
  console.log("ключ подписи, Б  :", skeys.pk.length);
  console.log("ct / эф. ключ, Б :", enc.ct.length);
  console.log("подпись, Б       :", sig.length);
  console.log("M1, Б            :", M1.length);
  console.log("накладные, Б     :", M1.length - plain.length);
  console.log("время, мс        : kemGen " + tKey.toFixed(2) +
              ", signGen " + tSKey.toFixed(2) + ", encap " + tEnc.toFixed(2) +
              ", seal " + tSeal.toFixed(2) + ", sign " + tSign.toFixed(2) +
              ", verify " + tVer.toFixed(2));
  console.log("расшифровка совпала :", back.equals(plain) ? "OK" : "ОШИБКА");
  console.log("подпись проверена   :", ok ? "OK" : "ОШИБКА");
  console.log("поддела подписи     :", forgedOk ? "ОШИБКА (принята)" : "OK (отклонена)");
  console.log("подмена шифртекста  :", tamperCaught ? "OK (обнаружена)" : "ОШИБКА");

  rows.push([C.name.split(" ")[0], keys.pk.length, skeys.pk.length, enc.ct.length, sig.length, M1.length]);
}

console.log("\n=== Сводка размеров, байт ===");
console.log("вариант\tKEM-ключ\tключ подписи\tct\tподпись\tM1");
for (const r of rows) console.log(r.join("\t"));