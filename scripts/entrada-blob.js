// Gera public/vendor/blob-upload.js (npm run build:blob). Só a função de envio do Vercel Blob para o navegador.
import { upload } from "@vercel/blob/client";
window.BlobUpload = { upload };
