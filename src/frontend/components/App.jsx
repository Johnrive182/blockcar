import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Navigation from "./Navbar";
import Home from "./Home";
import Create from "./Create";
import MyListedItems from "./MyListedItems";
import MyPurchases from "./MyPurchases";
import BlockCarAbi from "../contractsData/BlockCar.json";
import BlockCarAddress from "../contractsData/BlockCar-address.json";
import NFTAbi from "../contractsData/NFT.json";
import NFTAddress from "../contractsData/NFT-address.json";
import { useCallback, useEffect, useState } from "react";
import { ethers } from "ethers";
import { Spinner } from "react-bootstrap";
import Swal from "sweetalert2";

function App() {
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [nft, setNFT] = useState({});
  const [blockcar, setBlockCar] = useState({});

  const loadContracts = useCallback(async (provider, signer) => {
    if (BlockCarAddress.chainId != null) {
      const network = await provider.getNetwork();
      if (Number(network.chainId) !== Number(BlockCarAddress.chainId)) {
        throw new Error(
          `Red incorrecta. Conéctate a la red con chainId ${BlockCarAddress.chainId} (actual: ${network.chainId}).`
        );
      }
    }

    const [blockcarCode, nftCode] = await Promise.all([
      provider.getCode(BlockCarAddress.address),
      provider.getCode(NFTAddress.address),
    ]);
    if (!blockcarCode || blockcarCode === "0x") {
      throw new Error(
        `No hay contrato BlockCar desplegado en ${BlockCarAddress.address} en la red actual.`
      );
    }
    if (!nftCode || nftCode === "0x") {
      throw new Error(
        `No hay contrato NFT desplegado en ${NFTAddress.address} en la red actual.`
      );
    }

    const blockcarContract = new ethers.Contract(
      BlockCarAddress.address,
      BlockCarAbi.abi,
      signer
    );
    const nftContract = new ethers.Contract(NFTAddress.address, NFTAbi.abi, signer);
    setBlockCar(blockcarContract);
    setNFT(nftContract);
    setLoading(false);
  }, []);

  const web3Handler = async () => {
    if (!window.ethereum) {
      Swal.fire({
        icon: "warning",
        title: "MetaMask no detectado",
        text: "Por favor instala MetaMask para usar BlockCar.",
      });
      return;
    }

    try {
      const accounts = await window.ethereum.request({
        method: "eth_requestAccounts",
      });

      if (!accounts?.length) {
        return;
      }

      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      await loadContracts(provider, signer);
      setAccount(accounts[0]);
    } catch (error) {
      console.error("Error al conectar con MetaMask:", error);
      Swal.fire({
        icon: "error",
        title: "Error de conexión",
        text: error?.shortMessage || error?.message || "No se pudo conectar con MetaMask.",
      });
    }
  };

  useEffect(() => {
    const ethereum = window.ethereum;
    if (!ethereum?.on || !ethereum?.removeListener) return;

    const handleChainChanged = () => {
      window.location.reload();
    };

    const handleAccountsChanged = async (updatedAccounts) => {
      if (!updatedAccounts.length) {
        setAccount(null);
        setBlockCar({});
        setNFT({});
        setLoading(true);
        return;
      }
      try {
        const provider = new ethers.BrowserProvider(ethereum);
        const signer = await provider.getSigner();
        await loadContracts(provider, signer);
        setAccount(updatedAccounts[0]);
      } catch (error) {
        console.error("Error al actualizar la cuenta:", error);
        setAccount(null);
        setBlockCar({});
        setNFT({});
        setLoading(true);
        Swal.fire({
          icon: "error",
          title: "Error al cambiar de cuenta",
          text:
            error?.shortMessage ||
            error?.message ||
            "No se pudo recargar el signer de MetaMask.",
        });
      }
    };

    ethereum.on("chainChanged", handleChainChanged);
    ethereum.on("accountsChanged", handleAccountsChanged);

    return () => {
      ethereum.removeListener("chainChanged", handleChainChanged);
      ethereum.removeListener("accountsChanged", handleAccountsChanged);
    };
  }, [loadContracts]);

  return (
    <BrowserRouter>
      <div className="App">
        <Navigation web3Handler={web3Handler} account={account} />
        <div>
          {loading ? (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                minHeight: "80vh",
              }}
            >
              <Spinner animation="border" style={{ display: "flex" }} />
              <p className="mx-3 my-0">Esperando la conexión con Metamask...</p>
            </div>
          ) : (
            <Routes>
              <Route path="/" element={<Home blockcar={blockcar} nft={nft} />} />
              <Route path="/create" element={<Create blockcar={blockcar} nft={nft} />} />
              <Route
                path="/my-listed-items"
                element={<MyListedItems blockcar={blockcar} nft={nft} account={account} />}
              />
              <Route
                path="/my-purchases"
                element={<MyPurchases blockcar={blockcar} nft={nft} account={account} />}
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          )}
        </div>
      </div>
    </BrowserRouter>
  );
}

export default App;
