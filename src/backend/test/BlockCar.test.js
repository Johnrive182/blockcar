const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("BlockCar Marketplace", function () {
  let deployer;
  let seller;
  let buyer1;
  let buyer2;
  let nft;
  let blockcar;
  const feePercent = 1;
  const sampleURI = "https://ipfs.io/ipfs/sample-metadata";

  beforeEach(async function () {
    [deployer, seller, buyer1, buyer2] = await ethers.getSigners();

    const NFT = await ethers.getContractFactory("NFT");
    nft = await NFT.deploy();
    await nft.waitForDeployment();

    const BlockCar = await ethers.getContractFactory("BlockCar");
    blockcar = await BlockCar.deploy(feePercent);
    await blockcar.waitForDeployment();
  });

  describe("Deployment", function () {
    it("should set feeAccount and feePercent correctly", async function () {
      expect(await blockcar.feeAccount()).to.equal(deployer.address);
      expect(await blockcar.feePercent()).to.equal(feePercent);
    });
  });

  describe("Minting NFTs", function () {
    it("should mint each NFT and store tokenURI", async function () {
      await nft.connect(seller).mint(sampleURI);
      expect(await nft.tokenCount()).to.equal(1);
      expect(await nft.balanceOf(seller.address)).to.equal(1);
      expect(await nft.tokenURI(1)).to.equal(sampleURI);
    });
  });

  describe("Listing items", function () {
    beforeEach(async function () {
      await nft.connect(seller).mint(sampleURI);
      await nft.connect(seller).setApprovalForAll(await blockcar.getAddress(), true);
    });

    it("should reject listing with price zero", async function () {
      await expect(
        blockcar.connect(seller).makeItem(await nft.getAddress(), 1, 0)
      ).to.be.revertedWith("Price must be greater than zero");
    });

    it("should transfer NFT to marketplace and emit Offered event", async function () {
      const price = ethers.parseEther("1");
      await expect(
        blockcar.connect(seller).makeItem(await nft.getAddress(), 1, price)
      )
        .to.emit(blockcar, "Offered")
        .withArgs(1, await nft.getAddress(), 1, price, seller.address);

      expect(await nft.ownerOf(1)).to.equal(await blockcar.getAddress());
      const item = await blockcar.items(1);
      expect(item.price).to.equal(price);
      expect(item.seller).to.equal(seller.address);
      expect(item.sold).to.equal(false);
    });
  });

  describe("Purchasing and reselling items", function () {
    const price = ethers.parseEther("2");

    beforeEach(async function () {
      await nft.connect(seller).mint(sampleURI);
      await nft.connect(seller).setApprovalForAll(await blockcar.getAddress(), true);
      await blockcar.connect(seller).makeItem(await nft.getAddress(), 1, price);
    });

    it("should pay seller and feeAccount, record transaction, and refund excess ETH", async function () {
      const totalPrice = await blockcar.getTotalPrice(1);
      const feeAmount = totalPrice - price;
      const excess = ethers.parseEther("0.5");

      const sellerBefore = await ethers.provider.getBalance(seller.address);
      const feeBefore = await ethers.provider.getBalance(deployer.address);
      const buyerBefore = await ethers.provider.getBalance(buyer1.address);

      const tx = await blockcar
        .connect(buyer1)
        .purchaseItem(1, { value: totalPrice + excess });
      const receipt = await tx.wait();
      const gasCost = receipt.gasUsed * receipt.gasPrice;

      const sellerAfter = await ethers.provider.getBalance(seller.address);
      const feeAfter = await ethers.provider.getBalance(deployer.address);
      const buyerAfter = await ethers.provider.getBalance(buyer1.address);

      expect(sellerAfter - sellerBefore).to.equal(price);
      expect(feeAfter - feeBefore).to.equal(feeAmount);
      expect(buyerBefore - buyerAfter).to.equal(totalPrice + gasCost);

      const item = await blockcar.items(1);
      expect(item.sold).to.equal(true);
      expect(item.owner).to.equal(buyer1.address);

      const txs = await blockcar.getTransactions(1);
      expect(txs.length).to.equal(1);
      expect(txs[0].seller).to.equal(seller.address);
      expect(txs[0].buyer).to.equal(buyer1.address);
      expect(txs[0].price).to.equal(price);
    });

    it("should reject insufficient payment or double purchase", async function () {
      const totalPrice = await blockcar.getTotalPrice(1);
      await expect(
        blockcar.connect(buyer1).purchaseItem(1, { value: price })
      ).to.be.revertedWith("Not enough ether to cover item price and market fee");

      await blockcar.connect(buyer1).purchaseItem(1, { value: totalPrice });
      await expect(
        blockcar.connect(buyer2).purchaseItem(1, { value: totalPrice })
      ).to.be.revertedWith("Item already sold");
    });

    it("should allow current owner to resell and pay reseller on second sale", async function () {
      const initialTotal = await blockcar.getTotalPrice(1);
      await blockcar.connect(buyer1).purchaseItem(1, { value: initialTotal });

      const resalePrice = ethers.parseEther("3");

      await expect(
        blockcar.connect(seller).resellItem(1, resalePrice)
      ).to.be.revertedWith("Only the current owner can resell the item");

      await expect(
        blockcar.connect(buyer1).resellItem(1, 0)
      ).to.be.revertedWith("Price must be greater than zero");

      await expect(blockcar.connect(buyer1).resellItem(1, resalePrice))
        .to.emit(blockcar, "Resold")
        .withArgs(1, await nft.getAddress(), 1, resalePrice, buyer1.address, ethers.ZeroAddress);

      const resaleTotal = await blockcar.getTotalPrice(1);
      const resaleFee = resaleTotal - resalePrice;

      const originalSellerBefore = await ethers.provider.getBalance(seller.address);
      const buyer1Before = await ethers.provider.getBalance(buyer1.address);
      const feeBefore = await ethers.provider.getBalance(deployer.address);

      await blockcar.connect(buyer2).purchaseItem(1, { value: resaleTotal });

      const originalSellerAfter = await ethers.provider.getBalance(seller.address);
      const buyer1After = await ethers.provider.getBalance(buyer1.address);
      const feeAfter = await ethers.provider.getBalance(deployer.address);

      // Original seller must NOT receive resale funds
      expect(originalSellerAfter).to.equal(originalSellerBefore);
      // Reseller (buyer1) receives resalePrice
      expect(buyer1After - buyer1Before).to.equal(resalePrice);
      // Marketplace feeAccount receives fee
      expect(feeAfter - feeBefore).to.equal(resaleFee);

      const txs = await blockcar.getTransactions(1);
      expect(txs.length).to.equal(2);
      expect(txs[1].seller).to.equal(buyer1.address);
      expect(txs[1].buyer).to.equal(buyer2.address);
      expect(txs[1].price).to.equal(resalePrice);
    });
  });
});
