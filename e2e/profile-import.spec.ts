import { expect, type Page, test } from "@playwright/test";
import { expectNoSidewaysScroll, giveOwnAddress, newEmail, signIn } from "./helpers";

giveOwnAddress();

const saveStatus = (page: Page) => page.getByRole("main").getByRole("status");
const fullName = (page: Page) => page.getByLabel("Full name");
const card = (page: Page) => page.getByRole("region", { name: "Import a resume" });
const uploadButton = (page: Page) => card(page).getByRole("button", { name: "Upload PDF" });

/** The words after the header tell the stand-in how to answer. */
const choose = (page: Page, words = "", header = "%PDF-1.7") =>
  card(page)
    .getByLabel("Resume PDF")
    .setInputFiles({
      name: "resume.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(`${header}\n${words}`),
    });

test.beforeEach(async ({ page }) => {
  await signIn(page, newEmail());
  await expect(uploadButton(page)).toBeEnabled();
});

test("fills an empty profile from a PDF and saves it", async ({ page }) => {
  await expect(card(page)).toContainText("sent to Anthropic to be read");

  await choose(page);

  await expect(fullName(page)).toHaveValue("Alex Imported");
  await expect(page.getByLabel("Links, one per line")).toHaveValue("alex.example");
  await expect(page.getByRole("group", { name: "Job 1" })).toContainText(
    "Project planner, Contoso",
  );
  await expect(card(page)).toContainText("Volunteering: food bank");
  await expect(saveStatus(page)).toHaveText("Saved");
  await expectNoSidewaysScroll(page);
  await page.reload();
  await expect(fullName(page)).toHaveValue("Alex Imported");
});

test("asks before replacing what is already there", async ({ page }) => {
  await fullName(page).fill("Sam Rivera");
  await page.getByLabel("Links, one per line").fill("sam.example");

  await choose(page);

  await expect(card(page)).toContainText("Replace your whole profile");
  const keep = card(page).getByRole("button", { name: "Keep mine" });
  await expect(keep).toBeFocused();
  await keep.click();
  await expect(fullName(page)).toHaveValue("Sam Rivera");
  await expect(uploadButton(page)).toBeFocused();

  await choose(page);
  await card(page).getByRole("button", { name: "Replace profile" }).click();

  await expect(fullName(page)).toHaveValue("Alex Imported");
  await expect(page.getByLabel("Links, one per line")).toHaveValue("alex.example");
});

test("can be cancelled while the file is being read", async ({ page }) => {
  await fullName(page).fill("Sam Rivera");
  await choose(page, "SLOW");
  await card(page).getByRole("button", { name: "Replace profile" }).click();
  await expect(card(page).getByRole("progressbar", { name: "Reading your resume" })).toBeVisible();
  await expect(fullName(page)).toBeDisabled();

  const cancel = card(page).getByRole("button", { name: "Cancel" });
  await expect(cancel).toBeFocused();
  await cancel.click();

  await expect(card(page)).toContainText("Import cancelled");
  await expect(uploadButton(page)).toBeFocused();
  await expect(fullName(page)).toBeEnabled();
  await expect(fullName(page)).toHaveValue("Sam Rivera");
});

for (const [name, words, header, message] of [
  ["a damaged PDF", "DAMAGED", "%PDF-1.7", "couldn't open that PDF"],
  ["an outage", "OUTAGE", "%PDF-1.7", "couldn't read your resume"],
  ["a file that is not a PDF", "", "plain text", "Upload a PDF file"],
] as const) {
  test(`leaves the form as it was after ${name}`, async ({ page }) => {
    await page.getByRole("button", { name: "Add experience" }).click();
    await page.getByLabel("Job title").fill("Coordinator");

    await choose(page, words, header);
    await card(page).getByRole("button", { name: "Replace profile" }).click();

    await expect(card(page).getByRole("alert")).toContainText(message);
    await expect(page.getByLabel("Job title")).toHaveValue("Coordinator");
    await expect(uploadButton(page)).toBeEnabled();
  });
}

test("keeps the not imported list until another import replaces it", async ({ page }) => {
  await choose(page);
  await expect(card(page)).toContainText("Volunteering: food bank");

  await choose(page);
  await card(page).getByRole("button", { name: "Keep mine" }).click();

  await expect(card(page)).toContainText("Volunteering: food bank");
});

test("does not send the file when the profile cannot be saved", async ({ page, context }) => {
  await fullName(page).fill("From this tab");
  await expect(saveStatus(page)).toHaveText("Saved");
  const other = await context.newPage();
  await other.goto("/profile");
  await fullName(other).fill("From the other tab");
  await expect(saveStatus(other)).toHaveText("Saved");
  let sent = 0;
  page.on("request", (request) => {
    if (request.url().includes("/api/profile/import")) sent += 1;
  });

  await choose(page);
  await card(page).getByRole("button", { name: "Replace profile" }).click();

  await expect(card(page).getByRole("alert")).toContainText("nothing was imported");
  await expect(page.getByRole("main")).toContainText("changed somewhere else");
  await expect(uploadButton(page)).toBeDisabled();
  expect(sent).toBe(0);
});

test("warns before closing while the file is being read", async ({ page }) => {
  const warns = () =>
    page.evaluate(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });

  await choose(page, "SLOW");

  await expect.poll(warns).toBe(true);
  await card(page).getByRole("button", { name: "Cancel" }).click();
  await expect.poll(warns).toBe(false);
});
