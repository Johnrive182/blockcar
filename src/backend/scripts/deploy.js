const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const rawFeePercent = process.env.FEE_PERCENT ?? "1";
  if (!/^\d+$/.test(rawFeePercent)) {
    throw new Error(
      `FEE_PERCENT inválido: "${rawFeePercent}". Debe ser un entero entre 0 y 100.`
    );
  }
  const feePercent = Number(rawFeePercent);
  if (feePercent < 0 || feePercent > 100) {
    throw new Error(
      `FEE_PERCENT fuera de rango: ${feePercent}. Debe estar entre 0 y 100.`
    );
  }

  const network = await hre.ethers.provider.getNetwork();
  const [deployer] = await hre.ethers.getSigners();
  const balance = await hre.ethers.provider.getBalance(deployer.address);

  console.log(`Red: ${hre.network.name} (chainId: ${network.chainId.toString()})`);
  console.log("Desplegando contratos con la cuenta:", deployer.address);
  console.log("Balance de cuenta:", balance.toString());

  if (balance === 0n) {
    throw new Error(
      `La cuenta deployer (${deployer.address}) no tiene fondos (balance === 0). Abortando despliegue.`
    );
  }

  const NFT = await hre.ethers.getContractFactory("NFT");
  const BlockCar = await hre.ethers.getContractFactory("BlockCar");

  const blockcar = await BlockCar.deploy(feePercent);
  await blockcar.waitForDeployment();
  console.log("BlockCar desplegado en:", await blockcar.getAddress());

  const nft = await NFT.deploy();
  await nft.waitForDeployment();
  console.log("NFT desplegado en:", await nft.getAddress());

  await saveFrontendFiles(blockcar, "BlockCar", network);
  await saveFrontendFiles(nft, "NFT", network);
}

async function saveFrontendFiles(contract, name, network) {
  const contractsDir = path.join(__dirname, "../../frontend/contractsData");

  if (!fs.existsSync(contractsDir)) {
    fs.mkdirSync(contractsDir, { recursive: true });
  }

  const address = await contract.getAddress();
  fs.writeFileSync(
    path.join(contractsDir, `${name}-address.json`),
    JSON.stringify(
      {
        address,
        chainId: network.chainId.toString(),
        network: hre.network.name,
      },
      undefined,
      2
    )
  );

  const contractArtifact = hre.artifacts.readArtifactSync(name);

  fs.writeFileSync(
    path.join(contractsDir, `${name}.json`),
    JSON.stringify(contractArtifact, null, 2)
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
