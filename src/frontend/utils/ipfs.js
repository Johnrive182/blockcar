const IPFS_API_URL =
  import.meta.env.VITE_IPFS_API_URL || "https://ipfs.infura.io:5001/api/v0";
const IPFS_PROJECT_ID = import.meta.env.VITE_IPFS_PROJECT_ID;
const IPFS_PROJECT_SECRET = import.meta.env.VITE_IPFS_PROJECT_SECRET;
const IPFS_GATEWAY =
  import.meta.env.VITE_IPFS_GATEWAY || "https://ipfs.io/ipfs";

function getAuthHeaders() {
  if (!IPFS_PROJECT_ID || !IPFS_PROJECT_SECRET) {
    throw new Error(
      "Faltan credenciales de IPFS. Configura VITE_IPFS_PROJECT_ID y VITE_IPFS_PROJECT_SECRET en tu archivo .env."
    );
  }
  const encoded = btoa(`${IPFS_PROJECT_ID}:${IPFS_PROJECT_SECRET}`);
  return {
    Authorization: `Basic ${encoded}`,
  };
}

export async function uploadToIpfs(payload) {
  const formData = new FormData();
  if (payload instanceof File || payload instanceof Blob) {
    formData.append("file", payload);
  } else {
    const jsonBlob = new Blob([JSON.stringify(payload)], {
      type: "application/json",
    });
    formData.append("file", jsonBlob, "metadata.json");
  }

  const response = await fetch(`${IPFS_API_URL.replace(/\/$/, "")}/add`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`Error al subir a IPFS: HTTP ${response.status}`);
  }

  const data = await response.json();
  if (!data?.Hash) {
    throw new Error("Respuesta inválida del nodo IPFS (sin Hash).");
  }

  return `${IPFS_GATEWAY.replace(/\/$/, "")}/${data.Hash}`;
}
