import { expect, type Page, test } from "@playwright/test";
import { paidEmail } from "../playwright.config";
import { expectNoSidewaysScroll, giveOwnAddress, newEmail, signIn } from "./helpers";

giveOwnAddress();

const main = (page: Page) => page.getByRole("main");
const steps = (page: Page) => page.getByRole("navigation", { name: "Steps" });
const comparing = (page: Page) =>
  page.getByRole("progressbar", { name: "Comparing the post" });
const post = (page: Page) => page.getByLabel("Job post");
const analyse = (page: Page) => page.getByRole("button", { name: "Compare with my profile" });
const match = (page: Page) => page.getByRole("region", { name: "Match" });
/** A listed address also gets the Tailor button, which has a status of its own. */
const updated = (page: Page) =>
  main(page).getByRole("status").filter({ hasText: "Updated" });

/** The words at the start tell the stand-in how to answer. */
const jobPost = (words = "") =>
  `${words} Contoso is hiring a project coordinator. ${"You will run releases. ".repeat(12)}`;

/** A profile with one job, so there is something to compare a post with. */
async function signInWithProfile(page: Page, email = newEmail()) {
  await signIn(page, email);
  await page.getByRole("button", { name: "Add experience" }).click();
  const job = page.getByRole("group", { name: "Job 1" });
  await job.getByLabel("Job title").fill("Coordinator");
  await job.getByRole("button", { name: "Add bullet" }).click();
  await job.getByRole("textbox", { name: "Bullet 1" }).fill("Ran weekly releases.");
  await expect(main(page).getByRole("status")).toHaveText("Saved");
}

async function openNewJob(page: Page) {
  await page.getByRole("link", { name: "Add a job" }).click();
  await expect(page).toHaveURL(/\/jobs\/new$/);
  await expect(analyse(page)).toBeEnabled();
}

test("turns a pasted post into an analysis, saved under applications", async ({
  page,
}, { project }) => {
  await signInWithProfile(page, paidEmail(project.name, "again"));
  await openNewJob(page);
  await expect(main(page)).toContainText("We compare the post with your profile");
  await expect(steps(page).locator("[aria-current=step]")).toHaveText("Job");
  await expect(steps(page).getByRole("button", { name: "Compare with my profile" })).toBeInViewport();
  // The title and company are read from the post, and the post has the screen.
  await expect(main(page).getByLabel(/Job title|Company/)).toHaveCount(0);
  await expect(page.getByRole("complementary", { name: "Resume preview" })).toHaveCount(0);
  await expectNoSidewaysScroll(page);

  await post(page).fill(jobPost());
  await analyse(page).press("Enter");

  await expect(page).toHaveURL(/\/jobs\/(?!new)[\w-]+$/);
  await expect(
    page.getByRole("heading", { name: "Project coordinator, Contoso" }),
  ).toBeVisible();
  // Analysis and review are one step.
  await expect(steps(page).locator("[aria-current=step]")).toHaveText("Review");
  // A met must-have and a missing nice-to-have: 2 of 3.
  await expect(match(page)).toContainText("66% match");
  await expect(match(page)).toContainText("1 of 2 requirements met. Missing: Budget tracking.");
  await expect(match(page)).toContainText("Met: Release coordination (must have)");
  await expect(match(page)).toContainText("From your profile: Ran weekly releases.");
  await expect(match(page)).toContainText("Missing: Budget tracking (nice to have)");
  await expect(match(page).getByRole("button", { name: "Add to profile" })).toBeVisible();
  await expectNoSidewaysScroll(page);

  await page.getByRole("button", { name: "Analyse again" }).click();
  await expect(updated(page)).toBeVisible();

  await page.getByRole("link", { name: "Applications" }).click();
  await page.getByRole("link", { name: "Project coordinator, Contoso" }).click();
  await expect(match(page)).toContainText("requirements met");

  await page.getByRole("link", { name: "Applications" }).click();
  await page.getByRole("link", { name: "New job" }).click();
  // The last post is not left in the form.
  await expect(post(page)).toHaveValue("");
});

test("says why a post cannot be analysed, and keeps the text", async ({ page }) => {
  await signInWithProfile(page);
  await openNewJob(page);

  await post(page).fill("Hiring.");
  await analyse(page).click();
  await expect(main(page).getByRole("alert")).toContainText("at least 200");
  // Above the post, where the step bar cannot cover it.
  const alertBox = await main(page).getByRole("alert").boundingBox();
  const postBox = await post(page).boundingBox();
  expect(alertBox!.y).toBeLessThan(postBox!.y);
  await expect(post(page)).toHaveValue("Hiring.");

  await post(page).fill(jobPost("NOTAJOB"));
  await analyse(page).click();
  await expect(main(page).getByRole("alert")).toContainText("job post");
  await expect(post(page)).toHaveValue(jobPost("NOTAJOB"));

  await post(page).fill(jobPost("OUTAGE"));
  await analyse(page).click();
  await expect(main(page).getByRole("alert")).toContainText("couldn't analyse");
});

test("asks for a profile before a post", async ({ page }) => {
  await signIn(page, newEmail());

  await openNewJobLink(page);

  await expect(main(page)).toContainText("Your profile is empty");
  await expect(post(page)).toHaveCount(0);
  await steps(page).getByRole("link", { name: "Add your experience" }).click();
  await expect(page).toHaveURL(/\/profile$/);
});

async function openNewJobLink(page: Page) {
  await page.getByRole("link", { name: "Add a job" }).click();
  await expect(page).toHaveURL(/\/jobs\/new$/);
}

test("keeps a job to its owner", async ({ page, browser }) => {
  await signInWithProfile(page);
  await openNewJob(page);
  await post(page).fill(jobPost());
  await analyse(page).click();
  await expect(page).toHaveURL(/\/jobs\/(?!new)[\w-]+$/);
  const address = page.url();

  const other = await (await browser.newContext()).newPage();
  await other.setExtraHTTPHeaders({ "x-forwarded-for": "10.9.8.7" });
  await signIn(other, newEmail());
  await other.goto(address);

  await expect(other.getByText("Ran weekly releases.")).toHaveCount(0);
  await expect(other.getByText(/could not be found/i)).toBeVisible();
});

test("saves what was just typed before comparing a job with it", async ({ page }) => {
  await signIn(page, newEmail());
  await page.getByRole("button", { name: "Add skill" }).click();
  await page.getByRole("textbox", { name: "Skill 1" }).fill("Ticketing");

  // Clicked straight away, before the autosave has run.
  await openNewJobLink(page);

  await expect(post(page)).toBeVisible();
});

test("does not pull the user back once they have left", async ({ page }) => {
  await signInWithProfile(page);
  await openNewJob(page);
  await post(page).fill(jobPost("SLOW"));
  await analyse(page).click();
  await expect(comparing(page)).toBeVisible();
  await expect(main(page).getByRole("status")).toHaveText(
    "Comparing your profile with the post",
  );
  await expect(post(page)).toHaveCount(0);
  await expectNoSidewaysScroll(page);

  await page.getByRole("link", { name: "Profile", exact: true }).click();
  await expect(page).toHaveURL(/\/profile$/);
  // Longer than the stand-in takes to answer.
  await page.waitForTimeout(8_000);
  await expect(page).toHaveURL(/\/profile$/);

  await openNewJobLink(page);
  await page.getByRole("link", { name: "See the analysis" }).click();
  await expect(match(page)).toContainText("requirements met");
});

test("drops an old message once the page is left", async ({ page }, {
  project,
}) => {
  await signInWithProfile(page, paidEmail(project.name, "message"));
  await openNewJob(page);
  await post(page).fill(jobPost());
  await analyse(page).click();
  await page.getByRole("button", { name: "Analyse again" }).click();
  await expect(updated(page)).toBeVisible();
  // Still on the button, so a keyboard user carries on from here.
  await expect(page.getByRole("button", { name: "Analyse again" })).toBeFocused();

  await page.getByRole("link", { name: "Profile", exact: true }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await page.goBack();

  await expect(match(page)).toContainText("requirements met");
  await expect(updated(page)).toHaveCount(0);
});

test("stops calling a requirement met once its source is gone", async ({ page }) => {
  await signInWithProfile(page);
  await openNewJob(page);
  await post(page).fill(jobPost());
  await analyse(page).click();
  await expect(match(page)).toContainText("Met: Release coordination");
  const address = page.url();

  await page.getByRole("link", { name: "Profile", exact: true }).click();
  const job = page.getByRole("group", { name: "Job 1" });
  await job.getByRole("textbox", { name: "Bullet 1" }).fill("");
  await job.getByRole("button", { name: "Remove bullet 1" }).click();
  await expect(main(page).getByRole("status")).toHaveText("Saved");
  await page.goto(address);

  await expect(match(page)).toContainText("Unclear: Release coordination");
  await expect(match(page)).toContainText("33% match");
});

test("gives one analysis free, and says when it is used", async ({ page }) => {
  await signInWithProfile(page);
  await openNewJob(page);
  await expect(main(page)).toContainText("Your first analysis is free");
  await post(page).fill(jobPost());
  await analyse(page).click();

  await expect(page).toHaveURL(/\/jobs\/(?!new)[\w-]+$/);
  await expect(match(page)).toContainText("requirements met");
  await expect(main(page)).toContainText("used your free analysis");
  await expect(page.getByRole("button", { name: "Analyse again" })).toBeDisabled();
  await expectNoSidewaysScroll(page);

  await page.getByRole("link", { name: "Applications" }).click();
  await page.getByRole("link", { name: "New job" }).click();
  await expect(main(page)).toContainText("used your free analysis");
  // The one button on is now the plan, in place of a dead end.
  await expect(analyse(page)).toHaveCount(0);
  await expect(
    page.getByRole("navigation", { name: "Steps" }).getByRole("link", { name: "See the paid plan" }),
  ).toHaveAttribute("href", "/upgrade");
  await expectNoSidewaysScroll(page);
});
