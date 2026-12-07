import "dotenv/config";
import { syncBlocklists } from "../services/blocklistSync.js";

async function main(): Promise<void> {
  const result = await syncBlocklists();
  console.log(
    `Blocklist sync complete: entries=${result.entryCount}, feedsSucceeded=${result.feedsSucceeded}, ` +
      `feedsFailed=${result.feedsFailed}, usedFallbackCache=${result.usedFallbackCache}`
  );
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : "Unknown error during blocklist sync";
  console.error(`Blocklist sync failed: ${message}`);
  process.exit(1);
});
