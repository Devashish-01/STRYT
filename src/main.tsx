import "./lib/polyfills";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { AppProvider } from "./store/AppProvider";
import { I18nProvider } from "./lib/i18n/I18nProvider";
import { initialLang, loadLang } from "./lib/i18n/runtime";
import ErrorBoundary from "./components/ErrorBoundary";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { Capacitor } from "@capacitor/core";
import { IconContext } from "@phosphor-icons/react";
import { initSentry } from "./lib/sentry";
import { initMonitoring } from "./lib/monitoring";
import ServiceWorkerUpdater from "./components/ServiceWorkerUpdater";
import "leaflet/dist/leaflet.css";
import "./index.css";

// Global error/crash monitoring — registers window error + unhandledrejection
// handlers and ships captured errors to the client_errors sink. Wired first so
// it's active before anything else can throw.
initMonitoring();
// No-ops unless VITE_SENTRY_DSN is set, and only then is the SDK fetched.
void initSentry();

// Hindi and Marathi strings load on demand (src/lib/i18n/runtime.ts). Fetch the saved language before the first render
// so the app opens in it without flashing English. Sentry initialization starts above and never blocks the UI.
void loadLang(initialLang()).finally(() => {
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <ErrorBoundary>
        <BrowserRouter>
          <I18nProvider>
            <AppProvider>
              <IconContext.Provider value={{ weight: "regular", size: "1em" }}>
                <ServiceWorkerUpdater />
                <App />
                {!Capacitor.isNativePlatform() && (
                  <>
                    <Analytics />
                    <SpeedInsights />
                  </>
                )}
              </IconContext.Provider>
            </AppProvider>
          </I18nProvider>
        </BrowserRouter>
      </ErrorBoundary>
    </React.StrictMode>
  );
});
