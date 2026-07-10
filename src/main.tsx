import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { installLogBuffer } from "@/lib/runtime/logBuffer";
import { installNetworkBuffer } from "@/lib/runtime/networkBuffer";

installLogBuffer();
installNetworkBuffer();

createRoot(document.getElementById("root")!).render(<App />);
