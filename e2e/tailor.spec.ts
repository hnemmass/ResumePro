import { expect, type Page, test } from "@playwright/test";
import { tailorEmail } from "../playwright.config";
import { expectNoSidewaysScroll, giveOwnAddress, newEmail, signIn } from "./helpers";

giveOwnAddress();

const main = (page: Page) => page.getByRole("main");
const jobPost = `Contoso is hiring a project coordinator. ${"You will run releases. ".repeat(12)}`;

/** A profile with two bullets, then a job analysed against it. */
async function openAnalysedJob(page: Page, email: string) {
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
  await page.getByLabel("Job post").fill(jobPost);
  await page.getByRole("button", { name: "Analyse job" }).click();
  await expect(page).toHaveURL(/\/jobs\/(?!new)[\w-]+$/);
}

test("tailors a job and lists each change with its reason and source", async ({
  page,
}, { project }) => {
  await openAnalysedJob(page, tailorEmail(project.name));

  await page.getByRole("button", { name: "Tailor my resume" }).press("Enter");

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

  // Saved under the job, so it is still there on the next visit.
  await page.reload();
  await expect(rewrite).toContainText("Coordinated weekly releases for 40 people.");
  await expect(page.getByRole("button", { name: "Tailor again" })).toBeVisible();
});

test("offers no tailoring to anyone else", async ({ page }) => {
  await openAnalysedJob(page, newEmail());

  await expect(main(page)).toContainText("isn't available yet");
  await expect(page.getByRole("button", { name: "Tailor my resume" })).toHaveCount(0);
});
