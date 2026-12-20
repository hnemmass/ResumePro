import { randomInt, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { SERVER_LOG } from "../playwright.config";

const LINK = /http:\/\/localhost:\d+\/sign-in\/confirm\?token=[\w-]+/g;

export const newEmail = () => `${randomUUID()}@example.test`;
const printedLinks = () => readFileSync(SERVER_LOG, "utf8").match(LINK) ?? [];

/** Gives each test its own address, so the rate limit does not carry over. */
export function giveOwnAddress() {
  test.beforeEach(async ({ page }) => {
    const ip = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;
    await page.setExtraHTTPHeaders({ "x-forwarded-for": ip });
  });
}

export async function askForLink(page: Page, email: string): Promise<string> {
  const before = printedLinks().length;
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Check your inbox");
  await expect.poll(() => printedLinks().length).toBeGreaterThan(before);
  return printedLinks().at(-1) as string;
}

/** Someone without a saved profile lands on it; everyone else on Applications. */
export async function signInToStart(
  page: Page,
  email: string,
  lands: RegExp = /\/profile$/,
): Promise<string> {
  const link = await askForLink(page, email);
  await page.goto(link);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(lands);
  return link;
}

/** Signs in and, for a new person, goes past the upload screen to the form. */
export async function signIn(page: Page, email: string, lands?: RegExp): Promise<string> {
  const link = await signInToStart(page, email, lands);
  if (!new URL(page.url()).pathname.startsWith("/profile")) return link;

  const typeIt = page.getByRole("button", { name: "I don't have a PDF, I'll type it" });
  // One of the two is on the page: waiting for either says which.
  await expect(typeIt.or(page.getByLabel("Full name"))).toBeVisible();
  if (await typeIt.isVisible()) await typeIt.click();
  await openSections(page);
  return link;
}

/** Opens every closed section of the profile form, so its fields can be reached. */
export async function openSections(page: Page) {
  const rows = page.locator("details:visible");
  await expect(rows).toHaveCount(6);
  for (const row of await rows.all()) {
    if ((await row.getAttribute("open")) === null) await row.locator("> summary").click();
  }
}

export async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}
