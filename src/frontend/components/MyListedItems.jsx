import { useState, useEffect, useCallback } from "react";
import { ethers } from "ethers";
import { Row, Col, Card, Button, Badge } from "react-bootstrap";
import Swal from "sweetalert2";
import { fetchIpfsMetadata } from "../utils/ipfs";
import { safeImageUrl } from "../utils/url";

export default function MyListedItems({ blockcar, nft, account }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [listedItems, setListedItems] = useState([]);

  const loadListedItems = useCallback(
    async (isCancelled = () => false) => {
      setLoading(true);
      setError(null);
      try {
        const itemCount = Number(await blockcar.itemCount());
        const loadedItems = [];
        for (let indx = 1; indx <= itemCount; indx++) {
          const i = await blockcar.items(indx);
          if (i.seller.toLowerCase() === account?.toLowerCase()) {
            try {
              const uri = await nft.tokenURI(i.tokenId);
              const metadata = await fetchIpfsMetadata(uri);
              const totalPrice = await blockcar.getTotalPrice(i.itemId);
              loadedItems.push({
                totalPrice,
                price: i.price,
                itemId: i.itemId,
                sold: i.sold,
                cancelled: i.cancelled,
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
          setListedItems(loadedItems);
        }
      } catch (err) {
        console.error("Error al cargar mis creaciones:", err);
        if (!isCancelled()) {
          setError(
            err?.shortMessage || err?.message || "No se pudieron cargar tus vehículos."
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

  const handleCancelListing = async (itemId) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const tx = await blockcar.cancelListing(itemId);
      await tx.wait();
      await loadListedItems();
      Swal.fire({
        icon: "success",
        title: "Venta cancelada",
        text: "El vehículo fue retirado del marketplace.",
      });
    } catch (err) {
      console.error("Error al cancelar venta:", err);
      Swal.fire({
        icon: "error",
        title: "Error al cancelar la venta",
        text: err?.shortMessage || err?.message || "No se pudo cancelar la venta.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    loadListedItems(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadListedItems]);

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
        <h2>Error al cargar tus creaciones</h2>
        <p className="text-danger">{error}</p>
        <Button variant="primary" onClick={() => loadListedItems()}>
          Reintentar
        </Button>
      </main>
    );
  }

  return (
    <div className="flex justify-center">
      {listedItems.length > 0 ? (
        <div className="px-5 container">
          <Row xs={1} md={2} lg={4} className="g-4 py-5">
            {listedItems.map((item) => (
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
                    <Badge
                      bg={
                        item.cancelled
                          ? "warning"
                          : item.sold
                          ? "secondary"
                          : "success"
                      }
                      text={item.cancelled ? "dark" : undefined}
                    >
                      {item.cancelled
                        ? "Cancelado"
                        : item.sold
                        ? "Vendido"
                        : "En venta"}
                    </Badge>
                  </Card.Body>
                  <Card.Footer className="d-grid gap-2">
                    <span>{ethers.formatEther(item.totalPrice)} ETH</span>
                    {!item.sold && (
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={isSubmitting}
                        onClick={() => handleCancelListing(item.itemId)}
                      >
                        {isSubmitting ? "Cancelando..." : "Cancelar venta"}
                      </Button>
                    )}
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
    </div>
  );
}
