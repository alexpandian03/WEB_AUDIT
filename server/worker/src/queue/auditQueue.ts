import { CompanyModel, type CompanyDoc } from "@web-audit/shared/models";

const STALE_CLAIM_MS = 10 * 60 * 1000;
const MAX_AUDIT_ATTEMPTS = 3;
const DEFAULT_AUDIT_CONCURRENCY = 8;

export interface AuditQueueOptions {
  concurrency?: number;
  limit?: number;
  staleClaimMs?: number;
  nowFn?: () => Date;
}

/**
 * Atomically claims one pending_audit company (or releases a stale claim > 10 minutes).
 */
export async function claimNextPendingCompany(
  staleClaimMs: number = STALE_CLAIM_MS,
  now: Date = new Date()
): Promise<CompanyDoc | null> {
  const staleCutoff = new Date(now.getTime() - staleClaimMs);

  return CompanyModel.findOneAndUpdate(
    {
      status: "pending_audit",
      auditAttempts: { $lt: MAX_AUDIT_ATTEMPTS },
      $or: [{ claimedAt: null }, { claimedAt: { $lt: staleCutoff } }],
    },
    {
      $set: { claimedAt: now },
      $inc: { auditAttempts: 1 },
    },
    {
      new: true,
      sort: { updatedAt: 1, _id: 1 },
    }
  ).lean<CompanyDoc | null>();
}

/**
 * Releases a claimed company on error, or marks it audit_failed after 3 attempts.
 */
export async function releaseOrFailAuditClaim(
  companyId: CompanyDoc["_id"],
  auditAttempts: number
): Promise<void> {
  if (auditAttempts >= MAX_AUDIT_ATTEMPTS) {
    await CompanyModel.updateOne(
      { _id: companyId },
      { $set: { status: "audit_failed", claimedAt: null } }
    );
    return;
  }

  await CompanyModel.updateOne({ _id: companyId }, { $set: { claimedAt: null } });
}

export interface AuditQueueSummary {
  processed: number;
  succeeded: number;
  failed: number;
}

/**
 * Runs up to configured concurrency (default 8) workers pulling from MongoDB.
 */
export async function runAuditQueue(
  processor: (company: CompanyDoc) => Promise<void>,
  options: AuditQueueOptions = {}
): Promise<AuditQueueSummary> {
  const envConcurrency = Number(process.env.AUDIT_CONCURRENCY) || DEFAULT_AUDIT_CONCURRENCY;
  const concurrency = Math.max(1, Math.min(options.concurrency ?? envConcurrency, 8));
  const staleClaimMs = options.staleClaimMs ?? STALE_CLAIM_MS;
  const nowFn = options.nowFn ?? (() => new Date());

  let claimedCount = 0;
  let succeeded = 0;
  let failed = 0;

  const claimNextWithLimit = async (): Promise<CompanyDoc | null> => {
    if (options.limit !== undefined && claimedCount >= options.limit) {
      return null;
    }
    claimedCount += 1;
    const claimed = await claimNextPendingCompany(staleClaimMs, nowFn());
    if (!claimed) {
      claimedCount -= 1;
    }
    return claimed;
  };

  const workerLoop = async (): Promise<void> => {
    while (true) {
      const company = await claimNextWithLimit();
      if (!company) {
        return;
      }
      try {
        await processor(company);
        succeeded += 1;
      } catch {
        failed += 1;
        await releaseOrFailAuditClaim(company._id, company.auditAttempts);
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => workerLoop()));

  return {
    processed: succeeded + failed,
    succeeded,
    failed,
  };
}
