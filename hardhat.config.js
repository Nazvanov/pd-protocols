require("@nomicfoundation/hardhat-toolbox");

module.exports = {
  solidity: {
    version: "0.8.20",
    settings: { optimizer: { enabled: true, runs: 200 } }
  },
  networks: {
    hardhat: {
      hardfork: "prague",
      blockGasLimit: 300000000,
      allowUnlimitedContractSize: true
    }
  }
};