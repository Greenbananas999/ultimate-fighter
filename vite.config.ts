import { defineConfig } from "vite";
import { aiApi } from "./server/plugin";

// The AI plugin only runs in `npm run dev`. A static build has no AI and hides the buttons.
export default defineConfig({
  plugins: [aiApi()],
});
