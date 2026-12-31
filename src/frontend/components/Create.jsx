import React, { useState } from "react";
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
        text: error.message,
      });
    }
  };

  const createNFT = async () => {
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
      await mintThenList(uri);
    } catch (error) {
      console.error("IPFS metadata upload error:", error);
      Swal.fire({
        icon: "error",
        title: "Error al registrar vehículo",
        text: error.message,
      });
    }
  };

  const mintThenList = async (uri) => {
    const mintTx = await nft.mint(uri);
    await mintTx.wait();
    const id = await nft.tokenCount();
    const blockcarAddress = await blockcar.getAddress();
    const nftAddress = await nft.getAddress();
    const approvalTx = await nft.setApprovalForAll(blockcarAddress, true);
    await approvalTx.wait();
    const listingPrice = ethers.parseEther(price.toString());
    const makeTx = await blockcar.makeItem(nftAddress, id, listingPrice);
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
            <Form.Control type="file" required name="file" onChange={uploadImage} />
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
              placeholder="Precio (ETH)"
            />
            <div className="g-grid px-0">
              <Button onClick={createNFT} variant="success" size="lg">
                Registra tu vehículo
              </Button>
            </div>
          </Row>
        </div>
      </main>
    </div>
  );
};

export default Create;
