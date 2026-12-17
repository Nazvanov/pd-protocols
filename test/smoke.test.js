const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Проверка окружения", function () {
  it("компилирует, разворачивает и вызывает контракт", async function () {
    const Factory = await ethers.getContractFactory("Smoke");
    const c = await Factory.deploy();
    await c.waitForDeployment();

    await c.set(42);
    expect(await c.value()).to.equal(42n);

    const [signer] = await ethers.getSigners();
    console.log("Тестовый аккаунт:", signer.address);
    console.log("Адрес контракта:", await c.getAddress());
  });
});