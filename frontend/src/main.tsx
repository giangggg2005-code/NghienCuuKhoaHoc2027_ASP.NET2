import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { WebRouter } from "./navigation/WebRouter";
import { App } from "./App";
import "./styles/ui.css";
import "./styles/motion.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <WebRouter>
      <App />
    </WebRouter>
  </StrictMode>,
);
