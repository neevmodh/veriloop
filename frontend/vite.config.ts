import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: [{ find: /^@\//, replacement: fileURLToPath(new URL("./src/", import.meta.url)) }] },
  build: { rollupOptions: { output: { manualChunks: { codemirror: ["@uiw/react-codemirror", "@codemirror/merge", "@codemirror/lang-python", "@codemirror/language", "@codemirror/legacy-modes/mode/verilog"], charts: ["recharts"] } } } },
  server: { port: 5173, proxy: { "/api": "http://127.0.0.1:8000" } },
});
