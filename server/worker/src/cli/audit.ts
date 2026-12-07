import "dotenv/config";
import { connectWorkerDatabase, disconnectWorkerDatabase } from "../db/connect.js";
import { runPendingAudits } from "../services/auditService.js";

function parseAuditArgs(argv: string[]): { pending: boolean; limit?: number } {
  let pending = false;
  let limit: number | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--pending") {
      pending = true;
    } else if (arg === "--limit") {
      const val = Number(argv[++i]);
      if (!Number.isInteger(val) || val <= 0) {
        throw new Error("--limit must be a positive integer.");
      }
      limit = val;
    }
  }

  if (!pending) {
    throw new Error("Usage: npm run audit -- --pending [--limit <n>]");
  }

  return { pending, limit };
}

async function main(): Promise<void> {
  const args = parseAuditArgs(process.argv.slice(2));
  await connectWorkerDatabase();
  try {
    const summary = await runPendingAudits({ limit: args.limit });
    console.log(
      `Audit run complete: processed=${summary.processed}, succeeded=${summary.succeeded}, failed=${summary.failed}`
    );
  } finally {
    await disconnectWorkerDatabase();
  }
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : "Unknown error during audit";
  console.error(`Audit failed: ${message}`);
  process.exit(1);
});
