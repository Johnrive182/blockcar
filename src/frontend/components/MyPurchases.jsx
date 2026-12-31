import { useState, useEffect } from "react";
import { ethers } from "ethers";
import { Row, Col, Card, Button, Modal, Form } from "react-bootstrap";
import Swal from "sweetalert2";
import { fetchIpfsMetadata } from "../utils/ipfs";

export default function MyPurchases({ blockcar, nft, account }) {
  const [loading, setLoading] = useState(true);
  const [purchases, setPurchases] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null);
  const [newPrice, setNewPrice] = useState("");
  const [showModal, setShowModal] = useState(false);

  const loadPurchasedItems = async () => {
    const itemCount = Number(await blockcar.itemCount());
    const loadedPurchases = [];
    for (let indx = 1; indx <= itemCount; indx++) {
      const i = await blockcar.items(indx);
      if (i.owner.toLowerCase() === account?.toLowerCase() && i.sold) {
        try {
          const uri = await nft.tokenURI(i.tokenId);
          const metadata = await fetchIpfsMetadata(uri);
          const totalPrice = await blockcar.getTotalPrice(i.itemId);
          loadedPurchases.push({
            totalPrice,
            price: i.price,
            itemId: i.itemId,
            tokenId: i.tokenId,
            name: metadata.name,
            description: metadata.description,
            image: metadata.image,
          });
        } catch (error) {
          console.error(`Error al cargar el vehículo #${i.itemId}:`, error);
        }
      }
    }
    setLoading(false);
    setPurchases(loadedPurchases);
  };

  const resellItem = async () => {
    if (!selectedItem) return;

    let newPriceInWei;
    try {
      newPriceInWei = ethers.parseEther(newPrice.toString().trim());
      if (newPriceInWei <= 0n) {
        throw new Error("El precio debe ser mayor que 0.");
      }
    } catch {
      Swal.fire({
        icon: "warning",
        title: "Precio inválido",
        text: "El nuevo precio debe ser un valor válido en ETH mayor que 0 (máximo 18 decimales).",
      });
      return;
    }

    try {
      const blockcarAddress = await blockcar.getAddress();
      const approvalTx = await nft.approve(blockcarAddress, selectedItem.tokenId);
      await approvalTx.wait();
      const resellTx = await blockcar.resellItem(selectedItem.itemId, newPriceInWei);
      await resellTx.wait();
      await loadPurchasedItems();
      setNewPrice("");
      setSelectedItem(null);
      setShowModal(false);
      Swal.fire({
        icon: "success",
        title: "¡Vehículo puesto en reventa con éxito!",
        width: 800,
        padding: "3em",
        text: "Se ha publicado su vehículo para reventa",
        backdrop: `
          left top
          no-repeat
        `,
      });
    } catch (error) {
      console.error("Error al realizar la reventa", error);
      Swal.fire({
        icon: "error",
        title: "Error al realizar la reventa",
        text: error?.message || "No se pudo publicar el vehículo para reventa.",
      });
    }
  };

  useEffect(() => {
    loadPurchasedItems();
  }, [blockcar, nft, account]);

  if (loading) {
    return (
      <main style={{ padding: "1rem 0" }}>
        <h2>Loading...</h2>
      </main>
    );
  }

  return (
    <div className="flex justify-center">
      {purchases.length > 0 ? (
        <div className="px-5 container">
          <Row xs={1} md={2} lg={4} className="g-4 py-5">
            {purchases.map((item) => (
              <Col key={String(item.itemId)} className="overflow-hidden">
                <Card className="card-custom">
                  <Card.Img className="card-img" variant="top" src={item.image} />
                  <Card.Body>
                    <Card.Text>{ethers.formatEther(item.totalPrice)} ETH</Card.Text>
                  </Card.Body>
                  <Card.Footer>
                    <Button
                      onClick={() => {
                        setSelectedItem(item);
                        setShowModal(true);
                      }}
                      variant="primary"
                      className="lg"
                    >
                      Revender
                    </Button>
                  </Card.Footer>
                </Card>
              </Col>
            ))}
          </Row>
        </div>
      ) : (
        <main style={{ padding: "1rem 0" }}>
          <h2>No purchases</h2>
        </main>
      )}
      <Modal show={showModal} onHide={() => setShowModal(false)} className="modal-custom">
        <Modal.Header closeButton>
          <Modal.Title>Revender Vehículo</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Group controlId="newPrice">
            <Form.Label>Nuevo Precio: (ETH)</Form.Label>
            <Form.Control
              type="text"
              placeholder="Nuevo Precio"
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
            />
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="primary" onClick={resellItem}>
            Revender
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}
