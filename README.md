# BlockCar — Marketplace de Vehículos NFT

Proyecto de tesis para la gestión y compraventa de vehículos representados como tokens NFT (ERC-721) sobre Ethereum, con historial de transacciones verificable en blockchain y metadatos almacenados en IPFS.

## Stack tecnológico

- **Frontend:** Vite 6, React 18, React Router 7, Bootstrap 5, React-Bootstrap, SweetAlert2, Ethers.js v6
- **Contratos inteligentes:** Solidity `0.8.24` (`evmVersion: "cancun"`, optimizer 200 runs), Hardhat 2.x, OpenZeppelin Contracts v5 (`ERC721URIStorage`, `ReentrancyGuard`)
- **Pruebas:** Hardhat Chai Matchers + Chai
- **Almacenamiento descentralizado:** IPFS (subida vía proxy HTTP recomendado o API compatible en local)

## Estructura principal

```text
src/
├── backend/
│   ├── contracts/        # BlockCar.sol, NFT.sol
│   ├── scripts/          # deploy.js (despliegue y generación de ABIs/direcciones)
│   └── test/             # Pruebas de contratos en Hardhat
└── frontend/
    ├── components/       # App, Navbar, Home, Create, MyListedItems, MyPurchases
    ├── contractsData/    # ABIs y direcciones generadas por deploy.js
    └── utils/ipfs.js     # Validación y carga/lectura de imágenes y metadata en IPFS
```

## Requisitos previos

- **Node.js** 18+ y **npm**
- **MetaMask** instalado en el navegador
- **Ganache** (puerto `7545`) para pruebas locales con GUI o nodo Hardhat local (`8545`)
- Servicio o proxy **IPFS** para subir imágenes y metadatos

## Instalación

```bash
npm install
```

## Configuración de variables de entorno (`.env`)

Crea un archivo `.env` en la raíz a partir de `.env.example`:

```bash
cp .env.example .env
```

Variables disponibles:

| Variable | Descripción |
|---|---|
| `VITE_IPFS_PROXY_URL` | **Recomendada en producción.** Endpoint backend proxy que ejecuta la subida a IPFS sin exponer credenciales en el bundle del cliente. |
| `VITE_IPFS_API_URL` | Solo desarrollo local. Por defecto: `https://ipfs.infura.io:5001/api/v0`. |
| `VITE_IPFS_PROJECT_ID` | Solo desarrollo local (si no se usa `VITE_IPFS_PROXY_URL`). |
| `VITE_IPFS_PROJECT_SECRET` | Solo desarrollo local (si no se usa `VITE_IPFS_PROXY_URL`). |
| `VITE_IPFS_GATEWAY` | Gateway de lectura de archivos/metadata. Por defecto: `https://ipfs.io/ipfs`. |

> **Importante:** La migración de proveedor IPFS fuera de Infura aún está **pendiente**. En producción debe configurarse siempre `VITE_IPFS_PROXY_URL` para no exponer `VITE_IPFS_PROJECT_ID` ni `VITE_IPFS_PROJECT_SECRET` en el frontend.

Para el despliegue de contratos:

- `FEE_PERCENT`: comisión del marketplace en porcentaje entero entre `0` y `100` (por defecto `1`).
- `SEPOLIA_RPC_URL` y `DEPLOYER_PRIVATE_KEY` (opcionales): habilitan la red `sepolia` en `hardhat.config.js`.

## Scripts disponibles

| Comando | Descripción |
|---|---|
| `npm run dev` | Inicia el servidor de desarrollo de Vite en `http://localhost:3000` (también disponible como `npm start`). |
| `npm run build` | Compila el frontend para producción en `dist/`. |
| `npm run preview` | Sirve localmente la build de producción para inspección. |
| `npm run compile` | Compila los contratos Solidity con Hardhat (`src/backend/artifacts`). |
| `npm test` | Ejecuta las pruebas de los contratos inteligentes con Hardhat. |
| `npm run deploy:ganache` | Despliega `BlockCar` y `NFT` en la red `ganache` (`http://127.0.0.1:7545`) y actualiza `src/frontend/contractsData/`. |

## Despliegue de contratos

### 1. Ganache

Con Ganache corriendo en `http://127.0.0.1:7545`:

```bash
npm run compile
npm run deploy:ganache
```

Con comisión personalizada en bash o PowerShell:

```bash
FEE_PERCENT=2 npm run deploy:ganache
```

```powershell
$env:FEE_PERCENT="2"; npm run deploy:ganache
```

### 2. Red local `localhost` (Hardhat Node)

```bash
npx hardhat node
npx hardhat run src/backend/scripts/deploy.js --network localhost
```

### 3. Sepolia (opcional)

Define `SEPOLIA_RPC_URL` y `DEPLOYER_PRIVATE_KEY` en tu entorno (nunca los subas al repositorio) y ejecuta:

```bash
npx hardhat run src/backend/scripts/deploy.js --network sepolia
```

En todos los casos, `deploy.js` verifica que la cuenta desplegadora tenga balance `> 0` y guarda `{ address, chainId, network }` en `BlockCar-address.json` y `NFT-address.json`, junto con los ABIs actualizados en `src/frontend/contractsData/`.

## Flujo de la aplicación

1. **Conectar wallet:** Desde la barra superior se conecta MetaMask (`ethers.BrowserProvider`). El frontend valida red (`chainId`) y bytecode desplegado, detecta cambios de cuenta (`accountsChanged`) y recarga ante cambios de red (`chainChanged`).
2. **Crear (`/create`):** Permite subir una imagen del vehículo (`JPEG`, `PNG` o `WebP`, máx. `5 MB`) y sus datos (placa, marca, modelo, color, motor, chasis, kilometraje, origen y precio en ETH). Sube la metadata a IPFS, ejecuta `NFT.mint(uri)`, aprueba al contrato `BlockCar` para ese `tokenId` y llama a `BlockCar.makeItem`.
3. **Listar (`/` y `/my-listed-items`):** Muestra los vehículos disponibles para la venta con sus detalles técnicos, precio e historial de transacciones (`getTransactions`). En **Mis Creaciones** se listan los ítems del vendedor con su estado (`En venta` / `Vendido`).
4. **Comprar (`/`):** En el modal de detalles, `BlockCar.purchaseItem` transfiere el NFT al comprador, paga al vendedor y la comisión al `feeAccount` (solo si es `> 0`), reembolsa cualquier exceso de ETH y registra la transacción.
5. **Cancelar venta (`/my-listed-items`):** El vendedor puede retirar un vehículo aún no vendido mediante `BlockCar.cancelListing`, recuperando la propiedad del NFT.
6. **Revender (`/my-purchases`):** El propietario actual de un vehículo comprado puede aprobar al contrato `BlockCar` y publicar un nuevo precio mediante `BlockCar.resellItem`.

## Notas de seguridad

- **Credenciales IPFS:** No incrustar `VITE_IPFS_PROJECT_ID` ni `VITE_IPFS_PROJECT_SECRET` en builds públicos; usar `VITE_IPFS_PROXY_URL`.
- **Validación en `ipfs.js`:** Solo se permiten URLs `https:` (o `http:` exclusivamente para `localhost`/`127.0.0.1`), se validan tipo MIME y tamaño de imagen (`5 MB`), formato de CID y timeout de `10 s` al consultar metadata.
- **Contratos (`BlockCar.sol`):** Emplea `ReentrancyGuard`, patrón Checks-Effects-Interactions en `purchaseItem`, `resellItem` y `cancelListing`, transferencias ETH con `call` y verificación de retorno, validación de precios `> 0` y prohibición de autocompra (`seller != msg.sender`).
- **Secretos y despliegue:** No subir `.env` ni claves privadas al repositorio. El script `deploy.js` valida `FEE_PERCENT` y aborta si la cuenta desplegadora no tiene fondos.
