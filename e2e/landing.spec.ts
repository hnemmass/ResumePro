import { expect, test } from "@playwright/test";
import { expectNoSidewaysScroll, giveOwnAddress, newEmail, signIn } from "./helpers";

giveOwnAddress();

test("explains the service in four short steps and leads to sign-in", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");

  await expect(main.getByRole("heading", { level: 1 })).toHaveText(
    "Your resume, tailored to each job you apply for",
  );
  // Asked for on 2026-12-22: no stale notice, and no talk of AI.
  await expect(main).not.toContainText("aren't available yet");
  await expect(main).not.toContainText(/\bAI\b/);

  // The hero shows the product: the job, its match and one marked change.
  const preview = main.getByRole("figure", { name: /Sample resume/ });
  await expect(preview).toContainText("75% match");
  await expect(preview.locator("del")).toContainText("Ran weekly releases for three teams.");
  await expect(preview.locator("ins")).toContainText("Coordinated weekly releases across three teams.");

  // One step per section, in the app's order.
  const steps = main.getByRole("region", { name: "How it works" }).getByRole("listitem").filter({
    has: page.getByRole("heading", { level: 3 }),
  });
  await expect(steps.getByRole("heading", { level: 3 })).toHaveText([
    "Save your experience once",
    "Paste a job post and see your match",
    "Accept or reject each change",
    "Download a PDF for that job",
  ]);
  await expect(steps.nth(1)).toContainText("Missing");
  await expect(steps.nth(2)).toContainText("Check this: Tracking risks isn’t in your profile.");

  // Details wait behind questions, open on request.
  const questions = main.getByRole("region", { name: "Questions" });
  await expect(questions.getByText("Suggested changes come with the paid plan.")).toBeHidden();
  await questions.getByText("Is it free?").click();
  await expect(questions.getByText("Suggested changes come with the paid plan.")).toBeVisible();
  await expectNoSidewaysScroll(page);

  await main.getByRole("link", { name: "Try it free" }).first().click();
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("has the name linking home and a way to sign in at the top", async ({ page }) => {
  await page.goto("/");
  const header = page.getByRole("banner");

  await expect(header.getByRole("link", { name: "ResumePro" })).toHaveAttribute("href", "/");
  await header.getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("takes a signed-in person to their applications from the name", async ({ page }) => {
  await signIn(page, newEmail());

  await expect(page.getByRole("banner").getByRole("link", { name: "ResumePro" })).toHaveAttribute(
    "href",
    "/applications",
  );
});
