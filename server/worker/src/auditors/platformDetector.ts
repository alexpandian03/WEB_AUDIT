export interface PlatformDetectionInput {
  metaGenerator?: string | null;
  headers?: Record<string, string>;
  assetUrls?: string[];
  footerText?: string;
}

export interface PlatformDetectionResult {
  platform: string | null;
  isGenericPlatform: boolean;
}

interface PlatformRule {
  name: string;
  patterns: RegExp[];
  headerKeys?: string[];
}

const PLATFORM_RULES: readonly PlatformRule[] = [
  {
    name: "WordPress",
    patterns: [/wordpress/i, /\/wp-content\//i, /\/wp-includes\//i],
  },
  {
    name: "Shopify",
    patterns: [/shopify/i, /cdn\.shopify\.com/i, /myshopify\.com/i],
    headerKeys: ["x-shopify-stage", "x-shopid"],
  },
  {
    name: "Wix",
    patterns: [/wix\.com/i, /static\.wixstatic\.com/i, /wixstatic/i],
    headerKeys: ["x-wix-request-id", "x-wix-renderer-server"],
  },
  {
    name: "Squarespace",
    patterns: [/squarespace/i, /static1\.squarespace\.com/i],
  },
  {
    name: "Webflow",
    patterns: [/webflow/i, /website-files\.com/i],
  },
  {
    name: "Weebly",
    patterns: [/weebly/i, /editmysite\.com/i],
  },
  {
    name: "Blogger",
    patterns: [/blogger/i, /blogspot\.com/i],
  },
  {
    name: "Joomla",
    patterns: [/joomla/i],
  },
  {
    name: "Drupal",
    patterns: [/drupal/i],
    headerKeys: ["x-drupal-cache", "x-drupal-dynamic-cache"],
  },
  {
    name: "Ghost",
    patterns: [/ghost/i],
    headerKeys: ["x-ghost-cache"],
  },
  {
    name: "GoDaddy Website Builder",
    patterns: [/godaddy/i, /wsimg\.com/i],
  },
];

/**
 * Detects common generic website builders from meta generator, headers, asset URLs,
 * and footer text. Information only; never affects audit status.
 */
export function detectGenericPlatform(input: PlatformDetectionInput): PlatformDetectionResult {
  const lowerHeaders = Object.fromEntries(
    Object.entries(input.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v.toLowerCase()])
  );

  const combinedText = [
    input.metaGenerator ?? "",
    input.footerText ?? "",
    ...(input.assetUrls ?? []),
    lowerHeaders["x-powered-by"] ?? "",
    lowerHeaders.server ?? "",
  ].join("\n");

  for (const rule of PLATFORM_RULES) {
    if (rule.headerKeys?.some((key) => key in lowerHeaders)) {
      return { platform: rule.name, isGenericPlatform: true };
    }
    if (rule.patterns.some((pattern) => pattern.test(combinedText))) {
      return { platform: rule.name, isGenericPlatform: true };
    }
  }

  return { platform: null, isGenericPlatform: false };
}
