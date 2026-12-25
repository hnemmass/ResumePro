import { expect, test } from "@playwright/test";

/** What Paddle's website review looks for, one click from every public page. */
const PAGES = [
  { href: "/pricing", heading: "Pricing" },
  { href: "/terms", heading: "Terms" },
  { href: "/refunds", heading: "Refunds" },
  { href: "/privacy", heading: "Privacy" },
] as const;

test("every public page links to pricing, the policies and a contact", async ({ page }) => {
  for (const start of ["/", "/sign-in", ...PAGES.map(({ href }) => href)]) {
    await page.goto(start);
    const footer = page.getByRole("navigation", { name: "Site" });
    for (const { href, heading } of PAGES) {
      await expect(footer.getByRole("link", { name: heading, exact: true })).toHaveAttribute(
        "href",
        href,
      );
    }
    await expect(footer.getByRole("link", { name: "Contact" })).toHaveAttribute(
      "href",
      "mailto:resumepro_services@outlook.com",
    );
  }

  for (const { href, heading } of PAGES) {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: heading, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
  }
});

test("pricing shows both plans and the free analysis without signing in", async ({ page }) => {
  await page.goto("/pricing");
  const main = page.getByRole("main");

  await expect(main).toContainText("1 month");
  await expect(main).toContainText("$12");
  await expect(main).toContainText("3 months");
  await expect(main).toContainText("$29");
  await expect(main).toContainText("One job analysis");
  await main.getByRole("link", { name: "Try it free" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("the terms name the seller and Paddle as Merchant of Record", async ({ page }) => {
  await page.goto("/terms");
  const main = page.getByRole("main");

  await expect(main).toContainText("Hamza Nemmassi");
  await expect(main).toContainText("Paddle.com is the Merchant of Record for all our orders.");
  await expect(main.getByRole("link", { name: "refund policy" })).toHaveAttribute("href", "/refunds");
});

test("the refund policy gives a full refund within 14 days", async ({ page }) => {
  await page.goto("/refunds");
  await expect(page.getByRole("heading", { level: 2, name: "Full refund within 14 days" })).toBeVisible();
});
