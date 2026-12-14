import { expect, test } from "@playwright/test";
import { buildFixture } from "./support/buildFixture";

let bundle: string;
test.beforeAll(async () => {
  bundle = await buildFixture("stash-collection");
});

for (const isOwner of [false, true]) {
  test(`collection badges stay inside their tiles for the ${isOwner ? "owner" : "visitor"}`, async ({ page }) => {
    const userId = isOwner ? "owner" : "visitor";
    const profile = { id: "persona", userId: "owner", type: "CLUB", firstName: "Ada", period: "ANCIENT" };
    const collection = { id: "gear", name: "Gear" };
    const items = [
      { id: "shoes", name: "Leather shoes with decorative stitching", description: "Based on an excavated example", classification: "FOOTWEAR" },
      { id: "belt", name: "Leather belt", classification: "ACCESSORY" },
    ].map(item => ({ ...item, itemGroup: collection, period: "ANCIENT", sources: [] }));
    const itemLoad = Promise.withResolvers<void>();

    await page.route("**/stash/persona?group=gear", route => route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><script src="/stash-collection.js"></script>',
    }));
    await page.route("**/stash-collection.js", route => route.fulfill({ contentType: "text/javascript", body: bundle }));
    await page.route("**/collection-photo.svg", route => route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#d3bea0"/></svg>',
    }));
    await page.route("**/api/**", route => {
      const { pathname } = new URL(route.request().url());
      switch (pathname) {
        case "/api/user/me": return route.fulfill({ json: { userId, roles: [] } });
        case "/api/profile/profile": return route.fulfill({ json: { id: "member", userId, type: "USER", firstName: "Ada" } });
        case "/api/profile/profile/persona": return route.fulfill({ json: profile });
        case "/api/stash/group/profile/persona": return route.fulfill({ json: { groups: [collection] } });
        case "/api/stash/group/gear/item": return itemLoad.promise.then(() => route.fulfill({ json: { content: items } }));
        case "/api/stash/group/gear/marker": return route.fulfill({ json: [] });
        case "/api/images/item-group/gear": return route.fulfill({ json: { content: [{ id: "photo", url: "/collection-photo.svg" }] } });
        default: return route.fulfill({ json: { content: [] } });
      }
    });

    await page.goto("/stash/persona?group=gear");
    await expect(page.getByText("Loading items…", { exact: true })).toBeVisible();
    itemLoad.resolve();
    const tiles = page.locator(".stash-item-list-card");
    await expect(tiles).toHaveCount(2);
    await expect(page.getByTitle("Add arrow", { exact: true })).toHaveCount(isOwner ? 2 : 0);

    const viewport = page.viewportSize()!;
    for (const width of [viewport.width, 320]) {
      await page.setViewportSize({ ...viewport, width });
      for (const tile of await tiles.all()) {
        const badges = tile.locator(".stash-meta-row > span");
        await expect(badges).toHaveCount(5);
        const bounds = (await tile.boundingBox())!;
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
        for (const badge of await badges.all()) {
          const label = await badge.innerText();
          const badgeBounds = (await badge.boundingBox())!;
          expect(badgeBounds.x, `${label} left edge at ${width}px`).toBeGreaterThan(bounds.x);
          expect(badgeBounds.x + badgeBounds.width, `${label} right edge at ${width}px`).toBeLessThan(bounds.x + bounds.width);
          expect(badgeBounds.y + badgeBounds.height, `${label} bottom edge at ${width}px`).toBeLessThan(bounds.y + bounds.height);
        }
      }
    }

    const filter = page.getByPlaceholder("Filter items");
    await filter.fill("Helmet");
    await expect(page.getByText("No items match this filter.")).toBeVisible();
    await filter.clear();

    const shoes = page.getByRole("button", { name: /Leather shoes/ });
    await shoes.focus();
    await expect(shoes).toBeFocused();
    await shoes.press("Enter");
    await expect(page).toHaveURL(/\/stash\/persona\/items\/shoes\?group=gear$/);
  });
}
