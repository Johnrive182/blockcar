import React, { useRef, useState } from "react";
import { ethers } from "ethers";
import { Row, Form, Button } from "react-bootstrap";
import Swal from "sweetalert2";
import { uploadToIpfs } from "../utils/ipfs";

const Create = ({ blockcar, nft }) => {
  const [image, setImage] = useState("");
  const [price, setPrice] = useState("");
  const [placa, setPlaca] = useState("");
  const [marca, setMarca] = useState("");
  const [modelo, setModelo] = useState("");
  const [color, setColor] = useState("");
  const [motor, setMotor] = useState("");
  const [chasis, setChasis] = useState("");
  const [kilometraje, setKilo] = useState("");
  const [origen, setOrigen] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef(null);

  const resetForm = () => {
    setImage("");
    setPrice("");
    setPlaca("");
    setMarca("");
    setModelo("");
    setColor("");
    setMotor("");
    setChasis("");
    setKilo("");
    setOrigen("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const uploadImage = async (event) => {
    event.preventDefault();
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadToIpfs(file);
      setImage(url);
    } catch (error) {
      console.error("IPFS image upload error:", error);
      Swal.fire({
        icon: "error",
        title: "Error al subir imagen",
        text: error?.shortMessage || error?.message || "No se pudo subir la imagen.",
      });
    }
  };

  const createNFT = async () => {
    if (isSubmitting) return;

    if (
      !image ||
      !price ||
      !placa ||
      !marca ||
      !modelo ||
      !color ||
      !motor ||
      !chasis ||
      !kilometraje ||
      !origen
    ) {
      Swal.fire({
        icon: "warning",
        title: "Campos incompletos",
        text: "Completa todos los campos y sube la imagen del vehículo.",
      });
      return;
    }

    let listingPrice;
    try {
      listingPrice = ethers.parseEther(price.toString().trim());
      if (listingPrice <= 0n) {
        throw new Error("El precio debe ser mayor que 0.");
      }
    } catch {
      Swal.fire({
        icon: "warning",
        title: "Precio inválido",
        text: "Ingresa un precio válido en ETH mayor que 0 (máximo 18 decimales).",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const uri = await uploadToIpfs({
        image,
        price,
        placa,
        marca,
        modelo,
        color,
        motor,
        chasis,
        kilometraje,
        origen,
      });
      await mintThenList(uri, listingPrice);
      resetForm();
    } catch (error) {
      console.error("IPFS metadata upload error:", error);
      Swal.fire({
        icon: "error",
        title: "Error al registrar vehículo",
        text:
          error?.shortMessage || error?.message || "No se pudo registrar el vehículo.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const mintThenList = async (uri, listingPrice) => {
    const mintTx = await nft.mint(uri);
    const receipt = await mintTx.wait();
    const nftAddress = await nft.getAddress();
    let tokenId = null;
    for (const log of receipt.logs ?? []) {
      if (log.address?.toLowerCase() !== nftAddress.toLowerCase()) continue;
      try {
        const parsed = nft.interface.parseLog(log);
        if (parsed?.name === "Transfer" && parsed.args.from === ethers.ZeroAddress) {
          tokenId = parsed.args.tokenId;
          break;
        }
      } catch {
        // Ignorar logs que no pertenecen al ABI de NFT
      }
    }
    if (tokenId === null || tokenId === undefined) {
      throw new Error("No se pudo obtener el tokenId del evento Transfer.");
    }
    const blockcarAddress = await blockcar.getAddress();
    const approvalTx = await nft.approve(blockcarAddress, tokenId);
    await approvalTx.wait();
    const makeTx = await blockcar.makeItem(nftAddress, tokenId, listingPrice);
    await makeTx.wait();

    Swal.fire({
      icon: "success",
      title: "¡Vehículo creado con éxito!",
      width: 800,
      padding: "3em",
      text: "Se ha creado un nuevo vehículo",
      backdrop: `
        left top
        no-repeat
      `,
    });
  };

  return (
    <div className="container-fluid mt-4">
      <main role="main" className="col-lg-12 mx-auto" style={{ maxWidth: "600px" }}>
        <div className="mx-auto">
          <Row className="g-1">
            <Form.Control
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              required
              name="file"
              onChange={uploadImage}
            />
            <Form.Control
              onChange={(e) => setPlaca(e.target.value)}
              value={placa}
              size="lg"
              required
              type="text"
              placeholder="Placa"
            />
            <Form.Control
              onChange={(e) => setMarca(e.target.value)}
              value={marca}
              size="lg"
              required
              type="text"
              placeholder="Marca"
            />
            <Form.Control
              onChange={(e) => setModelo(e.target.value)}
              value={modelo}
              size="lg"
              required
              type="text"
              placeholder="Modelo"
            />
            <Form.Control
              onChange={(e) => setColor(e.target.value)}
              value={color}
              size="lg"
              required
              type="text"
              placeholder="Color"
            />
            <Form.Control
              onChange={(e) => setOrigen(e.target.value)}
              value={origen}
              size="lg"
              required
              type="text"
              placeholder="Origen"
            />
            <Form.Control
              onChange={(e) => setKilo(e.target.value)}
              value={kilometraje}
              size="lg"
              required
              type="text"
              placeholder="Kilometraje"
            />
            <Form.Control
              onChange={(e) => setMotor(e.target.value)}
              value={motor}
              size="lg"
              required
              type="text"
              placeholder="Motor"
            />
            <Form.Control
              onChange={(e) => setChasis(e.target.value)}
              value={chasis}
              size="lg"
              required
              type="text"
              placeholder="Chasis"
            />
            <Form.Control
              onChange={(e) => setPrice(e.target.value)}
              value={price}
              size="lg"
              required
              type="number"
              min="0"
              step="any"
              placeholder="Precio (ETH)"
            />
            <div className="g-grid px-0">
              <Button
                onClick={createNFT}
                variant="success"
                size="lg"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Registrando..." : "Registra tu vehículo"}
              </Button>
            </div>
          </Row>
        </div>
      </main>
    </div>
  );
};

export default Create;
