// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract BlockCar is ReentrancyGuard {
    address payable public immutable feeAccount;
    uint public immutable feePercent;
    uint public itemCount;

    struct Item {
        uint itemId;
        IERC721 nft;
        uint tokenId;
        uint price;
        address payable seller;
        address owner;
        bool sold;
        bool cancelled;
    }

    struct Transaction {
        uint itemId;
        address seller;
        address buyer;
        uint price;
        uint timestamp;
    }

    mapping(uint => Item) public items;
    mapping(uint256 => Transaction[]) private _Transactions;

    event Offered(
        uint itemId,
        address indexed nft,
        uint tokenId,
        uint price,
        address indexed seller
    );

    event Bought(
        uint itemId,
        address indexed nft,
        uint tokenId,
        uint price,
        address indexed seller,
        address indexed buyer
    );

    event Resold(
        uint itemId,
        address indexed nft,
        uint tokenId,
        uint price,
        address indexed seller,
        address indexed buyer
    );

    event Cancelled(
        uint itemId,
        address indexed nft,
        uint tokenId,
        address indexed seller
    );

    constructor(uint _feePercent) {
        require(_feePercent <= 100, "Fee percent cannot exceed 100");
        feeAccount = payable(msg.sender);
        feePercent = _feePercent;
    }

    function makeItem(
        IERC721 _nft,
        uint _tokenId,
        uint _price
    ) external nonReentrant {
        require(_price > 0, "Price must be greater than zero");
        itemCount++;
        _nft.transferFrom(msg.sender, address(this), _tokenId);
        items[itemCount] = Item(
            itemCount,
            _nft,
            _tokenId,
            _price,
            payable(msg.sender),
            address(0),
            false,
            false
        );
        emit Offered(itemCount, address(_nft), _tokenId, _price, msg.sender);
    }

    function purchaseItem(uint _itemId) external payable nonReentrant {
        require(_itemId > 0 && _itemId <= itemCount, "Item does not exist");
        uint _totalPrice = getTotalPrice(_itemId);
        Item storage item = items[_itemId];
        require(msg.value >= _totalPrice, "Not enough ether to cover item price and market fee");
        require(!item.sold, "Item already sold");
        require(item.seller != msg.sender, "Seller cannot buy own item");
        require(item.owner != msg.sender, "You already own this item");

        address payable previousSeller = item.seller;
        uint itemPrice = item.price;
        uint feeAmount = _totalPrice - itemPrice;
        uint excess = msg.value - _totalPrice;

        // Effects before interactions (Checks-Effects-Interactions)
        item.owner = msg.sender;
        item.sold = true;
        _Transactions[_itemId].push(
            Transaction(_itemId, previousSeller, msg.sender, itemPrice, block.timestamp)
        );

        emit Bought(
            _itemId,
            address(item.nft),
            item.tokenId,
            itemPrice,
            previousSeller,
            msg.sender
        );

        // Transfer ERC-721 ownership to buyer before ETH transfers
        item.nft.transferFrom(address(this), msg.sender, item.tokenId);

        // Interactions using call with checked return values
        (bool sentSeller, ) = previousSeller.call{value: itemPrice}("");
        require(sentSeller, "Failed to pay seller");

        if (feeAmount > 0) {
            (bool sentFee, ) = feeAccount.call{value: feeAmount}("");
            require(sentFee, "Failed to pay fee");
        }

        if (excess > 0) {
            (bool refunded, ) = payable(msg.sender).call{value: excess}("");
            require(refunded, "Failed to refund excess ether");
        }
    }

    function resellItem(uint _itemId, uint _price) external nonReentrant {
        require(_itemId > 0 && _itemId <= itemCount, "Item does not exist");
        require(_price > 0, "Price must be greater than zero");
        Item storage item = items[_itemId];
        require(item.sold, "Item is already listed for sale");
        require(item.owner == msg.sender, "Only the current owner can resell the item");

        // Effects before interactions (Checks-Effects-Interactions)
        item.seller = payable(msg.sender);
        item.sold = false;
        item.cancelled = false;
        item.price = _price;

        emit Resold(
            _itemId,
            address(item.nft),
            item.tokenId,
            _price,
            msg.sender,
            address(0)
        );

        item.nft.transferFrom(msg.sender, address(this), item.tokenId);
    }

    function cancelListing(uint _itemId) external nonReentrant {
        require(_itemId > 0 && _itemId <= itemCount, "Item does not exist");
        Item storage item = items[_itemId];
        require(!item.sold, "Item already sold");
        require(item.seller == msg.sender, "Only the seller can cancel the listing");

        // Effects before interactions (Checks-Effects-Interactions)
        item.sold = true;
        item.cancelled = true;
        item.owner = msg.sender;

        emit Cancelled(_itemId, address(item.nft), item.tokenId, msg.sender);

        item.nft.transferFrom(address(this), msg.sender, item.tokenId);
    }

    function getTotalPrice(uint _itemId) public view returns (uint) {
        require(_itemId > 0 && _itemId <= itemCount, "Item does not exist");
        return ((items[_itemId].price * (100 + feePercent)) / 100);
    }

    function getTransactions(
        uint256 _itemId
    ) public view returns (Transaction[] memory) {
        require(_itemId > 0 && _itemId <= itemCount, "Item does not exist");
        return _Transactions[_itemId];
    }
}
