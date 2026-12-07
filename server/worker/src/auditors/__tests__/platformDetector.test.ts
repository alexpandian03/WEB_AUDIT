import { describe, expect, it } from "vitest";
import { detectGenericPlatform } from "../platformDetector.js";

describe("platformDetector", () => {
  it("detects WordPress from meta generator or /wp-content/ asset paths", () => {
    expect(detectGenericPlatform({ metaGenerator: "WordPress 6.6" })).toEqual({
      platform: "WordPress",
      isGenericPlatform: true,
    });
    expect(
      detectGenericPlatform({ assetUrls: ["https://site.example/wp-content/themes/a.css"] })
    ).toEqual({
      platform: "WordPress",
      isGenericPlatform: true,
    });
  });

  it("detects Shopify, Wix, Squarespace, and Webflow from assets or headers", () => {
    expect(
      detectGenericPlatform({ assetUrls: ["https://cdn.shopify.com/s/files/app.js"] })
    ).toEqual({ platform: "Shopify", isGenericPlatform: true });

    expect(
      detectGenericPlatform({ assetUrls: ["https://static.wixstatic.com/media/1.png"] })
    ).toEqual({ platform: "Wix", isGenericPlatform: true });

    expect(
      detectGenericPlatform({ headers: { "x-shopify-stage": "production" } })
    ).toEqual({ platform: "Shopify", isGenericPlatform: true });

    expect(
      detectGenericPlatform({ metaGenerator: "Squarespace" })
    ).toEqual({ platform: "Squarespace", isGenericPlatform: true });
  });

  it("returns null / false for custom websites", () => {
    expect(
      detectGenericPlatform({
        metaGenerator: null,
        headers: { server: "nginx" },
        assetUrls: ["https://custom.example/assets/app.js"],
      })
    ).toEqual({ platform: null, isGenericPlatform: false });
  });
});
