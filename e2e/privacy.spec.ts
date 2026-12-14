import { expect, test } from "@playwright/test";

test("anyone can read the privacy page from the front pages", async ({ page }) => {
  for (const start of ["/", "/sign-in"]) {
    await page.goto(start);
    await page.getByRole("link", { name: "Privacy" }).click();

    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy");
    await expect(page.getByText("24 months")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "resumepro_services@outlook.com" }),
    ).toHaveAttribute("href", "mailto:resumepro_services@outlook.com");
  }
});
