import { expect, test } from "@playwright/test";

test("public Library breadcrumb period names omit date guidance", async ({ page }) => {
  await page.goto("/library/period/interwar");
  await expect(page.getByRole("link", { name: "Interwar", exact: true }).first()).toBeVisible();
  const toggle = page.getByRole("button", { name: "Switch period" });
  await toggle.press("Enter");
  const options = page.getByRole("group", { name: "Switch period" });
  await expect(options.getByRole("link", { name: "Early modern", exact: true })).toBeVisible();
  await expect(options.getByRole("link", { name: "Interwar", exact: true })).toHaveAttribute("aria-current", "true");
  await expect(options).not.toContainText(/\d/);

  const optionsBounds = (await options.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(optionsBounds.x).toBeGreaterThanOrEqual(0);
  expect(optionsBounds.x + optionsBounds.width).toBeLessThanOrEqual(viewport.width);
  expect(optionsBounds.y + optionsBounds.height).toBeLessThanOrEqual(viewport.height);
  if (viewport.width < 768) expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  await expect(options.getByRole("link").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(options).toHaveCount(0);
  await expect(toggle).toBeFocused();

  await toggle.click();
  await options.getByRole("link", { name: "Early modern", exact: true }).click();
  await expect(page).toHaveURL(/\/library\/period\/renaissance$/);
});

for (const path of ["/clubs", "/events"]) {
  test(`public ${path} period filters omit date guidance`, async ({ page }) => {
    await page.goto(path);
    const filters = page.locator(".catalogue-search-filters, .event-search-filters");
    await filters.locator(".catalogue-filter-disclosure > summary").click();
    await expect(filters.getByRole("checkbox", { name: "Interwar", exact: true })).toBeVisible();
    await expect(filters.getByRole("checkbox", { name: "Modern / pre-WWI", exact: true })).toBeVisible();
    await expect(filters.locator(".period-multi-select-checkboxes")).not.toContainText(/\d/);
    // Keyboard focus keeps the accessible tooltip open while asynchronous
    // catalogue results can shift the filter under a stationary mouse pointer.
    await filters.getByRole("checkbox", { name: "Interwar", exact: true }).focus();
    const tooltip = page.getByRole("tooltip").filter({ hasText: /^1918–1939$/ });
    await expect(tooltip).toBeVisible();
    const labelBounds = (await filters.getByText("Interwar", { exact: true }).boundingBox())!;
    const tooltipBounds = (await tooltip.boundingBox())!;
    const gap = tooltipBounds.x - labelBounds.x - labelBounds.width;
    expect(gap).toBeGreaterThan(16);
    expect(gap).toBeLessThan(40);
  });
}
