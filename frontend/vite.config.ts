import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/**
 * Dirección de acceso personalizable por variables de entorno:
 * - QUANTUM_FRONTEND_HOST (def. 127.0.0.1) · QUANTUM_FRONTEND_PORT (def. 5173)
 * - QUANTUM_BACKEND_HOST  (def. 127.0.0.1) · QUANTUM_BACKEND_PORT  (def. 8000)
 * El proxy /api apunta al backend configurado, así la URL pública es solo la del frontend.
 */
const FE_HOST = process.env.QUANTUM_FRONTEND_HOST || "127.0.0.1";
const FE_PORT = Number(process.env.QUANTUM_FRONTEND_PORT || 5173);
const BE_HOST = process.env.QUANTUM_BACKEND_HOST || "127.0.0.1";
const BE_PORT = Number(process.env.QUANTUM_BACKEND_PORT || 8000);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: FE_HOST,
    port: FE_PORT,
    allowedHosts: true, // túneles públicos (trycloudflare/loca.lt) para publicar con un clic
    proxy: { "/api": `http://${BE_HOST}:${BE_PORT}` },
  },
  preview: {
    host: FE_HOST,
    port: FE_PORT,
    allowedHosts: true,
    proxy: { "/api": `http://${BE_HOST}:${BE_PORT}` },
  },
});
