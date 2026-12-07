import "dotenv/config";
import { runKeysCheck } from "../services/keysCheckService.js";

async function main(): Promise<void> {
  const res = await runKeysCheck();
  if (!res.atlasReadWrite || !res.placesKey || !res.webRiskKey) {
    process.exit(1);
  }
}

main().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : "Unknown error during keys:check";
  console.error(`Keys check failed: ${msg}`);
  process.exit(1);
});
