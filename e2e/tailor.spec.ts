import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { extractText } from "unpdf";
import { paidEmail, tailorEmail } from "../playwright.config";
import { expectNoSidewaysScroll, giveOwnAddress, newEmail, signIn, openSections } from "./helpers";

giveOwnAddress();

const main = (page: Page) => page.getByRole("main");
const jobPost = `Contoso is hiring a project coordinator. ${"You will run releases. ".repeat(12)}`;

/** The preview is switched to first on a narrow screen. */
async function expectPreview(page: Page, lines: string[]) {
  const toggle = page.getByRole("button", { name: "Preview", exact: true });
  // Asked too soon after a load, a narrow screen looks like a wide one.
  await expect(page.getByRole("button", { name: "Edit the whole resume" })).toBeEnabled();
  const narrow = await toggle.isVisible();
  if (narrow) await toggle.click();
  const sheet = page.getByRole("complementary", { name: "Resume preview" });
  await expect(sheet.getByTestId("sheet").first().getByRole("listitem")).toHaveText(lines);
  if (narrow) await page.getByRole("button", { name: "Review", exact: true }).click();
}

/** A profile with two bullets, then a job analysed against it. */
async function openAnalysedJob(page: Page, email: string, post = jobPost) {
  await signIn(page, email);
  await page.getByRole("button", { name: "Add experience" }).click();
  const job = page.getByRole("group", { name: "Job 1" });
  await job.getByLabel("Job title").fill("Coordinator");
  for (const [n, text] of ["Ran weekly releases.", "Kept the calendar."].entries()) {
    await job.getByRole("button", { name: "Add bullet" }).click();
    await job.getByRole("textbox", { name: `Bullet ${n + 1}` }).fill(text);
  }
  await expect(main(page).getByRole("status")).toHaveText("Saved");
  await page.getByRole("link", { name: "Add a job" }).click();
  await page.getByLabel("Job post").fill(post);
  await page.getByRole("button", { name: "Compare with my profile" }).click();
  await expect(page).toHaveURL(/\/jobs\/(?!new)[\w-]+$/);
}

test("tailors a job, then each change is accepted, rejected or undone", async ({
  page,
}, { project }) => {
  await openAnalysedJob(page, tailorEmail(project.name));

  await page.getByRole("button", { name: "Tailor my resume" }).press("Enter");
  // The changes arrive on the same screen, under the analysis, and are announced.
  await expect(page.getByRole("button", { name: "Next change (2 left)" })).toBeVisible();
  await expect(main(page).getByText(/^2 changes suggested\./)).toBeFocused();
  await expect(page).toHaveURL(/\/jobs\/(?!new)[\w-]+$/);

  const changes = page.getByRole("region", { name: "Suggested changes" });
  const rewrite = changes.getByRole("listitem", { name: "Bullet under Coordinator" });
  await expect(rewrite).toContainText("Ran weekly releases.");
  await expect(rewrite).toContainText("Coordinated weekly releases for 40 people.");
  await expect(rewrite).toContainText("Why: The post asks for coordination.");
  await expect(rewrite).toContainText("From your profile: Ran weekly releases.");
  await expect(rewrite).toContainText("Check this:");
  const order = changes.getByRole("listitem", { name: "Order of bullets under Coordinator" });
  await expect(order).toContainText("Left out");
  await expect(order).toContainText("Kept the calendar.");
  await expectNoSidewaysScroll(page);

  // Each change says what it highlights, and none counts until accepted.
  const score = main(page).getByText(/^Shown clearly: \d+%$/);
  await expect(score).toHaveText("Shown clearly: 0%");
  await expect(order).toContainText("Highlights: Release coordination");
  await expect(rewrite).toContainText("doesn’t raise the score");

  // A flagged change is not accepted with the rest.
  await page.getByRole("button", { name: "Accept all" }).press("Enter");
  await expect(order.getByRole("button", { name: "Accept" })).toHaveAttribute("aria-pressed", "true");
  await expect(rewrite.getByRole("button", { name: "Accept" })).toHaveAttribute("aria-pressed", "false");

  // Release coordination is a must-have, budget tracking a nice-to-have.
  await expect(score).toHaveText("Shown clearly: 66%");

  await rewrite.getByRole("button", { name: "Accept" }).press("Enter");
  await order.getByRole("button", { name: "Undo" }).press("Enter");
  // A flagged change raises nothing, so only the order was holding it up.
  await expect(score).toHaveText("Shown clearly: 0%");
  await expect(main(page)).toContainText("1 accepted, 0 rejected, 1 not decided.");
  await expectPreview(page, ["Coordinated weekly releases for 40 people.", "Kept the calendar."]);

  await rewrite.getByRole("button", { name: "Reject" }).press("Enter");
  await expectPreview(page, ["Ran weekly releases.", "Kept the calendar."]);
  await expect(main(page)).toContainText("0 accepted, 1 rejected, 1 not decided.");

  // Saved, so the choices are still there on the next visit.
  await expect(page.getByRole("button", { name: "Accept all" })).toBeEnabled();
  await page.reload();
  await expect(rewrite.getByRole("button", { name: "Reject" })).toHaveAttribute("aria-pressed", "true");

  // The list says what is left, and takes the person back to it.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Applications" }).click();
  await expect(page).toHaveURL(/\/applications$/);
  const application = main(page).getByRole("listitem");
  await expect(application).toContainText("1 change left to review");
  await application.getByRole("link", { name: /^Continue review of / }).click();
  await expect(page.getByRole("button", { name: "Next change (1 left)" })).toBeVisible();
});

test("moves to the next undecided change, then on to export", async ({ page }, { project }) => {
  await openAnalysedJob(page, paidEmail(project.name, "next"));
  await page.getByRole("button", { name: "Tailor my resume" }).click();

  const next = page.getByRole("button", { name: "Next change (2 left)" });
  await next.click();
  const rewrite = page.getByRole("listitem", { name: "Bullet under Coordinator" });
  await expect(rewrite).toBeFocused();
  await rewrite.getByRole("button", { name: "Accept" }).click();

  await page.getByRole("button", { name: "Next change (1 left)" }).click();
  const order = page.getByRole("listitem", { name: "Order of bullets under Coordinator" });
  await expect(order).toBeFocused();
  await order.getByRole("button", { name: "Reject" }).click();

  await page.getByRole("link", { name: "Continue to export" }).click();
  await expect(page).toHaveURL(/\/export$/);
});

test("marks each suggested change on the page, numbered like the list", async ({
  page,
}, { project }) => {
  await openAnalysedJob(page, paidEmail(project.name, "marks"));
  await page.getByRole("button", { name: "Tailor my resume" }).click();
  await expect(page.getByRole("button", { name: "Next change (2 left)" })).toBeVisible();

  // Below 900px the page is behind a switch.
  const toggle = page.getByRole("button", { name: "Preview", exact: true });
  if (await toggle.isVisible()) await toggle.click();
  const sheet = page.getByRole("complementary", { name: "Resume preview" }).getByTestId("sheet").first();
  // What would go is struck through, what would come is underlined.
  await expect(sheet.locator("del")).toHaveText(["Ran weekly releases.", "Kept the calendar."]);
  await expect(sheet.locator("ins")).toHaveText(["Coordinated weekly releases for 40 people."]);

  // A number on the page opens that change's note.
  await sheet.getByRole("button", { name: "See change 1" }).click();
  const rewrite = page.getByRole("listitem", { name: "Bullet under Coordinator" });
  await expect(rewrite).toBeFocused();
  await rewrite.getByRole("button", { name: "Accept" }).click();

  // Decided, the line is printed as it will be, and keeps its number.
  if (await toggle.isVisible()) await toggle.click();
  await expect(sheet.locator("ins")).toHaveCount(0);
  await expect(sheet.locator("del")).toHaveText(["Kept the calendar."]);
  await expect(sheet.getByRole("button", { name: "See change 1" })).toBeAttached();
});

test("asks before new suggestions replace the choices made", async ({ page }, { project }) => {
  await openAnalysedJob(page, paidEmail(project.name, "replace"));
  await page.getByRole("button", { name: "Tailor my resume" }).click();
  const order = page.getByRole("listitem", { name: "Order of bullets under Coordinator" });
  await order.getByRole("button", { name: "Reject" }).click();
  await expect(main(page).getByRole("status").filter({ hasText: "not decided" })).toHaveText(
    "0 accepted, 1 rejected, 1 not decided.",
  );

  await page.getByRole("button", { name: "Write new suggestions" }).click();
  const dialog = page.getByRole("dialog", { name: "Write new suggestions?" });
  await expect(dialog).toContainText("Your choices and edits on this version are replaced.");
  // Keeping is where focus starts, so a stray Enter loses nothing.
  await expect(dialog.getByRole("button", { name: "Keep this version" })).toBeFocused();
  await dialog.getByRole("button", { name: "Keep this version" }).click();
  await expect(dialog).toBeHidden();
  await expect(order.getByRole("button", { name: "Reject" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Write new suggestions" }).click();
  await dialog.getByRole("button", { name: "Replace it" }).click();
  // The new version starts with nothing decided.
  await expect(order.getByRole("button", { name: "Reject" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Next change (2 left)" })).toBeVisible();
});

test("adds a missing requirement to the profile without leaving the job", async ({ page }) => {
  await openAnalysedJob(page, newEmail());
  const match = page.getByRole("region", { name: "Match" });
  await expect(match).toContainText("1 of 2 requirements met. Missing: Budget tracking.");
  await expect(match).not.toContainText("estimate");

  await match.getByRole("button", { name: "Add to profile" }).click();
  const skill = match.getByRole("textbox", { name: "Skill to add to your profile" });
  await expect(skill).toHaveValue("Budget tracking");
  await skill.fill("Budgets");
  await match.getByRole("button", { name: "Add", exact: true }).click();

  await expect(match).toContainText("Added “Budgets” to your profile.");
  await expect(match).toContainText("2 of 2 requirements met.");
  await expect(match).toContainText("From your profile: Budgets");

  await page.getByRole("link", { name: "Profile", exact: true }).click();
  // Below 900px the preview is behind a switch.
  const toggle = page.getByRole("button", { name: "Preview", exact: true });
  await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
  if (await toggle.isVisible()) await toggle.click();
  await expect(page.getByRole("complementary", { name: "Resume preview" })).toContainText("Budgets");
});

test("keeps a choice on screen when it cannot be saved", async ({ page }, { project }) => {
  await openAnalysedJob(page, paidEmail(project.name, "unsaved"));
  await page.getByRole("button", { name: "Tailor my resume" }).click();
  const rewrite = page.getByRole("listitem", { name: "Bullet under Coordinator" });
  const reject = rewrite.getByRole("button", { name: "Reject" });
  await expect(reject).toBeEnabled();

  // Choices are saved by a POST to the job's own page.
  await page.route(/\/jobs\/[\w-]+$/, (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await reject.click();

  await expect(main(page).getByRole("alert")).toContainText("1 choice isn’t saved.");
  // Export waits until every choice is stored.
  await expect(page.getByRole("link", { name: "Skip to export" })).toHaveCount(0);
  // Focus goes with the view, as the button pressed is hidden.
  await page.getByRole("button", { name: "Edit the whole resume" }).click();
  await expect(page.getByRole("button", { name: "Back to the changes" })).toBeFocused();
  await page.getByRole("button", { name: "Back to the changes" }).click();
  await expect(page.getByRole("button", { name: "Edit the whole resume" })).toBeFocused();
  await expect(reject).toHaveAttribute("aria-pressed", "true");

  await page.unroute(/\/jobs\/[\w-]+$/);
  await rewrite.getByRole("button", { name: "Save again" }).press("Enter");
  // Focus stays with the change, not at the top of the page.
  await expect(reject).toBeFocused();
  await expect(main(page).getByRole("alert")).toHaveCount(0);
  await page.reload();
  await expect(reject).toHaveAttribute("aria-pressed", "true");
});

test("accept all leaves alone what another tab rejected", async ({
  page,
  context,
}, { project }) => {
  await openAnalysedJob(page, paidEmail(project.name, "tabs"));
  await page.getByRole("button", { name: "Tailor my resume" }).click();
  const acceptAll = page.getByRole("button", { name: "Accept all" });
  await expect(acceptAll).toBeEnabled();

  const other = await context.newPage();
  await other.goto(page.url());
  const elsewhere = other.getByRole("listitem", { name: "Order of bullets under Coordinator" });
  await elsewhere.getByRole("button", { name: "Reject" }).click();
  await expect(
    main(other).getByRole("status").filter({ hasText: "not decided" }),
  ).toHaveText(/1 rejected, 1 not decided\.$/);

  await acceptAll.click();

  await expect(main(page)).toContainText("0 accepted, 1 rejected, 1 not decided.");
});

test("opens the resume even when no changes are suggested", async ({ page }, { project }) => {
  await openAnalysedJob(page, paidEmail(project.name, "unchanged"), `${jobPost}NOCHANGES`);
  await page.getByRole("button", { name: "Tailor my resume" }).click();

  await expect(main(page)).toContainText("No changes suggested for this job.");
  await expect(main(page).getByText(/^Shown clearly: \d+%$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit the whole resume" })).toBeEnabled();
  await expect(page.getByRole("link", { name: "Continue to export" })).toBeVisible();
});

test("goes from a job post to a downloaded PDF", async ({ page }, { project }) => {
  test.slow();
  await openAnalysedJob(page, paidEmail(project.name, "export"));
  await page.getByRole("button", { name: "Tailor my resume" }).click();
  const order = page.getByRole("listitem", { name: "Order of bullets under Coordinator" });
  await order.getByRole("button", { name: "Accept" }).click();

  // Offered once the choice is saved, with one change still undecided.
  await page.getByRole("link", { name: "Skip to export" }).click();
  await expect(page).toHaveURL(/\/export$/);
  await expect(page.getByRole("heading", { name: "Your resume for Contoso" })).toBeVisible();
  await expect(main(page)).toContainText("1 change accepted, 0 rejected.");
  await expect(main(page)).toContainText("The change you haven't decided on is left out.");
  await expectNoSidewaysScroll(page);

  const download = page.getByRole("button", { name: "Download PDF" });
  await page.route("**/api/resumes/*/pdf", (route) => route.abort());
  await download.click();
  await expect(main(page).getByRole("alert")).toContainText("We couldn't download your PDF.");

  await page.unroute("**/api/resumes/*/pdf");
  const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
  await expect(main(page)).toContainText("Your PDF has been downloaded. Did you send it?");
  await expect(main(page).getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Add another job" })).toBeVisible();

  expect(file.suggestedFilename()).toMatch(/resume\.pdf$/);
  const bytes = new Uint8Array(await readFile(await file.path()));
  const { text } = await extractText(bytes, { mergePages: true });
  // The accepted order left one bullet out; the undecided rewrite is not in.
  expect(text).toContain("Ran weekly releases.");
  expect(text).not.toMatch(/Kept the calendar|for 40 people/);

  // Marking it as applied goes on to the list, with the status saved.
  await page.getByRole("button", { name: "Mark as applied" }).click();
  await expect(page).toHaveURL(/\/applications$/);
  const application = main(page).getByRole("listitem");
  await expect(application).toContainText("resume downloaded");

  const status = application.getByRole("combobox", { name: /^Status of / });
  await expect(status).toHaveValue("APPLIED");
  const draftSaved = page.waitForResponse((response) => response.request().method() === "POST");
  await status.selectOption("DRAFT");
  await draftSaved;
  await expect(status).toHaveValue("DRAFT");
  // A save that fails keeps the choice on screen.
  await page.route("**/applications", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await status.selectOption("APPLIED");
  await expect(application.getByRole("alert")).toContainText("couldn't save the status");
  await expect(status).toHaveValue("APPLIED");

  await page.unroute("**/applications");
  const saved = page.waitForResponse((response) => response.request().method() === "POST");
  await application.getByRole("button", { name: "Try again" }).click();
  await saved;
  await expect(application.getByRole("alert")).toHaveCount(0);
  await page.reload();
  await expect(status).toHaveValue("APPLIED");
  await expectNoSidewaysScroll(page);
});

test("offers no tailoring to anyone else", async ({ page }) => {
  await openAnalysedJob(page, newEmail());

  await expect(main(page)).toContainText("Suggested changes to your resume come with the paid plan");
  await expect(page.getByRole("button", { name: "Tailor my resume" })).toHaveCount(0);

  await page.getByRole("navigation", { name: "Steps" }).getByRole("link", { name: "See the paid plan" }).click();
  await expect(page.getByRole("heading", { name: "Get the paid plan" })).toBeVisible();
  await expect(page.getByRole("radio", { name: /1 month/ })).toBeChecked();
  await expect(page.getByRole("button", { name: "Checkout opens soon" })).toBeDisabled();
  await expectNoSidewaysScroll(page);
});

test("edits everything on the tailored resume and keeps it apart from the profile", async ({
  page,
}, { project }) => {
  // Sign in, tailor, edit, reload and check the profile: more than the others do.
  test.slow();
  await openAnalysedJob(page, paidEmail(project.name, "edits"));
  await page.getByRole("button", { name: "Tailor my resume" }).click();

  const editResume = page.getByRole("button", { name: "Edit the whole resume" });
  await editResume.press("Enter");
  const editor = page.getByRole("region", { name: "Edit this resume" });
  const job = editor.getByRole("group", { name: "Job 1" });
  await job.getByRole("button", { name: "Edit Coordinator" }).press("Enter");
  await job.getByRole("textbox", { name: "Bullet 1" }).fill("Ran releases for 90 teams.");
  await editor.getByRole("button", { name: "Add skill" }).click();
  await editor.getByRole("textbox", { name: "Skill 1" }).fill("Planning");
  await expect(editor.getByRole("status")).toHaveText("Saved");
  await expect(editor.getByRole("list", { name: "Check your edits" })).toContainText("90");
  await expectNoSidewaysScroll(page);

  // The edit wins over the rewrite of the same line.
  await page.getByRole("button", { name: "Back to the changes" }).press("Enter");
  const rewrite = page.getByRole("listitem", { name: "Bullet under Coordinator" });
  await rewrite.getByRole("button", { name: "Accept" }).click();
  await expect(rewrite).toContainText("You edited this");
  const edited = ["Ran releases for 90 teams.", "Kept the calendar."];
  await expectPreview(page, edited);

  await expect(page.getByRole("button", { name: "Accept all" })).toBeEnabled();
  await page.reload();
  await expectPreview(page, edited);

  await page.getByRole("link", { name: "Profile", exact: true }).click();
  await openSections(page);
  const profileJob = page.getByRole("group", { name: "Job 1" });
  await profileJob.getByRole("button", { name: "Edit Coordinator" }).click();
  await expect(profileJob.getByRole("textbox", { name: "Bullet 1" })).toHaveValue("Ran weekly releases.");
});
