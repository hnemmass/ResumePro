import { expect, type Page, test } from "@playwright/test";
import { expectNoSidewaysScroll, giveOwnAddress, newEmail, signIn } from "./helpers";

giveOwnAddress();

const saveStatus = (page: Page) => page.getByRole("main").getByRole("status");
const section = (page: Page, name: string) =>
  page.getByRole("region", { name, exact: true });

/** Sections whose entries open into a card. */
const CARD_SECTIONS = [
  {
    name: "Education",
    add: "Add education",
    remove: "Remove education",
    group: "Education 1",
    fields: { School: "City College", Qualification: "BSc Computing" },
    summary: "City College, BSc Computing",
  },
  {
    name: "Projects",
    add: "Add project",
    remove: "Remove project",
    group: "Project 1",
    fields: { "Project name": "Team handbook" },
    summary: "Team handbook",
  },
  {
    name: "Certifications",
    add: "Add certification",
    remove: "Remove certification",
    group: "Certification 1",
    fields: { Certification: "Scrum basics", Issuer: "Northwind Academy" },
    summary: "Scrum basics, Northwind Academy",
  },
] as const;

for (const { name, add, remove, group, fields, summary } of CARD_SECTIONS) {
  test(`adds, keeps and removes an entry under ${name}`, async ({ page }) => {
    await signIn(page, newEmail());
    const card = section(page, name).getByRole("group", { name: group });

    await section(page, name).getByRole("button", { name: add }).click();
    for (const [label, value] of Object.entries(fields)) {
      await card.getByRole("textbox", { name: label, exact: true }).fill(value);
    }
    await expect(saveStatus(page)).toHaveText("Saved");
    await page.reload();

    await expect(card).toContainText(summary);
    await card.getByRole("button", { name: /^Edit / }).click();
    await card.getByRole("button", { name: remove }).click();
    await card.getByRole("button", { name: "Confirm remove" }).click();
    await expect(card).toHaveCount(0);
    await expect(section(page, name).getByRole("button", { name: add })).toBeFocused();
    await expect(saveStatus(page)).toHaveText("Saved");
    await page.reload();

    await expect(section(page, name).getByRole("button", { name: add })).toBeEnabled();
    await expect(card).toHaveCount(0);
  });
}

/** Sections whose entries are a line each. */
const LINE_SECTIONS = [
  { name: "Skills", add: "Add skill", fields: { "Skill 1": "Ticketing" } },
  {
    name: "Languages",
    add: "Add language",
    fields: { "Language 1": "Spanish", "Level 1": "Fluent" },
  },
] as const;

for (const { name, add, fields } of LINE_SECTIONS) {
  test(`adds, keeps and removes an entry under ${name}`, async ({ page }) => {
    await signIn(page, newEmail());
    const box = (label: string) =>
      section(page, name).getByRole("textbox", { name: label, exact: true });
    const first = box(Object.keys(fields)[0]);

    await section(page, name).getByRole("button", { name: add }).click();
    await expect(first).toBeFocused();
    for (const [label, value] of Object.entries(fields)) await box(label).fill(value);
    await expect(saveStatus(page)).toHaveText("Saved");
    await page.reload();

    for (const [label, value] of Object.entries(fields)) {
      await expect(box(label)).toHaveValue(value);
    }
    await section(page, name).getByRole("button", { name: /^Remove / }).click();
    await section(page, name).getByRole("button", { name: "Confirm remove" }).click();
    await expect(first).toHaveCount(0);
    await expect(saveStatus(page)).toHaveText("Saved");
    await page.reload();

    await expect(section(page, name).getByRole("button", { name: add })).toBeEnabled();
    await expect(first).toHaveCount(0);
  });
}

test("keeps a project's bullets and a certification's date", async ({ page }) => {
  await signIn(page, newEmail());

  await page.getByRole("button", { name: "Add project" }).click();
  await page.getByLabel("Project name").fill("Team handbook");
  await section(page, "Projects").getByRole("button", { name: "Add bullet" }).click();
  await page.getByRole("textbox", { name: "Bullet 1" }).fill("Wrote the first draft.");
  await page.getByRole("button", { name: "Add certification" }).click();
  await page.getByLabel("Issue month").selectOption("05");
  await page.getByLabel("Issue year").fill("2023");
  await expect(saveStatus(page)).toHaveText("Saved");
  await expectNoSidewaysScroll(page);
  await page.reload();

  await page.getByRole("button", { name: "Edit Team handbook" }).click();
  await expect(page.getByRole("textbox", { name: "Bullet 1" })).toHaveValue(
    "Wrote the first draft.",
  );
  await page.getByRole("button", { name: "Edit certification" }).click();
  await expect(page.getByLabel("Issue month")).toHaveValue("05");
  await expect(page.getByLabel("Issue year")).toHaveValue("2023");
});

test("shows what is still missing as the profile fills up", async ({ page }) => {
  await signIn(page, newEmail());
  const progress = page.getByRole("progressbar", { name: "Profile progress" });
  const main = page.getByRole("main");

  await expect(progress).toHaveAttribute("value", "0");
  await expect(progress).toHaveAttribute("max", "8");
  await expect(main).toContainText("Still missing: contact, summary, experience");

  await page.getByRole("button", { name: "Add skill" }).click();
  await page.getByRole("textbox", { name: "Skill 1" }).fill("Ticketing");

  await expect(progress).toHaveAttribute("value", "1");
  await expect(main).not.toContainText("skills, projects");
  await expect(page.getByRole("button", { name: "Add a job" })).toBeDisabled();
});
