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

    it("should reject feePercent greater than 100", async function () {
      const BlockCar = await ethers.getContractFactory("BlockCar");
      await expect(BlockCar.deploy(101)).to.be.revertedWith(
        "Fee percent cannot exceed 100"
      );
    });

    it("should allow feePercent of 0 without charging marketplace fee", async function () {
      const BlockCar = await ethers.getContractFactory("BlockCar");
      const zeroFeeMarket = await BlockCar.deploy(0);
      await zeroFeeMarket.waitForDeployment();

      const price = ethers.parseEther("1");
      await nft.connect(seller).mint(sampleURI);
      await nft
        .connect(seller)
        .setApprovalForAll(await zeroFeeMarket.getAddress(), true);
      await zeroFeeMarket
        .connect(seller)
        .makeItem(await nft.getAddress(), 1, price);

      const totalPrice = await zeroFeeMarket.getTotalPrice(1);
      expect(totalPrice).to.equal(price);

      const sellerBefore = await ethers.provider.getBalance(seller.address);
      const feeBefore = await ethers.provider.getBalance(deployer.address);

      await zeroFeeMarket.connect(buyer1).purchaseItem(1, { value: totalPrice });

      const sellerAfter = await ethers.provider.getBalance(seller.address);
      const feeAfter = await ethers.provider.getBalance(deployer.address);

      expect(sellerAfter - sellerBefore).to.equal(price);
      expect(feeAfter - feeBefore).to.equal(0n);
      expect(await nft.ownerOf(1)).to.equal(buyer1.address);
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

    it("should reject invalid itemId (0 and 999) on purchaseItem, resellItem, cancelListing, getTotalPrice and getTransactions", async function () {
      const resalePrice = ethers.parseEther("3");

      for (const invalidId of [0, 999]) {
        await expect(
          blockcar.connect(buyer1).purchaseItem(invalidId, { value: price })
        ).to.be.revertedWith("Item does not exist");

        await expect(
          blockcar.connect(buyer1).resellItem(invalidId, resalePrice)
        ).to.be.revertedWith("Item does not exist");

        await expect(
          blockcar.connect(seller).cancelListing(invalidId)
        ).to.be.revertedWith("Item does not exist");

        await expect(blockcar.getTotalPrice(invalidId)).to.be.revertedWith(
          "Item does not exist"
        );

        await expect(blockcar.getTransactions(invalidId)).to.be.revertedWith(
          "Item does not exist"
        );
      }
    });

    it("should reject seller buying their own item before first sale", async function () {
      const totalPrice = await blockcar.getTotalPrice(1);
      await expect(
        blockcar.connect(seller).purchaseItem(1, { value: totalPrice })
      ).to.be.revertedWith("Seller cannot buy own item");
    });

    it("should reject reselling an unsold item", async function () {
      await expect(
        blockcar.connect(seller).resellItem(1, ethers.parseEther("3"))
      ).to.be.revertedWith("Item is already listed for sale");
    });

    it("should pay seller and feeAccount, transfer NFT, emit Bought, record transaction, and refund excess ETH", async function () {
      const totalPrice = await blockcar.getTotalPrice(1);
      const feeAmount = totalPrice - price;
      const excess = ethers.parseEther("0.5");

      expect(await nft.ownerOf(1)).to.equal(await blockcar.getAddress());

      const sellerBefore = await ethers.provider.getBalance(seller.address);
      const feeBefore = await ethers.provider.getBalance(deployer.address);
      const buyerBefore = await ethers.provider.getBalance(buyer1.address);

      const tx = await blockcar
        .connect(buyer1)
        .purchaseItem(1, { value: totalPrice + excess });
      await expect(tx)
        .to.emit(blockcar, "Bought")
        .withArgs(1, await nft.getAddress(), 1, price, seller.address, buyer1.address);

      const receipt = await tx.wait();
      const gasCost = receipt.gasUsed * receipt.gasPrice;

      const sellerAfter = await ethers.provider.getBalance(seller.address);
      const feeAfter = await ethers.provider.getBalance(deployer.address);
      const buyerAfter = await ethers.provider.getBalance(buyer1.address);

      expect(sellerAfter - sellerBefore).to.equal(price);
      expect(feeAfter - feeBefore).to.equal(feeAmount);
      expect(buyerBefore - buyerAfter).to.equal(totalPrice + gasCost);
      expect(await nft.ownerOf(1)).to.equal(buyer1.address);

      const item = await blockcar.items(1);
      expect(item.sold).to.equal(true);
      expect(item.owner).to.equal(buyer1.address);

      const txs = await blockcar.getTransactions(1);
      expect(txs.length).to.equal(1);
      expect(txs[0].seller).to.equal(seller.address);
      expect(txs[0].buyer).to.equal(buyer1.address);
      expect(txs[0].price).to.equal(price);
    });

    it("should support exact payment without refund", async function () {
      const totalPrice = await blockcar.getTotalPrice(1);
      const feeAmount = totalPrice - price;

      const sellerBefore = await ethers.provider.getBalance(seller.address);
      const feeBefore = await ethers.provider.getBalance(deployer.address);
      const buyerBefore = await ethers.provider.getBalance(buyer1.address);

      const tx = await blockcar.connect(buyer1).purchaseItem(1, { value: totalPrice });
      const receipt = await tx.wait();
      const gasCost = receipt.gasUsed * receipt.gasPrice;

      const sellerAfter = await ethers.provider.getBalance(seller.address);
      const feeAfter = await ethers.provider.getBalance(deployer.address);
      const buyerAfter = await ethers.provider.getBalance(buyer1.address);

      expect(sellerAfter - sellerBefore).to.equal(price);
      expect(feeAfter - feeBefore).to.equal(feeAmount);
      expect(buyerBefore - buyerAfter).to.equal(totalPrice + gasCost);
      expect(await nft.ownerOf(1)).to.equal(buyer1.address);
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

    it("should allow current owner to resell, custody ERC-721, and pay reseller on second sale", async function () {
      const initialTotal = await blockcar.getTotalPrice(1);
      expect(await nft.ownerOf(1)).to.equal(await blockcar.getAddress());

      await blockcar.connect(buyer1).purchaseItem(1, { value: initialTotal });
      expect(await nft.ownerOf(1)).to.equal(buyer1.address);

      const resalePrice = ethers.parseEther("3");

      await expect(
        blockcar.connect(seller).resellItem(1, resalePrice)
      ).to.be.revertedWith("Only the current owner can resell the item");

      await expect(
        blockcar.connect(buyer1).resellItem(1, 0)
      ).to.be.revertedWith("Price must be greater than zero");

      await nft.connect(buyer1).approve(await blockcar.getAddress(), 1);
      await expect(blockcar.connect(buyer1).resellItem(1, resalePrice))
        .to.emit(blockcar, "Resold")
        .withArgs(
          1,
          await nft.getAddress(),
          1,
          resalePrice,
          buyer1.address,
          ethers.ZeroAddress
        );
      expect(await nft.ownerOf(1)).to.equal(await blockcar.getAddress());

      const resaleTotal = await blockcar.getTotalPrice(1);
      const resaleFee = resaleTotal - resalePrice;

      const originalSellerBefore = await ethers.provider.getBalance(seller.address);
      const buyer1Before = await ethers.provider.getBalance(buyer1.address);
      const feeBefore = await ethers.provider.getBalance(deployer.address);

      await expect(blockcar.connect(buyer2).purchaseItem(1, { value: resaleTotal }))
        .to.emit(blockcar, "Bought")
        .withArgs(
          1,
          await nft.getAddress(),
          1,
          resalePrice,
          buyer1.address,
          buyer2.address
        );
      expect(await nft.ownerOf(1)).to.equal(buyer2.address);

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

    it("should support multiple full resale cycles with accurate history and balances", async function () {
      const marketAddress = await blockcar.getAddress();
      const nftAddress = await nft.getAddress();

      // Sale 1: seller -> buyer1
      const total1 = await blockcar.getTotalPrice(1);
      await blockcar.connect(buyer1).purchaseItem(1, { value: total1 });
      expect(await nft.ownerOf(1)).to.equal(buyer1.address);

      // Resale cycle 1: buyer1 -> buyer2
      const price2 = ethers.parseEther("3");
      await nft.connect(buyer1).approve(marketAddress, 1);
      await blockcar.connect(buyer1).resellItem(1, price2);
      expect(await nft.ownerOf(1)).to.equal(marketAddress);

      const total2 = await blockcar.getTotalPrice(1);
      const fee2 = total2 - price2;
      const buyer1BeforeSale2 = await ethers.provider.getBalance(buyer1.address);
      const feeBeforeSale2 = await ethers.provider.getBalance(deployer.address);

      await blockcar.connect(buyer2).purchaseItem(1, { value: total2 });
      expect(await nft.ownerOf(1)).to.equal(buyer2.address);
      expect((await ethers.provider.getBalance(buyer1.address)) - buyer1BeforeSale2).to.equal(price2);
      expect((await ethers.provider.getBalance(deployer.address)) - feeBeforeSale2).to.equal(fee2);

      // Resale cycle 2: buyer2 -> seller
      const price3 = ethers.parseEther("4");
      await nft.connect(buyer2).approve(marketAddress, 1);
      await expect(blockcar.connect(buyer2).resellItem(1, price3))
        .to.emit(blockcar, "Resold")
        .withArgs(1, nftAddress, 1, price3, buyer2.address, ethers.ZeroAddress);
      expect(await nft.ownerOf(1)).to.equal(marketAddress);

      const total3 = await blockcar.getTotalPrice(1);
      const fee3 = total3 - price3;
      const buyer2BeforeSale3 = await ethers.provider.getBalance(buyer2.address);
      const buyer1BeforeSale3 = await ethers.provider.getBalance(buyer1.address);
      const feeBeforeSale3 = await ethers.provider.getBalance(deployer.address);

      await expect(blockcar.connect(seller).purchaseItem(1, { value: total3 }))
        .to.emit(blockcar, "Bought")
        .withArgs(1, nftAddress, 1, price3, buyer2.address, seller.address);
      expect(await nft.ownerOf(1)).to.equal(seller.address);

      expect((await ethers.provider.getBalance(buyer2.address)) - buyer2BeforeSale3).to.equal(price3);
      expect(await ethers.provider.getBalance(buyer1.address)).to.equal(buyer1BeforeSale3);
      expect((await ethers.provider.getBalance(deployer.address)) - feeBeforeSale3).to.equal(fee3);

      const txs = await blockcar.getTransactions(1);
      expect(txs.length).to.equal(3);
      expect(txs[0].seller).to.equal(seller.address);
      expect(txs[0].buyer).to.equal(buyer1.address);
      expect(txs[0].price).to.equal(price);
      expect(txs[1].seller).to.equal(buyer1.address);
      expect(txs[1].buyer).to.equal(buyer2.address);
      expect(txs[1].price).to.equal(price2);
      expect(txs[2].seller).to.equal(buyer2.address);
      expect(txs[2].buyer).to.equal(seller.address);
      expect(txs[2].price).to.equal(price3);
    });
  });

  describe("Cancelling listings", function () {
    const price = ethers.parseEther("2");

    beforeEach(async function () {
      await nft.connect(seller).mint(sampleURI);
      await nft.connect(seller).setApprovalForAll(await blockcar.getAddress(), true);
      await blockcar.connect(seller).makeItem(await nft.getAddress(), 1, price);
    });

    it("should allow seller to cancel listing, return NFT, mark sold, and emit Cancelled", async function () {
      const nftAddress = await nft.getAddress();
      expect(await nft.ownerOf(1)).to.equal(await blockcar.getAddress());

      await expect(blockcar.connect(seller).cancelListing(1))
        .to.emit(blockcar, "Cancelled")
        .withArgs(1, nftAddress, 1, seller.address);

      expect(await nft.ownerOf(1)).to.equal(seller.address);
      const item = await blockcar.items(1);
      expect(item.sold).to.equal(true);
      expect(item.cancelled).to.equal(true);
      expect(item.owner).to.equal(seller.address);
    });

    it("should reject cancellation by non-seller", async function () {
      await expect(
        blockcar.connect(buyer1).cancelListing(1)
      ).to.be.revertedWith("Only the seller can cancel the listing");
    });

    it("should reject cancellation if item is already sold", async function () {
      const totalPrice = await blockcar.getTotalPrice(1);
      await blockcar.connect(buyer1).purchaseItem(1, { value: totalPrice });

      await expect(
        blockcar.connect(seller).cancelListing(1)
      ).to.be.revertedWith("Item already sold");
    });
  });
});
