import "dotenv/config";
import { pathToFileURL } from "node:url";
import { createApp } from "./app.js";

const app = createApp();

// Start local HTTP server only when executed directly (not when imported by Vercel)
const isDirectRun =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const port = Number(process.env.PORT) || 3001;
  app.listen(port, () => {
    console.log(`API server listening on http://localhost:${port}`);
  });
}

export default app;
