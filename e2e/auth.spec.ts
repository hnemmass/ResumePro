import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { SERVER_LOG } from "../playwright.config";
import {
  askForLink,
  expectNoSidewaysScroll,
  newEmail,
  signIn,
  giveOwnAddress,
} from "./helpers";

giveOwnAddress();

test("signs up, signs out, signs back in and deletes the account", async ({
  page,
}) => {
  const email = newEmail();

  await signIn(page, email);
  // A new user starts on the profile.
  await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.getByLabel("Full name").fill("Sam Rivera");
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Saved");

  await page.getByRole("link", { name: "Applications" }).click();
  await expect(page.getByRole("heading", { name: "Applications" })).toBeVisible();
  await expect(page.getByText("No applications yet")).toBeVisible();
  // The profile is kept alive behind this page, with the same address on it.
  await expect(page.getByText(email).filter({ visible: true })).toBeVisible();
  await expectNoSidewaysScroll(page);

  await page.getByRole("link", { name: "Account" }).click();
  await expect(page.getByText(`${email}, free plan`)).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Account" })).toHaveAttribute("aria-current", "page");
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto("/applications");
  await expect(page).toHaveURL(/\/sign-in$/);

  await signIn(page, email, /\/applications$/);
  await page.goto("/account");
  // Deleting is behind its own heading, so signing out stays the one action.
  await page.getByText("Delete account and data").click();
  const remove = page.getByRole("button", { name: "Delete everything" });
  await expect(remove).toBeDisabled();
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await remove.click();

  await expect(page).toHaveURL(/\/sign-in\?deleted=1$/);
  await expect(page.getByText("Your account was deleted.")).toBeVisible();
  expect(await page.context().cookies()).toEqual([]);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("renders the confirm page without a prerender error", async ({ page }) => {
  await signIn(page, newEmail());

  // Next only reports it in the dev server's log: the page still works.
  expect(readFileSync(SERVER_LOG, "utf8")).not.toContain(
    'Route "/sign-in/confirm": Next.js encountered',
  );
});

test("opening the emailed link does not sign in by itself", async ({ page }) => {
  const link = await askForLink(page, newEmail());
  const token = new URL(link).searchParams.get("token");

  await page.goto(`/api/auth/magic-link/verify?token=${token}&callbackURL=/`);

  await expect(page).toHaveURL(/\/sign-in\/confirm\?token=/);
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.goto("/applications");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("names the account a link signs into", async ({ page }) => {
  const email = newEmail();

  await page.goto(await askForLink(page, email));

  await expect(page.getByRole("main")).toContainText(`Sign in as ${email}`);
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  await expectNoSidewaysScroll(page);
});

test("warns before replacing the signed-in account", async ({ page }) => {
  const first = newEmail();
  const second = newEmail();
  await signIn(page, first);
  await page.context().clearCookies();
  const link = await askForLink(page, second);
  await signIn(page, first);

  await page.goto(link);

  await expect(page.getByRole("main")).toContainText(`Sign in as ${second}`);
  await expect(page.getByRole("main").getByRole("alert")).toContainText(first);
});

test("does not warn about a link for the signed-in account", async ({
  page,
}) => {
  const email = newEmail();
  await signIn(page, email);
  await page.context().clearCookies();
  // Same account, typed with different capitals.
  const link = await askForLink(page, email.toUpperCase().replace(".TEST", ".test"));
  await signIn(page, email);

  await page.goto(link);

  await expect(page.getByRole("main")).toContainText("Sign in as");
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});

test("offers a new link when the old one is used", async ({ page }) => {
  const link = await signIn(page, newEmail());
  await page.context().clearCookies();

  await page.goto(link);

  await expect(page).toHaveURL(/\/sign-in\?error=INVALID_TOKEN$/);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Send a new one");
  await expect(page.getByRole("button", { name: "Email me a link" })).toBeVisible();
  await expectNoSidewaysScroll(page);
});

const emailButton = (page: Page) =>
  page.getByRole("button", { name: "Email me a link" });

test("lets the address be corrected after sending", async ({ page }) => {
  await askForLink(page, newEmail());

  await page.getByRole("button", { name: "Use a different email" }).click();

  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(emailButton(page)).toBeEnabled();
});

for (const [status, message] of [
  [429, "Too many tries"],
  [500, "couldn't send the email"],
] as const) {
  test(`explains a ${status} when asking for a link`, async ({ page }) => {
    await page.route("**/api/auth/sign-in/magic-link", (route) =>
      route.fulfill({ status, json: {} }),
    );
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(newEmail());

    await emailButton(page).click();

    await expect(page.getByRole("main").getByRole("alert")).toContainText(message);
    await expect(emailButton(page)).toBeEnabled();
  });
}

test("blocks a second press of the confirm button", async ({ page }) => {
  await page.goto(await askForLink(page, newEmail()));
  const button = page.getByRole("button", { name: /Sign(ing)? in/ });
  await expect(button).toBeEnabled();
  // Holds the page still after the first press; runs after React's handler.
  await page.evaluate(() =>
    window.addEventListener("submit", (event) => event.preventDefault()),
  );

  await button.click();

  await expect(button).toBeDisabled();
  await expect(button).toHaveText("Signing in");
});

test("forgets a typed DELETE after leaving the screen", async ({ page }) => {
  await signIn(page, newEmail());
  await page.getByRole("link", { name: "Account" }).click();
  await page.getByText("Delete account and data").click();
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");

  await page.getByRole("link", { name: "Profile" }).click();
  // Account has a link to itself now, so wait for Profile before going back.
  await expect(page).toHaveURL(/\/profile$/);
  await page.getByRole("link", { name: "Account" }).click();

  await expect(page.getByLabel("Type DELETE to confirm")).toHaveValue("");
  await expect(
    page.getByRole("button", { name: "Delete everything" }),
  ).toBeDisabled();
});

test("cannot send the sign-in form before its scripts load", async ({ page }) => {
  // A submit now would reload the page and put the address in the URL.
  await page.route("**/_next/**/*.js*", (route) => route.abort());

  await page.goto("/sign-in");

  await expect(emailButton(page)).toBeDisabled();
});
