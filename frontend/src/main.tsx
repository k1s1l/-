import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { ApiError } from "./api";
import { Toasts } from "./components/ui";
import "./index.css";

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 10000, retry: (k, e) => k < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500) } } });
createRoot(document.getElementById("root")!).render(<StrictMode><QueryClientProvider client={qc}><BrowserRouter><Toasts><App /></Toasts></BrowserRouter></QueryClientProvider></StrictMode>);
