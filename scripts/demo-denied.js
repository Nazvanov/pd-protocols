const { ethers } = require("hardhat");

(async () => {
  const [funder] = await ethers.getSigners();
  const mk = async () => {
    const w = ethers.Wallet.createRandom().connect(ethers.provider);
    await funder.sendTransaction({ to: w.address, value: ethers.parseEther("1") });
    return w;
  };
  const A = await mk(), B = await mk(), E = await mk();
  const ex = await (await ethers.getContractFactory("Exchange")).deploy();
  await ex.waitForDeployment();

  const idC = ethers.randomBytes(32);
  const h1 = ethers.keccak256(idC);
  await ex.connect(A).recordData(ethers.randomBytes(64), h1, h1, "0x", [B.address]);

    try {
    await ex.connect(E).requestAccess(0n, h1);
    console.log("ОШИБКА: отказ не сработал");
  } catch (err) {
    const text = err.message || String(err);
    const m = text.match(/reason string '([^']+)'/) || text.match(/reverted:?\s*(.+)$/i);
    console.log("Посторонний аккаунт E получил отказ:", m ? m[1].trim() : text);
  }
})();