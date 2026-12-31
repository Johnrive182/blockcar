const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const balance = await hre.ethers.provider.getBalance(deployer.address);

  console.log("Desplegando contratos con la cuenta:", deployer.address);
  console.log("Balance de cuenta:", balance.toString());

  const NFT = await hre.ethers.getContractFactory("NFT");
  const BlockCar = await hre.ethers.getContractFactory("BlockCar");

  const blockcar = await BlockCar.deploy(1);
  await blockcar.waitForDeployment();

  const nft = await NFT.deploy();
  await nft.waitForDeployment();

  await saveFrontendFiles(blockcar, "BlockCar");
  await saveFrontendFiles(nft, "NFT");
}

async function saveFrontendFiles(contract, name) {
  const contractsDir = path.join(__dirname, "../../frontend/contractsData");

  if (!fs.existsSync(contractsDir)) {
    fs.mkdirSync(contractsDir, { recursive: true });
  }

  const address = await contract.getAddress();
  fs.writeFileSync(
    path.join(contractsDir, `${name}-address.json`),
    JSON.stringify({ address }, undefined, 2)
  );

  const contractArtifact = hre.artifacts.readArtifactSync(name);

  fs.writeFileSync(
    path.join(contractsDir, `${name}.json`),
    JSON.stringify(contractArtifact, null, 2)
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
