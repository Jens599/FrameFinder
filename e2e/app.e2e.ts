import { expect, test } from "@playwright/test";

const tinyPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADklEQVR4nGNgaPjP8B8ABgICf9nUw9MAAAAASUVORK5CYII=",
  "base64",
);

test("Home is shown once, with an About path back to it", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Find the anime behind the frame." })).toBeVisible();

  await page.getByRole("button", { name: "Open app" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Scene Search Workspace" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("framefinder_visited"))).toBe("true");

  await page.goto("/");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole("link", { name: "About" }).click();
  await expect(page).toHaveURL(/\/\?about=1$/);
  await expect(page.getByRole("heading", { name: "Find the anime behind the frame." })).toBeVisible();
});

test("image intake persists in IndexedDB and duplicate files are skipped", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Scene Search Workspace" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose images" })).toBeEnabled();

  const input = page.locator('input[type="file"]');
  await input.setInputFiles({
    name: "sample.png",
    mimeType: "image/png",
    buffer: tinyPng,
  });
  await expect(page.getByText("sample.png", { exact: true })).toBeVisible();
  await expect(page.getByText("1 added · 0 skipped")).toBeVisible();

  await page.reload();
  await expect(page.getByText("sample.png", { exact: true })).toBeVisible();

  await input.setInputFiles({
    name: "sample-copy.png",
    mimeType: "image/png",
    buffer: tinyPng,
  });
  await expect(page.getByText("0 added · 1 skipped")).toBeVisible();
  await expect(page.getByText("sample-copy.png", { exact: true })).toHaveCount(0);
});

test("settings dialog is usable and session clearing removes stored frames", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Choose images" })).toBeEnabled();
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({
    name: "clear-me.png",
    mimeType: "image/png",
    buffer: tinyPng,
  });
  await expect(page.getByText("clear-me.png", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Settings" }).click();
  const settings = page.getByRole("dialog");
  await expect(settings.getByRole("heading", { name: "Search settings" })).toBeVisible();
  await expect(settings.getByText("Candidates per frame")).toBeVisible();
  await settings.getByRole("button", { name: "Done" }).click();

  await page.getByRole("button", { name: "Clear session" }).click();
  const confirm = page.getByRole("dialog");
  await expect(confirm.getByRole("heading", { name: "Clear this session?" })).toBeVisible();
  await confirm.getByRole("button", { name: "Clear session" }).click();
  await expect(page.getByText("No frames yet. Add screenshots or paste an image.")).toBeVisible();
});

test("search results flow through the trace.moe pipeline into frame details", async ({ page }) => {
  let requests = 0;
  await page.route("https://api.trace.moe/search**", async (route) => {
    requests += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        result: [{
          anilist: { id: 123, title: { english: "Test Anime" }, isAdult: false },
          episode: 4,
          from: 83.5,
          similarity: 0.97,
          image: "https://cdn.example.test/preview.jpg",
        }],
      }),
    });
  });

  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Choose images" })).toBeEnabled();
  await page.locator('input[type="file"]').setInputFiles({
    name: "search-me.png",
    mimeType: "image/png",
    buffer: tinyPng,
  });
  await expect(page.getByText("search-me.png", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Search frames" }).click();
  await expect(page.getByRole("heading", { name: "Test Anime" })).toBeVisible();
  expect(requests).toBe(1);
  await page.getByRole("button", { name: "Details" }).click();
  const details = page.getByRole("dialog");
  await expect(details.getByText("Test Anime")).toBeVisible();
  await expect(details.getByText(/Episode 4 · 1:23 · 97\.0%/)).toBeVisible();
});
