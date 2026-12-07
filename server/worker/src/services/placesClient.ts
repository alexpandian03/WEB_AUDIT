const PLACES_TEXT_SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";
const PLACES_FIELD_MASK =
  "places.id,places.displayName,places.nationalPhoneNumber,places.formattedAddress,places.websiteUri,nextPageToken";
const PLACES_PAGE_SIZE = 20;
const MAX_PAGES_PER_QUERY = 3;
const MAX_RETRIES = 2;

export interface RawPlaceResult {
  id?: string;
  displayName?: { text?: string };
  nationalPhoneNumber?: string;
  formattedAddress?: string;
  websiteUri?: string;
}

export interface NormalizedPlace {
  placeId: string;
  name: string;
  phone: string | null;
  address: string | null;
  websiteUrl: string | null;
}

export interface PlacesQueryResult {
  places: NormalizedPlace[];
  requestsAttempted: number;
}

export class PlacesFatalError extends Error {
  public readonly requestsAttempted: number;
  public readonly statusCode?: number;

  constructor(message: string, requestsAttempted: number, statusCode?: number) {
    super(message);
    this.name = "PlacesFatalError";
    this.requestsAttempted = requestsAttempted;
    this.statusCode = statusCode;
  }
}

export class PlacesRetryExhaustedError extends Error {
  public readonly requestsAttempted: number;

  constructor(message: string, requestsAttempted: number) {
    super(message);
    this.name = "PlacesRetryExhaustedError";
    this.requestsAttempted = requestsAttempted;
  }
}

export interface PlacesClientOptions {
  apiKey?: string;
  timeoutMs?: number;
  requestDelayMs?: number;
  fetchFn?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parsePositiveInt(envVal: string | undefined, fallback: number): number {
  if (!envVal) return fallback;
  const parsed = Number(envVal);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

function normalizePlace(raw: RawPlaceResult): NormalizedPlace | null {
  const placeId = raw.id?.trim();
  const name = raw.displayName?.text?.trim();
  if (!placeId || !name) {
    return null;
  }
  const websiteUrl = raw.websiteUri?.trim() || null;
  return {
    placeId,
    name,
    phone: raw.nationalPhoneNumber?.trim() || null,
    address: raw.formattedAddress?.trim() || null,
    websiteUrl,
  };
}

export function buildPlacesQuery(category: string, subArea: string, district: string): string {
  return `${category} in ${subArea}, ${district}, Tamil Nadu`;
}

/**
 * Searches Google Places API (New) Text Search for a single query,
 * following nextPageToken up to MAX_PAGES_PER_QUERY within remainingBudget.
 */
export async function searchPlacesText(
  textQuery: string,
  remainingBudget: number,
  options: PlacesClientOptions = {}
): Promise<PlacesQueryResult> {
  const apiKey = options.apiKey ?? process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) {
    throw new PlacesFatalError("GOOGLE_PLACES_API_KEY environment variable is required.", 0);
  }

  const timeoutMs =
    options.timeoutMs ?? parsePositiveInt(process.env.PLACES_TIMEOUT_MS, 10000);
  const requestDelayMs =
    options.requestDelayMs ?? parsePositiveInt(process.env.PLACES_REQUEST_DELAY_MS, 200);
  const fetchFn = options.fetchFn ?? fetch;
  const sleepFn = options.sleepFn ?? defaultSleep;

  const places: NormalizedPlace[] = [];
  let requestsAttempted = 0;
  let pageToken: string | undefined;

  for (let page = 0; page < MAX_PAGES_PER_QUERY; page++) {
    if (requestsAttempted >= remainingBudget) {
      break;
    }

    if (page > 0 && requestDelayMs > 0) {
      await sleepFn(requestDelayMs);
    }

    const body: Record<string, unknown> = {
      textQuery,
      pageSize: PLACES_PAGE_SIZE,
    };
    if (pageToken) {
      body.pageToken = pageToken;
    }

    let pageData: { places?: RawPlaceResult[]; nextPageToken?: string } | null = null;
    let lastError: string = "Unknown Places API error";

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      if (requestsAttempted >= remainingBudget) {
        return { places, requestsAttempted };
      }

      if (attempt > 0) {
        await sleepFn(requestDelayMs * Math.pow(2, attempt));
      }

      requestsAttempted += 1;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetchFn(PLACES_TEXT_SEARCH_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": PLACES_FIELD_MASK,
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        clearTimeout(timer);

        if (response.status === 403) {
          throw new PlacesFatalError(
            "Google Places API returned 403 (check API key, billing, or Places API enablement).",
            requestsAttempted,
            403
          );
        }

        if (response.status === 429 || response.status >= 500) {
          lastError = `Google Places API returned HTTP ${response.status}.`;
          continue;
        }

        if (!response.ok) {
          throw new PlacesFatalError(
            `Google Places API returned HTTP ${response.status}.`,
            requestsAttempted,
            response.status
          );
        }

        pageData = (await response.json()) as {
          places?: RawPlaceResult[];
          nextPageToken?: string;
        };
        break;
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof PlacesFatalError) {
          throw err;
        }
        const isAbort = err instanceof Error && err.name === "AbortError";
        lastError = isAbort
          ? `Google Places API request timed out after ${timeoutMs}ms.`
          : "Network error while calling Google Places API.";
      }
    }

    if (!pageData) {
      throw new PlacesRetryExhaustedError(lastError, requestsAttempted);
    }

    for (const raw of pageData.places ?? []) {
      const normalized = normalizePlace(raw);
      if (normalized) {
        places.push(normalized);
      }
    }

    if (!pageData.nextPageToken) {
      break;
    }
    pageToken = pageData.nextPageToken;
  }

  return { places, requestsAttempted };
}
