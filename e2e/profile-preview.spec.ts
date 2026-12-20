import { expect, type Page, test } from "@playwright/test";
import { expectNoSidewaysScroll, giveOwnAddress, newEmail, signIn } from "./helpers";

giveOwnAddress();

const preview = (page: Page) => page.getByRole("complementary", { name: "Resume preview" });
const sheets = (page: Page) => preview(page).getByTestId("sheet");
const fullName = (page: Page) => page.getByRole("textbox", { name: "Full name" });
const summary = (page: Page) => page.getByRole("textbox", { name: "Summary" });

/** Below 900px the preview is behind a switch; above it, always on screen. */
async function show(page: Page, view: "Edit" | "Preview") {
  const button = page.getByRole("button", { name: view, exact: true });
  if (await button.isVisible()) await button.click();
}

test("shows what is typed, at any width", async ({ page }) => {
  await signIn(page, newEmail());

  await fullName(page).fill("Sam Rivera");
  await summary(page).fill("Operations coordinator in software teams.");
  await show(page, "Preview");

  await expect(sheets(page)).toHaveCount(1);
  await expect(preview(page)).toContainText("Sam Rivera");
  await expect(preview(page)).toContainText("Operations coordinator in software teams.");
  await expectNoSidewaysScroll(page);

  await show(page, "Edit");
  await expect(fullName(page)).toHaveValue("Sam Rivera");
});

test("sits beside the editor from 900px, and behind a switch below", async ({
  page,
  viewport,
}) => {
  await signIn(page, newEmail());
  const switcher = page.getByRole("button", { name: "Preview", exact: true });

  if (viewport && viewport.width >= 900) {
    await expect(switcher).toBeHidden();
    await expect(preview(page)).toBeVisible();
    const editor = await fullName(page).boundingBox();
    const sheet = await sheets(page).first().boundingBox();
    expect(sheet!.x + sheet!.width).toBeLessThan(editor!.x);
    // The resume is the largest thing on screen, and large enough to read.
    expect(sheet!.width).toBeGreaterThan(editor!.width);
    expect(sheet!.width).toBeGreaterThan(550);

    // Reachable by keyboard, to scroll a page taller than the screen.
    await expect(preview(page).getByRole("group", { name: "Pages" })).toHaveAttribute("tabindex", "0");

    // Sticky: still on screen after scrolling to the end of the editor.
    await page.getByRole("button", { name: "Add language" }).scrollIntoViewIfNeeded();
    await expect(sheets(page).first()).toBeInViewport({ ratio: 0.5 });
  } else {
    await expect(preview(page)).toBeHidden();
    await switcher.click();
    await expect(switcher).toHaveAttribute("aria-pressed", "true");
    await expect(preview(page)).toBeVisible();
    await expect(fullName(page)).toBeHidden();
    await expectNoSidewaysScroll(page);
    await show(page, "Edit");
    await expect(preview(page)).toBeHidden();
    await expect(fullName(page)).toBeVisible();
  }
});

test("flows a long profile onto a second sheet", async ({ page }) => {
  await signIn(page, newEmail());
  const sentence = "Coordinated the weekly release with the support team. ";

  await summary(page).fill(`${sentence.repeat(90)}Last words.`);
  await show(page, "Preview");

  await expect(sheets(page)).toHaveCount(2);
  await expect(sheets(page).nth(1)).toBeVisible();
  await expectNoSidewaysScroll(page);

  await show(page, "Edit");
  await summary(page).fill("Short again.");
  await show(page, "Preview");
  await expect(sheets(page)).toHaveCount(1);
});

test("draws the resume in the PDF's font", async ({ page }) => {
  await signIn(page, newEmail());
  await fullName(page).fill("Łukasz Nguyễn");
  // The name is bold and the summary is not, so two of the files are needed.
  await summary(page).fill("Planner in Gdańsk.");
  await show(page, "Preview");

  // Loaded, not merely asked for: a fallback would break lines differently.
  await expect
    .poll(() =>
      page.evaluate(async () => {
        await document.fonts.ready;
        const loaded = [...document.fonts].filter(
          (face) => face.family.includes("Gelasio") && face.status === "loaded",
        );
        return loaded.length;
      }),
    )
    .toBeGreaterThanOrEqual(2);
});
