const { expect } = require("chai");
const { ethers } = require("hardhat");
const nodeCrypto = require("crypto");

const toBuf = (x) => Buffer.from(ethers.getBytes(x));

async function setup() {
  const [funder] = await ethers.getSigners();
  const mk = async () => {
    const w = ethers.Wallet.createRandom().connect(ethers.provider);
    await funder.sendTransaction({ to: w.address, value: ethers.parseEther("1") });
    return w;
  };
  const A = await mk(), B = await mk(), E = await mk();
  const ex = await (await ethers.getContractFactory("Exchange")).deploy();
  await ex.waitForDeployment();
  return { A, B, E, ex };
}

describe("Протоколы обмена персональными данными", function () {
  for (const mod of ["classic", "pqc"]) {
    for (const proto of [1, 4]) {
      it(`${mod}: протокол ${proto} проходит целиком`, async function () {
        const C = await import(`../lib/crypto-${mod}.mjs`);
        const { A, B, E, ex } = await setup();
        const ctLen = mod === "classic" ? 65 : 1088;

        const dataC = Buffer.alloc(32, 0x07);
        const idC = Buffer.alloc(32, 0x09);
        const plain = Buffer.concat([dataC, idC]);
        const h1 = C.H(idC), hs = C.H(plain);

        const aSign = C.signGen();
        const aKem = C.kemGen();
        let M1, S1, kab;

        if (proto === 1) {
          const e1 = C.encap(aKem.pk);
          M1 = Buffer.concat([Buffer.from(e1.ct), C.seal(e1.ss, plain)]);
          S1 = C.sign(Buffer.concat([M1, h1]), aSign.sk);
        } else {
          kab = nodeCrypto.randomBytes(32);
          M1 = C.seal(kab, plain);
          S1 = Buffer.alloc(0);
        }

        await ex.connect(A).recordData(M1, h1, hs, S1, [B.address]);
        const id = (await ex.nextId()) - 1n;

        await ex.connect(B).requestAccess(id, h1);
        await expect(ex.connect(E).requestAccess(id, h1)).to.be.revertedWith("denied");

        if (proto === 1) {
          const [m1c, h1c, hsc, s1c] = await ex.connect(A).getRecord(id);
          const m1 = toBuf(m1c);
          expect(C.verify(Buffer.concat([m1, toBuf(h1c)]), toBuf(s1c), aSign.pk)).to.equal(true);

          const ss = C.decap(m1.subarray(0, ctLen), aKem.sk);
          const rec = C.open(ss, m1.subarray(ctLen));
          expect(rec.equals(plain)).to.equal(true);

          const bKem = C.kemGen();
          const e2 = C.encap(bKem.pk);
          const M2 = Buffer.concat([Buffer.from(e2.ct), C.seal(e2.ss, rec)]);
          const idB = Buffer.from(ethers.getBytes(B.address));
          const S2 = C.sign(Buffer.concat([M2, idB]), aSign.sk);
          await ex.connect(A).approveRequest(id, B.address, M2, S2);

          const [m2c, s2c] = await ex.connect(B).getM2(id);
          const m2 = toBuf(m2c);
          expect(C.verify(Buffer.concat([m2, idB]), toBuf(s2c), aSign.pk)).to.equal(true);

          const ss2 = C.decap(m2.subarray(0, ctLen), bKem.sk);
          const out = C.open(ss2, m2.subarray(ctLen));
          expect(out.equals(plain)).to.equal(true);
          expect(C.H(out.subarray(32)).equals(toBuf(h1c))).to.equal(true);
          expect(C.H(out).equals(toBuf(hsc))).to.equal(true);
        } else {
          const [m1c, h1c, hsc] = await ex.connect(B).getRecord(id);
          const out = C.open(kab, toBuf(m1c));
          expect(out.equals(plain)).to.equal(true);
          expect(C.H(out.subarray(32)).equals(toBuf(h1c))).to.equal(true);
          expect(C.H(out).equals(toBuf(hsc))).to.equal(true);
        }
      });
    }
  }
});