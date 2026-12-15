import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { initPrefs } from "./prefs";

void initPrefs(); // aplica tema al instante (local) y luego fusiona lo guardado en backend

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
