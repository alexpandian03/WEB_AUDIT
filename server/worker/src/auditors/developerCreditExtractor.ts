export interface FooterLinkInfo {
  text: string;
  href: string;
  surroundingText: string;
}

export interface DeveloperCreditResult {
  developerName: string | null;
  developerUrl: string | null;
}

const CREDIT_PHRASE_REGEX =
  /\b(?:designed|developed|website|created|built|powered|site|maintained)\s+by\b[:\s-]*(.+)/i;

const GENERIC_PLATFORM_NAMES = [
  "wordpress",
  "shopify",
  "wix",
  "squarespace",
  "weebly",
  "webflow",
  "blogger",
  "joomla",
  "drupal",
  "ghost",
  "godaddy",
  "hostinger",
  "woocommerce",
] as const;

function isGenericPlatformName(name: string): boolean {
  const lower = name.toLowerCase();
  return GENERIC_PLATFORM_NAMES.some((platform) => lower.includes(platform));
}

function cleanDeveloperName(raw: string): string | null {
  const cut = raw.split(/[|\n•·]|(?:\s{2,})/)[0] ?? raw;
  const trimmed = cut.replace(/^[:\s-]+|[\s.,;:!?-]+$/g, "").trim();
  if (!trimmed || trimmed.length < 2 || trimmed.length > 80) {
    return null;
  }
  if (isGenericPlatformName(trimmed)) {
    return null;
  }
  return trimmed;
}

function isHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

/**
 * Extracts developer/agency credit from home page footer text and links.
 * Returns nulls if no credit is found or if the credit refers to a generic platform
 * (e.g. "Powered by WordPress"). Information only; never affects audit status.
 */
export function extractDeveloperCredit(
  footerText: string,
  footerLinks: FooterLinkInfo[] = []
): DeveloperCreditResult {
  // 1. Prefer link-backed credits in the footer
  for (const link of footerLinks) {
    const context = link.surroundingText || link.text;
    const match = context.match(CREDIT_PHRASE_REGEX);
    if (!match) continue;

    const afterPhrase = match[1] ?? "";
    const candidateFromLink = link.text.match(CREDIT_PHRASE_REGEX)?.[1] ?? link.text;
    const name =
      cleanDeveloperName(candidateFromLink) ?? cleanDeveloperName(afterPhrase);

    if (name) {
      return {
        developerName: name,
        developerUrl: isHttpUrl(link.href) ? link.href.trim() : null,
      };
    }
    // If the phrase matched a generic platform (e.g. "Powered by WordPress"), do not fall through
    if (isGenericPlatformName(candidateFromLink) || isGenericPlatformName(afterPhrase)) {
      return { developerName: null, developerUrl: null };
    }
  }

  // 2. Fallback to plain text in footer
  for (const line of footerText.split(/\r?\n|\|/)) {
    const match = line.match(CREDIT_PHRASE_REGEX);
    if (!match) continue;
    const name = cleanDeveloperName(match[1] ?? "");
    if (name) {
      return { developerName: name, developerUrl: null };
    }
  }

  return { developerName: null, developerUrl: null };
}
