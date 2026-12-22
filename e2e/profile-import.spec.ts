import { expect, type Page, test } from "@playwright/test";
import { expectNoSidewaysScroll, giveOwnAddress, newEmail, signIn, openSections } from "./helpers";

giveOwnAddress();

const saveStatus = (page: Page) => page.getByRole("main").getByRole("status");
const fullName = (page: Page) => page.getByLabel("Full name");
const card = (page: Page) => page.getByRole("region", { name: "Import a resume" });
const uploadButton = (page: Page) => card(page).getByRole("button", { name: "Upload PDF" });

/** The words after the header tell the stand-in how to answer. */
const choose = (page: Page, words = "", header = "%PDF-1.7", name = "resume.pdf") =>
  card(page)
    .getByLabel("Resume PDF")
    .setInputFiles({
      name,
      mimeType: "application/pdf",
      buffer: Buffer.from(`${header}\n${words}`),
    });

test.beforeEach(async ({ page }) => {
  await signIn(page, newEmail());
  await expect(uploadButton(page)).toBeEnabled();
});

test("fills an empty profile from a PDF and saves it", async ({ page }) => {
  await expect(card(page)).toContainText("We read it once and don't keep the file.");

  await choose(page);

  await expect(fullName(page)).toHaveValue("Alex Imported");
  await expect(page.getByLabel("Links, one per line")).toHaveValue("alex.example");
  await expect(page.getByRole("group", { name: "Job 1" })).toContainText(
    "Project planner, Contoso",
  );
  await expect(card(page)).toContainText("Volunteering: food bank");
  // Said with the result, as the list is not itself announced.
  await expect(card(page)).toContainText("1 item wasn't fully copied");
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
  await openSections(other);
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
  // Focus is not dropped to the top of the page.
  await expect(uploadButton(page)).toBeFocused();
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

test("keeps the card in view while the file is being read", async ({ page }, info) => {
  test.skip(info.project.name === "desktop", "Both columns show on a wide screen");
  const preview = page.getByRole("button", { name: "Preview" });

  await choose(page, "SLOW");

  // Hiding the card would silence its progress and result messages.
  await expect(preview).toBeDisabled();
  await card(page).getByRole("button", { name: "Cancel" }).click();
  await expect(preview).toBeEnabled();
});

test("leaves focus where the user moved it during the read", async ({ page }) => {
  const elsewhere = page.getByRole("banner").getByRole("link").first();
  await choose(page, "SLOW");
  await expect(card(page).getByRole("button", { name: "Cancel" })).toBeFocused();

  await elsewhere.focus();
  await expect(card(page)).toContainText("Imported.");

  await expect(elsewhere).toBeFocused();
});

test("wraps a long file name on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await fullName(page).fill("Sam Rivera");

  await choose(page, "", "%PDF-1.7", `${"Firstname_Lastname_Resume_final_".repeat(3)}.pdf`);

  await expect(card(page)).toContainText("Replace your whole profile");
  await expectNoSidewaysScroll(page);
});
