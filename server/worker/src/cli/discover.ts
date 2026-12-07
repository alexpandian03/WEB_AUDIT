import "dotenv/config";
import { connectWorkerDatabase, disconnectWorkerDatabase } from "../db/connect.js";
import { discoverCompanies } from "../services/discoverService.js";

interface ParsedDiscoverArgs {
  districtName: string;
  categoryName: string;
  subArea?: string;
  maxRequests?: number;
  dryRun: boolean;
}

function parseArgs(argv: string[]): ParsedDiscoverArgs {
  let districtName: string | undefined;
  let categoryName: string | undefined;
  let subArea: string | undefined;
  let maxRequests: number | undefined;
  let dryRun = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--district") {
      districtName = argv[++i];
    } else if (arg === "--category") {
      categoryName = argv[++i];
    } else if (arg === "--sub-area") {
      subArea = argv[++i];
    } else if (arg === "--max-requests") {
      const val = Number(argv[++i]);
      if (!Number.isInteger(val) || val <= 0) {
        throw new Error("--max-requests must be a positive integer.");
      }
      maxRequests = val;
    } else if (arg === "--dry-run") {
      dryRun = true;
    }
  }

  if (!districtName || !categoryName) {
    throw new Error(
      'Usage: npm run discover -- --district "<name>" --category "<name>" [--sub-area "<name>"] [--max-requests <n>] [--dry-run]'
    );
  }

  return { districtName, categoryName, subArea, maxRequests, dryRun };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  await connectWorkerDatabase();
  try {
    await discoverCompanies(args);
  } finally {
    await disconnectWorkerDatabase();
  }
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : "Unknown error during discovery";
  console.error(`Discovery failed: ${message}`);
  process.exit(1);
});
