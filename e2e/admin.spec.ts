import { expect, test } from "@playwright/test";
import { adminEmail } from "../playwright.config";
import { expectNoSidewaysScroll, giveOwnAddress, newEmail, signInToStart } from "./helpers";

giveOwnAddress();

test("is not found for anyone but an admin", async ({ page }) => {
  await signInToStart(page, newEmail());

  const response = await page.goto("/admin");

  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Admin" })).toHaveCount(0);
  await page.goto("/account");
  await expect(page.getByRole("link", { name: "Open the admin page" })).toHaveCount(0);
});

test("gives a person the paid plan by hand, then ends it", async ({ page, browser }, { project }) => {
  // The person, in their own browser.
  const person = await browser.newContext();
  const theirs = await person.newPage();
  await theirs.setExtraHTTPHeaders({ "x-forwarded-for": "10.200.1.1" });
  const email = newEmail();
  await signInToStart(theirs, email);

  await signInToStart(page, adminEmail(project.name), /\/(profile|applications)$/);
  await page.goto("/account");
  await page.getByRole("link", { name: "Open the admin page" }).click();
  await expect(page.getByRole("heading", { name: "Admin" })).toBeVisible();
  await expectNoSidewaysScroll(page);

  await page.getByLabel("Email contains").fill(email);
  await page.getByRole("button", { name: "Find" }).click();
  const row = page.getByRole("listitem").filter({ hasText: email });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("free plan");

  await row.getByLabel("Give the paid plan").selectOption("3");
  await row.getByRole("button", { name: `Give it to ${email}` }).click();
  await expect(row.getByRole("status").first()).toContainText(`Gave ${email} the paid plan for 3 months.`);
  await expect(row).toContainText("paid plan until");

  await theirs.goto("/upgrade");
  await expect(theirs.getByRole("heading", { name: "You have the paid plan" })).toBeVisible();

  await row.getByRole("button", { name: `End the plan given by hand to ${email}` }).click();
  await expect(row).toContainText("free plan");

  await theirs.goto("/upgrade");
  await expect(theirs.getByRole("heading", { name: "Get the paid plan" })).toBeVisible();
  await person.close();
});
