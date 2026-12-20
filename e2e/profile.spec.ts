import { expect, type Locator, type Page, test } from "@playwright/test";
import { expectNoSidewaysScroll, newEmail, openSections, signIn, giveOwnAddress } from "./helpers";

giveOwnAddress();

const saveStatus = (page: Page) => page.getByRole("main").getByRole("status");
const fullName = (page: Page) => page.getByLabel("Full name");
const bullet = (page: Page, number: number) =>
  page.getByRole("textbox", { name: `Bullet ${number}` });

test("keeps everything typed after a reload", async ({ page }) => {
  await signIn(page, newEmail());

  await fullName(page).fill("Sam Rivera");
  await page.getByLabel("Email", { exact: true }).fill("sam@example.test");
  await page.getByLabel("Phone").fill("555 0100");
  await page.getByLabel("Location").fill("Leeds");
  await page.getByLabel("Links, one per line").fill("a.example\nb.example");
  await page.getByLabel("Summary").fill("Operations coordinator.");
  await page.getByRole("button", { name: "Add experience" }).click();
  await page.getByLabel("Job title").fill("Coordinator");
  await page.getByLabel("Company").fill("Northwind");
  await page.getByLabel("Start month").selectOption("03");
  await page.getByLabel("Start year").fill("2021");
  await page.getByLabel("I work here now").check();
  await page.getByRole("button", { name: "Add bullet" }).click();
  await bullet(page, 1).fill("Ran weekly releases.");
  await expect(saveStatus(page)).toHaveText("Saved");
  await expectNoSidewaysScroll(page);

  await page.reload();

  await openSections(page);

  await expect(fullName(page)).toHaveValue("Sam Rivera");
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("sam@example.test");
  await expect(page.getByLabel("Phone")).toHaveValue("555 0100");
  await expect(page.getByLabel("Location")).toHaveValue("Leeds");
  await expect(page.getByLabel("Links, one per line")).toHaveValue("a.example\nb.example");
  await expect(page.getByLabel("Summary")).toHaveValue("Operations coordinator.");
  // The preview shows the same words, so look on the job's card.
  await expect(page.getByRole("group", { name: "Job 1" })).toContainText(
    "Coordinator, Northwind",
  );
  await page.getByRole("button", { name: "Edit Coordinator" }).click();
  await expect(page.getByLabel("Start month")).toHaveValue("03");
  await expect(page.getByLabel("Start year")).toHaveValue("2021");
  await expect(page.getByLabel("I work here now")).toBeChecked();
  await expect(bullet(page, 1)).toHaveValue("Ran weekly releases.");
});

/** Presses Tab until the control has focus. */
async function tabTo(page: Page, target: Locator) {
  for (let presses = 0; presses < 60; presses += 1) {
    if (await target.evaluate((node) => node === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  await expect(target).toBeFocused();
}

test("can be filled in with the keyboard alone", async ({ page }) => {
  await signIn(page, newEmail());
  await expect(fullName(page)).toBeEnabled();

  await tabTo(page, fullName(page));
  await page.keyboard.type("Sam Rivera");
  const add = page.getByRole("button", { name: "Add experience" });
  await tabTo(page, add);
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Job title")).toBeFocused();
  await page.keyboard.type("Coordinator");
  await tabTo(page, page.getByRole("button", { name: "Add bullet" }));
  await page.keyboard.press("Enter");
  await expect(bullet(page, 1)).toBeFocused();
  await page.keyboard.type("Ran weekly releases.");
  await expect(saveStatus(page)).toHaveText("Saved");

  await tabTo(page, page.getByRole("button", { name: "Remove job" }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Keep" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");

  await expect(page.getByLabel("Job title")).toHaveCount(0);
  await expect(add).toBeFocused();
  await expect(saveStatus(page)).toHaveText("Saved");
});

test("reorders jobs and bullets", async ({ page }) => {
  await signIn(page, newEmail());
  const add = page.getByRole("button", { name: "Add experience" });
  await add.click();
  await page.getByLabel("Job title").fill("First");
  await page.getByRole("button", { name: "Done" }).click();
  await add.click();
  await page.getByLabel("Job title").fill("Second");
  await page.getByRole("button", { name: "Add bullet" }).click();
  await bullet(page, 1).fill("one");
  await page.getByRole("button", { name: "Add bullet" }).click();
  await bullet(page, 2).fill("two");

  await page.getByRole("button", { name: "Move bullet 2 up" }).click();
  await page.getByRole("button", { name: "Move Second up" }).click();
  await expect(saveStatus(page)).toHaveText("Saved");
  await page.reload();
  await openSections(page);

  const first = page.getByRole("group", { name: "Job 1" });
  await expect(first).toContainText("Second");
  await first.getByRole("button", { name: "Edit Second" }).click();
  await expect(bullet(page, 1)).toHaveValue("two");
});

test("saves what was typed just before leaving the screen", async ({ page }) => {
  await signIn(page, newEmail());

  await fullName(page).fill("Sam Rivera");
  await page.getByRole("link", { name: "Account" }).click();
  await expect(page.getByRole("heading", { name: "Account", exact: true })).toBeVisible();
  // Applications sends people back here until a profile is saved.
  await expect(async () => {
    await page.getByRole("link", { name: "Applications" }).click();
    await expect(page).toHaveURL(/\/applications$/, { timeout: 2_000 });
  }).toPass();
  await page.getByRole("link", { name: "Profile" }).click();
  await openSections(page);

  await expect(fullName(page)).toHaveValue("Sam Rivera");
});

test("keeps the text when saving fails, and saves on retry", async ({ page }) => {
  await signIn(page, newEmail());
  await expect(fullName(page)).toBeEnabled();
  await page.route("**/profile", (route) =>
    route.request().method() === "POST" ? route.abort() : route.fallback(),
  );

  await fullName(page).fill("Sam Rivera");
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toContainText("couldn't save");
  await expect(fullName(page)).toHaveValue("Sam Rivera");
  await page.unroute("**/profile");
  await page.getByRole("button", { name: "Try again" }).click();

  await expect(saveStatus(page)).toHaveText("Saved");
  await page.reload();
  await openSections(page);
  await expect(fullName(page)).toHaveValue("Sam Rivera");
});

test("does not overwrite what another tab saved", async ({ page, context }) => {
  await signIn(page, newEmail());
  const other = await context.newPage();
  await other.goto("/profile");

  await fullName(page).fill("From the first tab");
  await expect(saveStatus(page)).toHaveText("Saved");
  // Nothing is saved yet, so this tab starts at the upload screen.
  await other.getByRole("button", { name: "I don't have a PDF, I'll type it" }).click();
  await openSections(other);
  await fullName(other).fill("From the second tab");

  await expect(other.getByRole("main").getByRole("alert")).toContainText(
    "changed somewhere else",
  );
  await page.reload();
  await openSections(page);
  await expect(fullName(page)).toHaveValue("From the first tab");
});

/** Whether the browser would be asked to confirm closing the tab now. */
const warnsOnClose = (page: Page) =>
  page.evaluate(() => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });

test("still warns about unsaved text after leaving the screen", async ({ page }) => {
  await signIn(page, newEmail());
  await expect(fullName(page)).toBeEnabled();
  expect(await warnsOnClose(page)).toBe(false);
  // Every address: the save made on leaving is sent from the next screen's.
  await page.route("**/*", (route) =>
    route.request().method() === "POST" ? route.abort() : route.fallback(),
  );

  await fullName(page).fill("Sam Rivera");
  await expect(saveStatus(page)).toHaveText("Not saved");
  await page.getByRole("link", { name: "Account" }).click();
  await expect(page.getByRole("heading", { name: "Account", exact: true })).toBeVisible();

  expect(await warnsOnClose(page)).toBe(true);
});

test("keeps what was typed when the session has ended", async ({ page, context }) => {
  await signIn(page, newEmail());
  await expect(fullName(page)).toBeEnabled();
  await context.clearCookies();

  await fullName(page).fill("Sam Rivera");

  await expect(page.getByRole("main").getByRole("alert")).toContainText("signed out");
  await expect(page).toHaveURL(/\/profile$/);
  await expect(fullName(page)).toHaveValue("Sam Rivera");
});

test("keeps a saved date when its year is left unfinished", async ({ page }) => {
  await signIn(page, newEmail());
  await page.getByRole("button", { name: "Add experience" }).click();
  await page.getByLabel("Job title").fill("Coordinator");
  await page.getByLabel("Start month").selectOption("03");
  await page.getByLabel("Start year").fill("2021");
  await expect(saveStatus(page)).toHaveText("Saved");

  await page.getByLabel("Start year").fill("20");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(saveStatus(page)).toHaveText("Saved");
  await page.reload();
  await openSections(page);
  await page.getByRole("button", { name: "Edit Coordinator" }).click();

  await expect(page.getByLabel("Start year")).toHaveValue("2021");
});

test("brings the end date back when the current job box is unticked", async ({ page }) => {
  await signIn(page, newEmail());
  await page.getByRole("button", { name: "Add experience" }).click();
  await page.getByLabel("End month").selectOption("06");
  await page.getByLabel("End year").fill("2023");

  await page.getByLabel("I work here now").check();
  await page.getByLabel("I work here now").uncheck();

  await expect(page.getByLabel("End month")).toHaveValue("06");
  await expect(page.getByLabel("End year")).toHaveValue("2023");
});
