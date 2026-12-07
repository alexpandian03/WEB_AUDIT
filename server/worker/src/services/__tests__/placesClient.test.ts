import { describe, expect, it, vi } from "vitest";
import {
  PlacesFatalError,
  PlacesRetryExhaustedError,
  searchPlacesText,
} from "../placesClient.js";

const FAKE_KEY = "AIzaSy_SECRET_TEST_KEY_DO_NOT_LOG";
const noSleep = async () => undefined;

function makeResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("placesClient (mocked fetch)", () => {
  it("follows nextPageToken across multiple pages with exact field mask and API key header", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        makeResponse(200, {
          places: [
            {
              id: "p1",
              displayName: { text: "Clinic One" },
              nationalPhoneNumber: "0431 111111",
              formattedAddress: "1 Main St",
              websiteUri: "https://clinic1.example",
            },
          ],
          nextPageToken: "tok_2",
        })
      )
      .mockResolvedValueOnce(
        makeResponse(200, {
          places: [
            {
              id: "p2",
              displayName: { text: "Clinic Two" },
            },
          ],
        })
      );

    const res = await searchPlacesText("Dental clinics in Srirangam, Tiruchirappalli, Tamil Nadu", 5, {
      apiKey: FAKE_KEY,
      fetchFn: fetchMock,
      sleepFn: noSleep,
    });

    expect(res.requestsAttempted).toBe(2);
    expect(res.places).toHaveLength(2);
    expect(res.places[0]).toEqual({
      placeId: "p1",
      name: "Clinic One",
      phone: "0431 111111",
      address: "1 Main St",
      websiteUrl: "https://clinic1.example",
    });
    expect(res.places[1]?.websiteUrl).toBeNull();

    const firstInit = fetchMock.mock.calls[0]?.[1];
    const headers = firstInit?.headers as Record<string, string>;
    expect(headers["X-Goog-Api-Key"]).toBe(FAKE_KEY);
    expect(headers["X-Goog-FieldMask"]).toBe(
      "places.id,places.displayName,places.nationalPhoneNumber,places.formattedAddress,places.websiteUri,nextPageToken"
    );
    const secondBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(secondBody.pageToken).toBe("tok_2");
    expect(secondBody.pageSize).toBe(20);
  });

  it("retries 429 then succeeds and counts every attempted request", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(makeResponse(429, { error: "rate limit" }))
      .mockResolvedValueOnce(
        makeResponse(200, {
          places: [{ id: "p1", displayName: { text: "Clinic One" } }],
        })
      );

    const res = await searchPlacesText("query", 5, {
      apiKey: FAKE_KEY,
      fetchFn: fetchMock,
      sleepFn: noSleep,
    });

    expect(res.requestsAttempted).toBe(2);
    expect(res.places).toHaveLength(1);
  });

  it("stops immediately on 403 without retrying and never leaks API key", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(makeResponse(403, { error: "billing disabled" }));

    try {
      await searchPlacesText("query", 5, {
        apiKey: FAKE_KEY,
        fetchFn: fetchMock,
        sleepFn: noSleep,
      });
      expect.unreachable("Expected PlacesFatalError");
    } catch (err) {
      expect(err).toBeInstanceOf(PlacesFatalError);
      const fatal = err as PlacesFatalError;
      expect(fatal.statusCode).toBe(403);
      expect(fatal.requestsAttempted).toBe(1);
      expect(fatal.message).not.toContain(FAKE_KEY);
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries timeouts (AbortError) up to 2 times then throws without leaking API key", async () => {
    const abortErr = new Error("Aborted");
    abortErr.name = "AbortError";

    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(abortErr);

    try {
      await searchPlacesText("query", 10, {
        apiKey: FAKE_KEY,
        timeoutMs: 50,
        fetchFn: fetchMock,
        sleepFn: noSleep,
      });
      expect.unreachable("Expected PlacesRetryExhaustedError");
    } catch (err) {
      expect(err).toBeInstanceOf(PlacesRetryExhaustedError);
      const retryErr = err as PlacesRetryExhaustedError;
      expect(retryErr.requestsAttempted).toBe(3);
      expect(retryErr.message).toContain("timed out");
      expect(retryErr.message).not.toContain(FAKE_KEY);
    }
  });
});
