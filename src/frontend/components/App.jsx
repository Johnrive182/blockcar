import { BrowserRouter, Routes, Route } from "react-router-dom";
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

  const loadContracts = useCallback(async (signer) => {
    const blockcarContract = new ethers.Contract(
      BlockCarAddress.address,
      BlockCarAbi.abi,
      signer
    );
    setBlockCar(blockcarContract);
    const nftContract = new ethers.Contract(NFTAddress.address, NFTAbi.abi, signer);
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

      setAccount(accounts[0]);
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      await loadContracts(signer);
    } catch (error) {
      console.error("Error al conectar con MetaMask:", error);
      Swal.fire({
        icon: "error",
        title: "Error de conexión",
        text: error?.message || "No se pudo conectar con MetaMask.",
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
        setLoading(true);
        return;
      }
      try {
        setAccount(updatedAccounts[0]);
        const provider = new ethers.BrowserProvider(ethereum);
        const signer = await provider.getSigner();
        await loadContracts(signer);
      } catch (error) {
        console.error("Error al actualizar la cuenta:", error);
        Swal.fire({
          icon: "error",
          title: "Error al cambiar de cuenta",
          text: error?.message || "No se pudo recargar el signer de MetaMask.",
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
            </Routes>
          )}
        </div>
      </div>
    </BrowserRouter>
  );
}

export default App;
