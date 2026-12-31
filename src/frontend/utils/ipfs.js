const IPFS_PROXY_URL = import.meta.env.VITE_IPFS_PROXY_URL?.trim();
const IPFS_API_URL =
  import.meta.env.VITE_IPFS_API_URL || "https://ipfs.infura.io:5001/api/v0";
const IPFS_PROJECT_ID = import.meta.env.VITE_IPFS_PROJECT_ID;
const IPFS_PROJECT_SECRET = import.meta.env.VITE_IPFS_PROJECT_SECRET;
const IPFS_GATEWAY =
  import.meta.env.VITE_IPFS_GATEWAY || "https://ipfs.io/ipfs";

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const CID_REGEX = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{50,})$/;

function assertAllowedUrl(rawUrl, label = "URL") {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`${label} inválida: ${rawUrl}`);
  }

  const isLocalHttp =
    parsed.protocol === "http:" &&
    (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");

  if (parsed.protocol !== "https:" && !isLocalHttp) {
    throw new Error(
      `${label} debe usar HTTPS (o HTTP solo para localhost/127.0.0.1).`
    );
  }

  return parsed.toString().replace(/\/$/, "");
}

function getAuthHeaders() {
  if (!IPFS_PROJECT_ID || !IPFS_PROJECT_SECRET) {
    throw new Error(
      "Faltan credenciales de IPFS. Configura VITE_IPFS_PROXY_URL (recomendado) o VITE_IPFS_PROJECT_ID y VITE_IPFS_PROJECT_SECRET para desarrollo local."
    );
  }
  const encoded = btoa(`${IPFS_PROJECT_ID}:${IPFS_PROJECT_SECRET}`);
  return {
    Authorization: `Basic ${encoded}`,
  };
}

function validateImageFile(file) {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    throw new Error(
      "Formato de imagen no permitido. Solo se aceptan JPEG, PNG o WebP."
    );
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error("La imagen supera el tamaño máximo permitido de 5 MB.");
  }
}

export async function uploadToIpfs(payload) {
  const formData = new FormData();
  if (payload instanceof File || payload instanceof Blob) {
    validateImageFile(payload);
    formData.append("file", payload);
  } else {
    const jsonBlob = new Blob([JSON.stringify(payload)], {
      type: "application/json",
    });
    formData.append("file", jsonBlob, "metadata.json");
  }

  let response;
  if (IPFS_PROXY_URL) {
    const proxyUrl = assertAllowedUrl(IPFS_PROXY_URL, "VITE_IPFS_PROXY_URL");
    response = await fetch(proxyUrl, {
      method: "POST",
      body: formData,
    });
  } else {
    const apiUrl = assertAllowedUrl(IPFS_API_URL, "VITE_IPFS_API_URL");
    response = await fetch(`${apiUrl}/add`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: formData,
    });
  }

  if (!response.ok) {
    throw new Error(`Error al subir a IPFS: HTTP ${response.status}`);
  }

  const data = await response.json();
  if (typeof data?.Hash !== "string" || !CID_REGEX.test(data.Hash)) {
    throw new Error("Respuesta inválida del nodo IPFS (CID no válido).");
  }

  const gatewayUrl = assertAllowedUrl(IPFS_GATEWAY, "VITE_IPFS_GATEWAY");
  return `${gatewayUrl}/${data.Hash}`;
}

export async function fetchIpfsMetadata(uri, timeoutMs = 10000) {
  const safeUrl = assertAllowedUrl(uri, "URI de metadata IPFS");
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(safeUrl, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Error al obtener metadata IPFS: HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timeoutId);
  }
}
