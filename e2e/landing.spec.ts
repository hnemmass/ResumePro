import { expect, test } from "@playwright/test";
import { expectNoSidewaysScroll, giveOwnAddress, newEmail, signIn } from "./helpers";

giveOwnAddress();

test("shows one job from match to PDF and leads to sign-in", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");

  await expect(main.getByRole("heading", { level: 1 })).toHaveText(
    "A resume for each job, built only from what you’ve done",
  );
  // Asked for on 2026-12-22: no stale notice, and no talk of AI.
  await expect(main).not.toContainText("aren't available yet");
  await expect(main).not.toContainText(/\bAI\b/);
  await expect(main.getByRole("region", { name: "How it works" }).getByRole("listitem")).toHaveCount(4);
  // What a visitor can't get for free is said where it comes up.
  await expect(main).toContainText("Suggested changes come with the paid plan.");

  // The match, in the app's own words and states.
  const match = main.getByRole("region", { name: "How Sam’s profile matches the post" });
  await expect(match).toContainText("75% match");
  await expect(match).toContainText("3 of 5 requirements met.");
  await expect(match.getByText("Missing", { exact: true })).toBeVisible();

  // Suggested changes, one of them flagged and rejected.
  const changes = main.getByRole("region", { name: "Suggested changes, each one checked" });
  await expect(changes.getByRole("listitem")).toHaveCount(4);
  await expect(changes).toContainText("Check this: Tracking risks isn’t in your profile.");

  // The page marks each accepted change where it falls.
  const sample = main.getByRole("figure", { name: /Sample resume/ });
  await expect(sample.locator("del").first()).toContainText("Removed:");
  await expect(sample.locator("ins")).toHaveCount(3);
  await expect(sample).toContainText("Coordinated weekly releases across three teams.");
  await expect(sample).not.toContainText("Tracked launch risks");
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
