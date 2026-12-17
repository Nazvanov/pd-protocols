const fs = require("fs");
const path = require("path");
const nodeCrypto = require("crypto");
const { ethers } = require("hardhat");

const RUNS = 30;
const SIZES = [32, 1024, 10240, 30720];
const toBuf = (x) => Buffer.from(ethers.getBytes(x));
const time = (f) => { const t = performance.now(); const r = f(); return [r, performance.now() - t]; };

const gasRows = [["variant", "protocol", "payload", "run", "function", "gasUsed", "calldataBytes", "signedTxBytes"]];
const timeRows = [["variant", "protocol", "payload", "run", "operation", "ms"]];

async function send(wallet, contract, fn, args, variant, proto, size, run) {
  const populated = await contract.connect(wallet)[fn].populateTransaction(...args);
  const signed = await wallet.signTransaction(populated);
  const tx = await wallet.sendTransaction(populated);
  const rc = await tx.wait();
  gasRows.push([variant, proto, size, run, fn, rc.gasUsed.toString(),
    ethers.getBytes(tx.data).length, ethers.getBytes(signed).length]);
  return rc;
}

(async () => {
  fs.mkdirSync(path.join(__dirname, "..", "results"), { recursive: true });
  const [funder] = await ethers.getSigners();
  const mk = async () => {
    const w = ethers.Wallet.createRandom().connect(ethers.provider);
    await funder.sendTransaction({ to: w.address, value: ethers.parseEther("10") });
    return w;
  };
  const A = await mk(), B = await mk(), E = await mk();

  for (const mod of ["classic", "pqc"]) {
    const C = await import(`../lib/crypto-${mod}.mjs`);
    const ctLen = mod === "classic" ? 65 : 1088;
    const ex = await (await ethers.getContractFactory("Exchange")).deploy();
    await ex.waitForDeployment();
    const dep = await ex.deploymentTransaction().wait();
    gasRows.push([mod, 0, 0, 0, "deploy", dep.gasUsed.toString(), 0, 0]);

    for (const proto of [1, 4]) {
      for (const size of SIZES) {
        for (let run = 1; run <= RUNS; run++) {
          const dataC = nodeCrypto.randomBytes(size);
          const idC = nodeCrypto.randomBytes(32);
          const plain = Buffer.concat([dataC, idC]);
          const h1 = C.H(idC), hs = C.H(plain);

          const [aSign, tSignGen] = time(() => C.signGen());
          const [aKem, tKemGen] = time(() => C.kemGen());
          let M1, S1, kab, tEnc = 0, tSeal = 0, tSign = 0;

          if (proto === 1) {
            const [e1, t1] = time(() => C.encap(aKem.pk));
            const [body, t2] = time(() => C.seal(e1.ss, plain));
            M1 = Buffer.concat([Buffer.from(e1.ct), body]);
            const [s, t3] = time(() => C.sign(Buffer.concat([M1, h1]), aSign.sk));
            S1 = s; tEnc = t1; tSeal = t2; tSign = t3;
          } else {
            kab = nodeCrypto.randomBytes(32);
            const [body, t2] = time(() => C.seal(kab, plain));
            M1 = body; S1 = Buffer.alloc(0); tSeal = t2;
          }

          await send(A, ex, "recordData", [M1, h1, hs, S1, [B.address]], mod, proto, size, run);
          const id = (await ex.nextId()) - 1n;
          await send(B, ex, "requestAccess", [id, h1], mod, proto, size, run);

          let out;
          if (proto === 1) {
            const [m1c, h1c, hsc, s1c] = await ex.connect(A).getRecord(id);
            const m1 = toBuf(m1c);
            const [ok1, tVer1] = time(() => C.verify(Buffer.concat([m1, toBuf(h1c)]), toBuf(s1c), aSign.pk));
            if (!ok1) throw new Error("S1 fail");
            const [ss, tDecap] = time(() => C.decap(m1.subarray(0, ctLen), aKem.sk));
            const [rec, tOpen] = time(() => C.open(ss, m1.subarray(ctLen)));

            const [bKem, tBKem] = time(() => C.kemGen());
            const [e2, tEnc2] = time(() => C.encap(bKem.pk));
            const [body2, tSeal2] = time(() => C.seal(e2.ss, rec));
            const M2 = Buffer.concat([Buffer.from(e2.ct), body2]);
            const idB = Buffer.from(ethers.getBytes(B.address));
            const [S2, tSign2] = time(() => C.sign(Buffer.concat([M2, idB]), aSign.sk));
            await send(A, ex, "approveRequest", [id, B.address, M2, S2], mod, proto, size, run);

            const [m2c, s2c] = await ex.connect(B).getM2(id);
            const m2 = toBuf(m2c);
            const [ok2, tVer2] = time(() => C.verify(Buffer.concat([m2, idB]), toBuf(s2c), aSign.pk));
            if (!ok2) throw new Error("S2 fail");
            const [ss2, tDecap2] = time(() => C.decap(m2.subarray(0, ctLen), bKem.sk));
            const [o, tOpen2] = time(() => C.open(ss2, m2.subarray(ctLen)));
            out = o;

            timeRows.push([mod, proto, size, run, "verifyS1", tVer1], [mod, proto, size, run, "decapA", tDecap],
              [mod, proto, size, run, "openA", tOpen], [mod, proto, size, run, "kemGenB", tBKem],
              [mod, proto, size, run, "encap2", tEnc2], [mod, proto, size, run, "seal2", tSeal2],
              [mod, proto, size, run, "signS2", tSign2], [mod, proto, size, run, "verifyS2", tVer2],
              [mod, proto, size, run, "decapB", tDecap2], [mod, proto, size, run, "openB", tOpen2]);

            if (mod === "classic") {
              const digest = ethers.keccak256(Buffer.concat([M2, idB]));
              await send(E, ex, "verifyEcdsa", [digest, S2], mod, proto, size, run);
            }
          } else {
            const [m1c, h1c, hsc] = await ex.connect(B).getRecord(id);
            const [o, tOpen] = time(() => C.open(kab, toBuf(m1c)));
            out = o;
            timeRows.push([mod, proto, size, run, "openB", tOpen]);
          }

          if (!out.equals(plain)) throw new Error("decrypt mismatch");
          if (!C.H(out.subarray(size)).equals(h1)) throw new Error("h1 mismatch");
          if (!C.H(out).equals(hs)) throw new Error("hs mismatch");

          timeRows.push([mod, proto, size, run, "signGen", tSignGen], [mod, proto, size, run, "kemGen", tKemGen],
            [mod, proto, size, run, "encap", tEnc], [mod, proto, size, run, "seal", tSeal],
            [mod, proto, size, run, "sign", tSign]);
        }
        fs.writeFileSync(path.join(__dirname, "..", "results", "gas.csv"), gasRows.map(r => r.join(";")).join("\n"), "utf8");
        fs.writeFileSync(path.join(__dirname, "..", "results", "timing.csv"), timeRows.map(r => r.join(";")).join("\n"), "utf8");
        console.log(`${mod} протокол ${proto} размер ${size}: ${RUNS} прогонов готово`);
      }
    }
  }

  fs.writeFileSync(path.join(__dirname, "..", "results", "gas.csv"), gasRows.map(r => r.join(";")).join("\n"), "utf8");
  fs.writeFileSync(path.join(__dirname, "..", "results", "timing.csv"), timeRows.map(r => r.join(";")).join("\n"), "utf8");

  const key = (r) => `${r[0]}|${r[1]}|${r[2]}|${r[4]}`;
  const groups = new Map();
  for (const r of gasRows.slice(1)) {
    if (r[4] === "deploy") continue;
    if (!groups.has(key(r))) groups.set(key(r), []);
    groups.get(key(r)).push(Number(r[5]));
  }
  const med = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  console.log("\n=== Медианный газ по функциям ===");
  console.log("variant;protocol;payload;function;medianGas");
  const rec = new Map();
  for (const [k, arr] of groups) {
    console.log(`${k};${med(arr)}`);
    const [v, p, s, f] = k.split("|");
    if (f === "recordData") rec.set(`${p}|${s}|${v}`, med(arr));
  }
  console.log("\n=== Отношение PQC к классике, recordData ===");
  for (const p of [1, 4]) for (const s of SIZES) {
    const c = rec.get(`${p}|${s}|classic`), q = rec.get(`${p}|${s}|pqc`);
    if (c && q) console.log(`протокол ${p}, ${s} Б: ${(q / c).toFixed(2)}x`);
  }
  console.log("\nCSV сохранены в results\\gas.csv и results\\timing.csv");
})();