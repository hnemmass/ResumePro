import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { CONTACT_EMAIL, REFUND_DAYS, SELLER } from "@/lib/legal/seller";

/**
 * Paddle's website review checks that pricing, Terms, Refunds and Privacy can
 * be reached from the site, and that the Terms name the seller.
 */
const read = (...parts: string[]) => readFileSync(path.join(...parts), "utf8");

describe("the pages Paddle's review reads", () => {
  test.each([
    ["app", "page.tsx"],
    ["app", "sign-in", "page.tsx"],
    ["app", "privacy", "page.tsx"],
    ["components", "legal-page.tsx"],
  ])("%s/%s ends with the site footer", (...parts) => {
    expect(read(...parts)).toContain("<SiteFooter />");
  });

  test("the footer links to each page and to a contact address", () => {
    const footer = read("components", "site-footer.tsx");
    for (const href of ["/pricing", "/terms", "/refunds", "/privacy"]) {
      expect(footer).toContain(`"${href}"`);
    }
    expect(footer).toContain("mailto:${CONTACT_EMAIL}");
  });

  test("the terms name the seller and Paddle as Merchant of Record", () => {
    const terms = read("app", "terms", "page.tsx");
    expect(terms).toContain("SELLER.name");
    expect(terms).toContain("Paddle.com is the Merchant of Record for all our orders.");
    expect(SELLER.name).toBe("Hamza Nemmassi");
  });

  test("the refund window matches Billing Watchdog's", () => {
    expect(REFUND_DAYS).toBe(14);
    expect(CONTACT_EMAIL).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]+$/);
  });
});
