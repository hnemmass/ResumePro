import { expect, test } from "@playwright/test";
import { expectNoSidewaysScroll, giveOwnAddress, newEmail, signIn } from "./helpers";

giveOwnAddress();

test("shows a marked sample change and leads to sign-in", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");

  await expect(main.getByRole("heading", { level: 1 })).toHaveText(
    "See every change before it goes on your resume",
  );
  // The page must not promise what a visitor cannot use yet.
  await expect(main).toContainText("Suggested changes aren't available yet. Job analysis is.");

  const sample = main.getByRole("figure", { name: "Sample resume" });
  await expect(sample.locator("del")).toContainText("Ran weekly releases for three teams.");
  await expect(sample.locator("ins")).toContainText(
    "Coordinated weekly releases for three teams.",
  );
  // The numbered mark on the page has its note: what changed, why, and from where.
  await expect(sample).toContainText("Change 1");
  await expect(sample).toContainText("Why: the post asks for release coordination.");
  // Heard by a screen reader, which may not announce the marks.
  await expect(sample.locator("del")).toContainText("Removed:");
  await expect(sample.locator("ins")).toContainText("Added:");
  await expect(sample).toContainText("From your profile:");
  await expectNoSidewaysScroll(page);

  await main.getByRole("link", { name: "Try it free" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("has the name linking home and a way to sign in at the top", async ({ page }) => {
  await page.goto("/");
  const header = page.getByRole("banner");

  await expect(header.getByRole("link", { name: "ResumePro" })).toHaveAttribute("href", "/");
  await header.getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("takes a signed-in person to their applications from the name", async ({ page }) => {
  await signIn(page, newEmail());

  await expect(page.getByRole("banner").getByRole("link", { name: "ResumePro" })).toHaveAttribute(
    "href",
    "/applications",
  );
});
