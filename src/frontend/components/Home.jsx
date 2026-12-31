import { useState, useEffect, useCallback, useRef } from "react";
import { ethers } from "ethers";
import { Row, Col, Card, Button, Modal, Image, Container, Table } from "react-bootstrap";
import Swal from "sweetalert2";
import { fetchIpfsMetadata } from "../utils/ipfs";
import { safeImageUrl } from "../utils/url";

const Home = ({ blockcar, nft }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [items, setItems] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const detailsRequestIdRef = useRef(0);

  const loadMarketplaceItem = useCallback(
    async (isCancelled = () => false) => {
      setLoading(true);
      setError(null);
      try {
        const itemCount = Number(await blockcar.itemCount());
        const loadedItems = [];
        for (let i = 1; i <= itemCount; i++) {
          const item = await blockcar.items(i);
          if (!item.sold) {
            try {
              const uri = await nft.tokenURI(item.tokenId);
              const metadata = await fetchIpfsMetadata(uri);
              const totalPrice = await blockcar.getTotalPrice(item.itemId);
              loadedItems.push({
                totalPrice,
                itemId: item.itemId,
                seller: item.seller,
                owner: item.owner,
                placa: metadata.placa,
                modelo: metadata.modelo,
                marca: metadata.marca,
                origen: metadata.origen,
                color: metadata.color,
                kilometraje: metadata.kilometraje,
                motor: metadata.motor,
                chasis: metadata.chasis,
                image: metadata.image,
              });
            } catch (itemError) {
              console.error(`Error al cargar el vehículo #${item.itemId}:`, itemError);
            }
          }
        }
        if (!isCancelled()) {
          setItems(loadedItems);
        }
      } catch (err) {
        console.error("Error al cargar el marketplace:", err);
        if (!isCancelled()) {
          setError(
            err?.shortMessage || err?.message || "No se pudieron cargar los vehículos."
          );
        }
      } finally {
        if (!isCancelled()) {
          setLoading(false);
        }
      }
    },
    [blockcar, nft]
  );

  const buyMarketItem = async (item) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const tx = await blockcar.purchaseItem(item.itemId, { value: item.totalPrice });
      await tx.wait();
      await loadMarketplaceItem();
      setShowModal(false);
      Swal.fire({
        icon: "success",
        title: "¡Vehículo comprado con éxito!",
        width: 800,
        padding: "3em",
        text: "Se ha comprado un nuevo vehículo",
        backdrop: `
          left top
          no-repeat
        `,
      });
    } catch (err) {
      console.error("Error al realizar la compra", err);
      Swal.fire({
        icon: "error",
        title: "Error al realizar la compra",
        text: err?.shortMessage || err?.message || "No se pudo completar la compra.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleShowDetails = async (item) => {
    const requestId = ++detailsRequestIdRef.current;
    setTransactions([]);
    setShowModal(true);
    setSelectedItem(item);
    try {
      const itemTransactions = await blockcar.getTransactions(item.itemId);
      if (detailsRequestIdRef.current === requestId) {
        setTransactions(itemTransactions);
      }
    } catch (err) {
      if (detailsRequestIdRef.current === requestId) {
        console.error("Error al obtener transacciones:", err);
      }
    }
  };

  const handleCloseModal = () => {
    detailsRequestIdRef.current += 1;
    setShowModal(false);
  };

  useEffect(() => {
    let cancelled = false;
    loadMarketplaceItem(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadMarketplaceItem]);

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
        <h2>Error al cargar los vehículos</h2>
        <p className="text-danger">{error}</p>
        <Button variant="primary" onClick={() => loadMarketplaceItem()}>
          Reintentar
        </Button>
      </main>
    );
  }

  return (
    <div className="flex justify-center">
      {items.length > 0 ? (
        <div className="px-5 container">
          <Row xs={1} md={2} lg={4} className="g-4 py-5">
            {items.map((item) => (
              <Col key={String(item.itemId)} className="overflow-hidden">
                <Card className="card-custom">
                  <Card.Img
                    className="card-img"
                    variant="top"
                    src={safeImageUrl(item.image) || undefined}
                    alt={`${item.marca} ${item.modelo}`}
                  />
                  <Card.Body>
                    <Card.Title>{item.marca}</Card.Title>
                    <Card.Text>{item.modelo}</Card.Text>
                    <Card.Text>{item.kilometraje}</Card.Text>
                    <Card.Text className="fw-bold">
                      {ethers.formatEther(item.totalPrice)} ETH
                    </Card.Text>
                  </Card.Body>
                  <Card.Footer>
                    <div className="d-grid">
                      <Button
                        variant="primary"
                        onClick={() => handleShowDetails(item)}
                        size="lg"
                      >
                        Detalles
                      </Button>
                    </div>
                  </Card.Footer>
                </Card>
              </Col>
            ))}
          </Row>
        </div>
      ) : (
        <main style={{ padding: "1rem 0" }}>
          <h2>No assets</h2>
        </main>
      )}
      {selectedItem && (
        <Modal
          show={showModal}
          onHide={handleCloseModal}
          size="lg"
          aria-labelledby="contained-modal-title-vcenter"
          centered
          backdrop="static"
          className="modal-custom"
        >
          <Modal.Header closeButton>
            <Modal.Title>Detalles del Vehículo</Modal.Title>
          </Modal.Header>
          <Modal.Body className="grid-example">
            <Container>
              <Row>
                <Col xs={6} md={4}>
                  <Image
                    src={safeImageUrl(selectedItem.image) || undefined}
                    alt={`${selectedItem.marca} ${selectedItem.modelo}`}
                    fluid
                  />
                </Col>
                <Col xs={6} md={8}>
                  <Table striped bordered hover>
                    <tbody>
                      <tr>
                        <td>
                          <strong>Placa</strong>
                        </td>
                        <td>{selectedItem.placa}</td>
                      </tr>
                      <tr>
                        <td>
                          <strong>Modelo</strong>
                        </td>
                        <td>{selectedItem.modelo}</td>
                      </tr>
                      <tr>
                        <td>
                          <strong>Marca</strong>
                        </td>
                        <td>{selectedItem.marca}</td>
                      </tr>
                      <tr>
                        <td>
                          <strong>Origen</strong>
                        </td>
                        <td>{selectedItem.origen}</td>
                      </tr>
                      <tr>
                        <td>
                          <strong>Color</strong>
                        </td>
                        <td>{selectedItem.color}</td>
                      </tr>
                      <tr>
                        <td>
                          <strong>Kilometraje</strong>
                        </td>
                        <td>{selectedItem.kilometraje}</td>
                      </tr>
                      <tr>
                        <td>
                          <strong>Motor</strong>
                        </td>
                        <td>{selectedItem.motor}</td>
                      </tr>
                      <tr>
                        <td>
                          <strong>Chasis</strong>
                        </td>
                        <td>{selectedItem.chasis}</td>
                      </tr>
                    </tbody>
                  </Table>
                </Col>
                <Col xs={12} md={12}>
                  <h4>Historial de Transacciones</h4>
                  <p>Vendedor actual: {selectedItem.seller}</p>
                  {transactions.length === 0 ? (
                    <p>No hay transacciones disponibles para este vehículo.</p>
                  ) : (
                    <Table striped bordered hover>
                      <thead>
                        <tr>
                          <th>Comprador</th>
                          <th>Precio (ETH)</th>
                          <th>Fecha</th>
                        </tr>
                      </thead>
                      <tbody>
                        {transactions.map((transaction, index) => (
                          <tr key={index}>
                            <td>{transaction.buyer}</td>
                            <td>{ethers.formatEther(transaction.price)}</td>
                            <td>
                              {new Date(
                                Number(transaction.timestamp) * 1000
                              ).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  )}
                </Col>
              </Row>
            </Container>
          </Modal.Body>
          <Modal.Footer>
            <Button
              onClick={() => buyMarketItem(selectedItem)}
              variant="success"
              size="lg"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? "Procesando..."
                : `Compra por ${ethers.formatEther(selectedItem.totalPrice)} ETH`}
            </Button>
          </Modal.Footer>
        </Modal>
      )}
    </div>
  );
};

export default Home;
