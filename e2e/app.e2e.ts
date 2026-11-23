import { expect, test } from "@playwright/test";

const tinyPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADklEQVR4nGNgaPjP8B8ABgICf9nUw9MAAAAASUVORK5CYII=",
  "base64",
);

test("Home is shown once, with an About path back to it", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Find the anime behind the frame." })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#home-heading")).toBeFocused();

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
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#dashboard-heading")).toBeFocused();

  const input = page.locator('input[type="file"]');
  await input.setInputFiles({
    name: "sample.png",
    mimeType: "image/png",
    buffer: tinyPng,
  });
  await expect(page.getByText("sample.png", { exact: true })).toBeVisible();
  await expect(page.getByRole("status").getByText("1 image added.")).toBeVisible();

  await page.reload();
  await expect(page.getByText("sample.png", { exact: true })).toBeVisible();

  await input.setInputFiles({
    name: "sample-copy.png",
    mimeType: "image/png",
    buffer: tinyPng,
  });
  await expect(page.getByRole("status").getByText(/0 images added\. Skipped: sample-copy\.png — duplicate\./)).toBeVisible();
  await expect(page.getByText("sample-copy.png", { exact: true })).toHaveCount(0);
});

test("duplicate intake is explained, removed frames can be undone, and secondary actions stay disclosed", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Choose images" })).toBeEnabled();
  await page.locator('input[type="file"]').setInputFiles([
    {
      name: "restore-me.png",
      mimeType: "image/png",
      buffer: tinyPng,
    },
    {
      name: "duplicate.png",
      mimeType: "image/png",
      buffer: tinyPng,
    },
  ]);

  await expect(page.getByRole("status").getByText(
    "1 image added. Skipped: duplicate.png — duplicate.",
  )).toBeVisible();
  await expect(page.getByText("restore-me.png", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Remove restore-me.png" }).click();
  await expect(page.getByText("Removed restore-me.png")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("restore-me.png", { exact: true })).toBeVisible();
  await expect(page.getByText("Removed restore-me.png")).toHaveCount(0);

  await page.reload();
  await expect(page.getByText("restore-me.png", { exact: true })).toBeVisible();
  await page.locator("summary").filter({ hasText: "More" }).first().click();
  await expect(page.getByRole("button", { name: "Copy all titles" })).toBeDisabled();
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
  let settings = page.getByRole("dialog");
  await expect(settings.getByRole("heading", { name: "Search settings" })).toBeVisible();
  await expect(settings.getByText("Candidates per frame")).toBeVisible();
  await expect(settings).toHaveAttribute("data-slot", "dialog-content");
  const candidateMode = settings.getByRole("radiogroup", { name: "Candidate mode" });
  await expect(candidateMode.getByRole("radio", { name: "All scenes" })).toBeChecked();
  await candidateMode.getByRole("radio", { name: "All scenes" }).focus();
  await candidateMode.getByRole("radio", { name: "All scenes" }).press("ArrowRight");
  await expect(candidateMode.getByRole("radio", { name: "Unique titles" })).toBeChecked();
  await expect(settings.getByRole("combobox", { name: "Delay between searches" })).toHaveCount(0);
  await settings.locator("summary").filter({ hasText: "Advanced search & image settings" }).click();
  await expect(settings.getByRole("combobox", { name: "Searches at once" })).toContainText("1 search");
  const spacing = settings.getByRole("combobox", { name: "Delay between searches" });
  await spacing.click();
  await page.getByRole("option", { name: "7.5 seconds" }).click();
  await expect(spacing).toContainText("7.5 seconds");
  await settings.locator('[data-slot="dialog-footer"]').getByRole("button", { name: "Close" }).click();

  await page.reload();
  await expect(page.getByRole("button", { name: "Choose images" })).toBeEnabled();
  await page.getByRole("button", { name: "Settings" }).click();
  settings = page.getByRole("dialog");
  await expect(settings.getByRole("radiogroup", { name: "Candidate mode" }).getByRole("radio", { name: "Unique titles" })).toBeChecked();
  await settings.locator("summary").filter({ hasText: "Advanced search & image settings" }).click();
  await expect(settings.getByRole("combobox", { name: "Delay between searches" })).toContainText("7.5 seconds");
  await settings.locator('[data-slot="dialog-footer"]').getByRole("button", { name: "Close" }).click();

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
  await expect(details.getByText(/Episode 4 · 1:23 · 97\.0% similarity estimate/)).toBeVisible();
  await expect(page.getByText("97.0% est.")).toBeVisible();
  await expect(page).toHaveURL(/#result\/[^/?#]+$/);
  await page.reload();
  await expect(page.getByRole("dialog").getByText("Test Anime")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("failed API searches can be retried successfully", async ({ page }) => {
  let requests = 0;
  await page.route("https://api.trace.moe/search**", async (route) => {
    requests += 1;
    if (requests === 1) {
      await route.fulfill({ status: 400, body: "Bad request" });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        result: [{
          anilist: { id: 456, title: { english: "Recovered Anime" } },
          episode: 1,
          from: 12,
          similarity: 0.91,
        }],
      }),
    });
  });

  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Choose images" })).toBeEnabled();
  await page.getByRole("button", { name: "Settings" }).click();
  const settings = page.getByRole("dialog");
  await settings.locator("summary").filter({ hasText: "Advanced search & image settings" }).click();
  await settings.getByRole("combobox", { name: "Delay between searches" }).click();
  await page.getByRole("option", { name: "2.5 seconds" }).click();
  await settings.locator('[data-slot="dialog-footer"]').getByRole("button", { name: "Close" }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "retry-me.png",
    mimeType: "image/png",
    buffer: tinyPng,
  });
  await page.getByRole("button", { name: "Search frames" }).click();
  await expect(page.getByText("The search service could not read this response. Try this frame again.")).toBeVisible();
  await page.getByRole("button", { name: "Retry retry-me.png" }).click();
  await expect(page.getByRole("heading", { name: "Recovered Anime" })).toBeVisible({ timeout: 20_000 });
  expect(requests).toBe(2);
});

test("an in-flight search can be stopped and retried", async ({ page }) => {
  let requests = 0;
  let markFirstRequestStarted: () => void = () => {};
  let releaseFirstRequest: () => void = () => {};
  const firstRequestStarted = new Promise<void>((resolve) => { markFirstRequestStarted = resolve; });
  const firstRequestGate = new Promise<void>((resolve) => { releaseFirstRequest = resolve; });
  const success = {
    result: [{
      anilist: { id: 789, title: { english: "Stopped Then Found" } },
      episode: 2,
      from: 31,
      similarity: 0.93,
    }],
  };
  await page.route("https://api.trace.moe/search**", async (route) => {
    requests += 1;
    if (requests === 1) {
      markFirstRequestStarted();
      await firstRequestGate;
      try {
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(success) });
      } catch {
        // Stop may already have aborted this intercepted request.
      }
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(success) });
  });

  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Choose images" })).toBeEnabled();
  await page.getByRole("button", { name: "Settings" }).click();
  const settings = page.getByRole("dialog");
  await settings.locator("summary").filter({ hasText: "Advanced search & image settings" }).click();
  await settings.getByRole("combobox", { name: "Delay between searches" }).click();
  await page.getByRole("option", { name: "2.5 seconds" }).click();
  await settings.locator('[data-slot="dialog-footer"]').getByRole("button", { name: "Close" }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "stop-me.png",
    mimeType: "image/png",
    buffer: tinyPng,
  });
  await page.getByRole("button", { name: "Search frames" }).click();
  await firstRequestStarted;
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(page.getByText("Stopped · retry available")).toBeVisible();
  releaseFirstRequest();

  await page.getByRole("button", { name: "Retry stop-me.png" }).click();
  await expect(page.getByRole("heading", { name: "Stopped Then Found" })).toBeVisible();
  expect(requests).toBe(2);
});

test("the Dashboard fits a narrow mobile viewport without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Scene Search Workspace" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose images" })).toBeEnabled();
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasHorizontalOverflow).toBe(false);

  await page.getByRole("button", { name: "Settings" }).click();
  const settings = page.getByRole("dialog");
  await expect(settings.getByRole("heading", { name: "Search settings" })).toBeVisible();
  await expect(settings).toHaveAttribute("data-slot", "sheet-content");
  const drawerClose = settings.locator('[data-slot="sheet-footer"]').getByRole("button", { name: "Close" });
  await expect(drawerClose).toBeVisible();
  const drawerBounds = await settings.boundingBox();
  expect(drawerBounds).not.toBeNull();
  expect(drawerBounds!.y).toBeGreaterThanOrEqual(0);
  expect(drawerBounds!.y + drawerBounds!.height).toBeLessThanOrEqual(844);
  await expect(settings.locator('[data-slot="settings-body"]')).toBeVisible();
});
