import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { QuickBarApp } from "./features/quickbar/QuickBarApp";
import { I18nProvider } from "./i18n";
import "./styles/index.css";

const isQuickBar = new URLSearchParams(window.location.search).get("quick") === "1";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <I18nProvider>{isQuickBar ? <QuickBarApp /> : <App />}</I18nProvider>
  </React.StrictMode>,
);
