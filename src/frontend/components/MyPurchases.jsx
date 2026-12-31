import { useState, useEffect, useCallback } from "react";
import { ethers } from "ethers";
import { Row, Col, Card, Button, Modal, Form } from "react-bootstrap";
import Swal from "sweetalert2";
import { fetchIpfsMetadata } from "../utils/ipfs";
import { safeImageUrl } from "../utils/url";

export default function MyPurchases({ blockcar, nft, account }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [purchases, setPurchases] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null);
  const [newPrice, setNewPrice] = useState("");
  const [showModal, setShowModal] = useState(false);

  const loadPurchasedItems = useCallback(
    async (isCancelled = () => false) => {
      setLoading(true);
      setError(null);
      try {
        const itemCount = Number(await blockcar.itemCount());
        const loadedPurchases = [];
        for (let indx = 1; indx <= itemCount; indx++) {
          const i = await blockcar.items(indx);
          if (i.owner.toLowerCase() === account?.toLowerCase() && i.sold && !i.cancelled) {
            try {
              const uri = await nft.tokenURI(i.tokenId);
              const metadata = await fetchIpfsMetadata(uri);
              const totalPrice = await blockcar.getTotalPrice(i.itemId);
              loadedPurchases.push({
                totalPrice,
                price: i.price,
                itemId: i.itemId,
                tokenId: i.tokenId,
                marca: metadata.marca,
                modelo: metadata.modelo,
                placa: metadata.placa,
                image: metadata.image,
              });
            } catch (itemError) {
              console.error(`Error al cargar el vehículo #${i.itemId}:`, itemError);
            }
          }
        }
        if (!isCancelled()) {
          setPurchases(loadedPurchases);
        }
      } catch (err) {
        console.error("Error al cargar compras:", err);
        if (!isCancelled()) {
          setError(
            err?.shortMessage || err?.message || "No se pudieron cargar tus compras."
          );
        }
      } finally {
        if (!isCancelled()) {
          setLoading(false);
        }
      }
    },
    [blockcar, nft, account]
  );

  const handleCloseModal = () => {
    setShowModal(false);
    setNewPrice("");
    setSelectedItem(null);
  };

  const resellItem = async () => {
    if (!selectedItem || isSubmitting) return;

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

    setIsSubmitting(true);
    try {
      const blockcarAddress = await blockcar.getAddress();
      const approvalTx = await nft.approve(blockcarAddress, selectedItem.tokenId);
      await approvalTx.wait();
      const resellTx = await blockcar.resellItem(selectedItem.itemId, newPriceInWei);
      await resellTx.wait();
      await loadPurchasedItems();
      handleCloseModal();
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
    } catch (err) {
      console.error("Error al realizar la reventa", err);
      Swal.fire({
        icon: "error",
        title: "Error al realizar la reventa",
        text:
          err?.shortMessage ||
          err?.message ||
          "No se pudo publicar el vehículo para reventa.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    loadPurchasedItems(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadPurchasedItems]);

  if (loading) {
    return (
      <main style={{ padding: "1rem 0" }}>
        <h2>Loading...</h2>
      </main>
    );
  }

  if (error) {
    return (
      <main className="py-5 container">
        <h2>Error al cargar tus compras</h2>
        <p className="text-danger">{error}</p>
        <Button variant="primary" onClick={() => loadPurchasedItems()}>
          Reintentar
        </Button>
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
                  <Card.Img
                    className="card-img"
                    variant="top"
                    src={safeImageUrl(item.image) || undefined}
                    alt={`${item.marca} ${item.modelo}`}
                  />
                  <Card.Body>
                    <Card.Title>
                      {item.marca} {item.modelo}
                    </Card.Title>
                    <Card.Text>Placa: {item.placa}</Card.Text>
                    <Card.Text>{ethers.formatEther(item.totalPrice)} ETH</Card.Text>
                  </Card.Body>
                  <Card.Footer>
                    <Button
                      onClick={() => {
                        setSelectedItem(item);
                        setShowModal(true);
                      }}
                      variant="primary"
                      size="lg"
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
      <Modal show={showModal} onHide={handleCloseModal} className="modal-custom">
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
          <Button variant="primary" onClick={resellItem} disabled={isSubmitting}>
            {isSubmitting ? "Procesando..." : "Revender"}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}
