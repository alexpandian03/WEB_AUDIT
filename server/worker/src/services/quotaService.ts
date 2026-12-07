import { DiscoveryJobModel } from "@web-audit/shared/models";

const DEFAULT_MONTHLY_CAP = 6000;

export function getPlacesMonthlyCap(): number {
  const raw = process.env.PLACES_MONTHLY_REQUEST_CAP;
  if (!raw) return DEFAULT_MONTHLY_CAP;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_MONTHLY_CAP;
}

/**
 * Sums placesRequestsUsed from discovery_jobs for the current calendar month (UTC).
 */
export async function getMonthlyPlacesRequestsUsed(now: Date = new Date()): Promise<number> {
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
  const nextMonthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0)
  );

  const agg = await DiscoveryJobModel.aggregate<{ totalUsed: number }>([
    {
      $match: {
        startedAt: { $gte: monthStart, $lt: nextMonthStart },
      },
    },
    {
      $group: {
        _id: null,
        totalUsed: { $sum: "$placesRequestsUsed" },
      },
    },
  ]);

  return agg[0]?.totalUsed ?? 0;
}
