import { expect, type Page, test } from "@playwright/test";
import { expectNoSidewaysScroll, giveOwnAddress, newEmail, signInToStart } from "./helpers";

giveOwnAddress();

const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const card = (page: Page) => page.getByRole("region", { name: "Import a resume" });
const steps = (page: Page) => page.getByRole("navigation", { name: "Steps" });
const fullName = (page: Page) => page.getByLabel("Full name");
const typeIt = (page: Page) =>
  page.getByRole("button", { name: "I don't have a PDF, I'll type it" });

const pdf = (words = "", header = "%PDF-1.7") => ({
  name: "resume.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from(`${header}\n${words}`),
});
const choose = (page: Page, words?: string, header?: string) =>
  card(page).getByLabel("Resume PDF").setInputFiles(pdf(words, header));

test.beforeEach(async ({ page }) => {
  await signInToStart(page, newEmail());
  await expect(card(page).getByRole("button", { name: "Upload PDF" })).toBeEnabled();
});

test("asks a new person for one thing, then shows the filled form", async ({ page }) => {
  await expect(heading(page)).toHaveText("Start with the resume you have");
  await expect(card(page)).toContainText("Drop a resume or LinkedIn PDF here");
  await expect(card(page)).toContainText("We read it once and don't keep the file.");
  await expect(steps(page).locator('[aria-current="step"]')).toHaveText("Profile");
  await expect(steps(page).getByRole("listitem")).toHaveText(["Profile", "Job", "Review", "Export"]);
  await expect(fullName(page)).toHaveCount(0);
  await expectNoSidewaysScroll(page);

  await choose(page);

  await expect(fullName(page)).toHaveValue("Alex Imported");
  await expect(heading(page)).toHaveText("Your profile");
  // The bar stays, and now holds the way on.
  await expect(steps(page).getByRole("link", { name: "Add a job" })).toBeVisible();
  // The only record of what was left out must survive the change of view.
  await expect(card(page)).toContainText("Volunteering: food bank");
});

test("shows what a suggested change looks like, without promising it", async ({ page }) => {
  const example = page.getByRole("complementary", { name: "Example" });

  await expect(example.getByRole("figure", { name: "Sample resume" })).toContainText("Change 1");
  await expect(example).toContainText("Suggested changes come with the paid plan.");
  await expectNoSidewaysScroll(page);
});

test("keeps the header to the name and the account", async ({ page }) => {
  const header = page.getByRole("banner");

  await expect(header.getByRole("link")).toHaveText(["ResumePro", "Account"]);
  await expect(header).not.toContainText("@");

  await typeIt(page).click();

  // Then the same navigation as every other screen, with this one marked.
  await expect(header.getByRole("link")).toHaveText(["ResumePro", "Applications", "Profile", "Account"]);
  await expect(header.getByRole("link", { name: "Profile" })).toHaveAttribute("aria-current", "page");
  await expect(header).toContainText("@");
});

test("takes a dropped file", async ({ page }) => {
  const dropped = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(new File(["%PDF-1.7\n"], "resume.pdf", { type: "application/pdf" }));
    return data;
  });

  await card(page).dispatchEvent("drop", { dataTransfer: dropped });

  await expect(fullName(page)).toHaveValue("Alex Imported");
});

test("lets a person type instead", async ({ page }) => {
  await typeIt(page).click();

  await expect(heading(page)).toHaveText("Your profile");
  await expect(heading(page)).toBeFocused();
  await fullName(page).fill("Sam Rivera");
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Saved");
  await page.reload();
  // Something is saved now, so the form opens straight away.
  await expect(fullName(page)).toHaveValue("Sam Rivera");
  await expect(typeIt(page)).toHaveCount(0);
});

test("shows an estimated percentage while reading, and can be cancelled", async ({ page }) => {
  await choose(page, "SLOW");

  await expect(heading(page)).toHaveText("Reading your resume");
  const bar = card(page).getByRole("progressbar", { name: "Reading your resume" });
  await expect.poll(async () => Number(await bar.getAttribute("value"))).toBeGreaterThan(0);
  expect(Number(await bar.getAttribute("value"))).toBeLessThan(100);
  await expect(card(page)).toContainText(/\d+%/);
  // Hamza asked for no "estimated" note under the number (2026-12-20).
  await expect(card(page)).not.toContainText("Estimated");
  await expect(typeIt(page)).toHaveCount(0);
  await expectNoSidewaysScroll(page);

  await card(page).getByRole("button", { name: "Cancel" }).click();

  await expect(heading(page)).toHaveText("Start with the resume you have");
  await expect(card(page)).toContainText("Import cancelled");
});

test("stays put when the file cannot be read", async ({ page }) => {
  await choose(page, "", "plain text");

  await expect(card(page).getByRole("alert")).toContainText("Upload a PDF file");
  await expect(card(page)).toContainText("You can also type it in instead.");
  await expect(heading(page)).toHaveText("Start with the resume you have");
  await expect(card(page).getByRole("button", { name: "Upload PDF" })).toBeEnabled();
});
