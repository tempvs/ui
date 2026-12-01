import { expect, test } from "@playwright/test";

test("public landing explains Tempvs and offers authentication", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Welcome to Tempvs!" })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
});

test("public discovery pages stay reachable without a member session", async ({ page }) => {
  for (const path of ["/clubs", "/events", "/library", "/map"]) {
    await page.goto(path);
    await expect(page.locator("main, .page-layout-content, .map-page").first()).toBeVisible();
  }
  await page.goto("/library/guide");
  await expect(page.getByRole("heading", { name: "Library guide" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Library topics" })).toBeVisible();
});

test("member setup returns to the original Library page and guides creation through the source picker", async ({ page }) => {
  const account = { userId: "setup-member", roles: [] };
  const member = { id: "member-profile", userId: account.userId, type: "USER", firstName: "Ada", lastName: "Example" };
  const persona = {
    id: "persona", userId: account.userId, type: "CLUB", alias: "ancient-ada", firstName: "Ancient Ada", period: "ANCIENT",
    from: { year: 4, era: "BC" }, to: { year: 4, era: "AD" },
  };
  const collection = { id: "collection", name: "My kit" };
  const item = { id: "first-item", name: "Shoes", itemGroup: collection, period: "ANCIENT", sources: [] as string[] };
  const otherItems = Array.from({ length: 18 }, (_, index) => ({
    ...item, id: `buckle-${index}`, name: `Shoe buckle ${index + 1}`, sources: ["other-source"],
  }));
  const source = {
    id: "shoes-source", name: "Excavated shoes", type: "ARCHAEOLOGICAL", description: "Shoes found during an excavation.",
    from: { year: 1, era: "BC" }, to: { year: 1, era: "AD" }, heldAtPlaceName: "Museum Store",
  };
  let hasMember = false;
  let hasPersona = false;
  let hasCollection = false;
  let hasItem = false;
  let failProfileRead = false;

  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const post = route.request().method() === "POST";
    if (path === "/api/user/me") return route.fulfill({ json: account });
    if (path === "/api/profile/profile" && failProfileRead) {
      return route.fulfill({ status: 503, json: {} });
    }
    if (path === "/api/profile/profile" || path === "/api/profile/user-profile") {
      if (post) hasMember = true;
      return route.fulfill(hasMember ? { json: member } : { status: 404, json: {} });
    }
    if (path === "/api/profile/club-profile") {
      if (post) {
        hasPersona = true;
        return route.fulfill({ status: 201, json: persona });
      }
      return route.fulfill({ json: hasPersona ? [persona] : [] });
    }
    if (path === "/api/profile/profile/ancient-ada") return route.fulfill({ json: persona });
    if (path.endsWith("/private-pin")) return route.fulfill({ status: 404, json: {} });
    if (path.endsWith("/onboarding-status")) {
      return route.fulfill({ json: {
        personaCount: Number(hasPersona), itemCount: Number(hasItem), sourcedItemCount: item.sources.length, connectionCount: 0,
      } });
    }
    if (path === "/api/stash/group/profile/persona") {
      if (post) {
        hasCollection = true;
        return route.fulfill({ status: 201, json: collection });
      }
      return route.fulfill({ json: { groups: hasCollection ? [collection] : [] } });
    }
    if (path === "/api/stash/group/collection/item") {
      if (post) hasItem = true;
      return route.fulfill({ json: post ? item : { content: hasItem ? [...otherItems, item] : [] } });
    }
    if (path === "/api/stash/item/first-item") return route.fulfill({ json: item });
    if (path === "/api/stash/item/first-item/source/shoes-source" && post) {
      item.sources = [source.id];
      return route.fulfill({ json: item });
    }
    if (path === "/api/library/source/find") return route.fulfill({ json: { content: [source] } });
    if (path === "/api/library/source") return route.fulfill({ json: [source] });
    if (path === "/api/library/source/shoes-source") return route.fulfill({ json: source });
    if (path.endsWith("/marker")) return route.fulfill({ json: [] });
    return route.fulfill({ json: { content: [] } });
  });

  const destination = "/library/period/ancient?tab=research#sources";
  await page.goto(destination);
  await expect(page).toHaveURL(/\/profile\?returnTo=/);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(destination);
  await page.getByLabel("First name").fill("Ada");
  await page.getByLabel("Last name").fill("Example");
  await page.getByRole("button", { name: "Create profile", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${destination.replace("?", "\\?")}$`));

  failProfileRead = true;
  await page.goto("/profile");
  await expect(page.getByText("We couldn’t load this profile right now.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create profile", exact: true })).toHaveCount(0);
  failProfileRead = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("link", { name: "Setup progress" })).toBeVisible();

  await page.goto("/?setup=1");
  await expect(page).toHaveURL(/\/setup$/);
  await page.getByRole("link", { name: "Back to Wall" }).click();
  await expect(page.getByRole("heading", { name: "Your wall" })).toBeVisible();
  await page.getByRole("link", { name: "Profile setup" }).click();
  await expect(page).toHaveURL(/\/setup$/);
  await page.getByRole("link", { name: "Create reenactment profile" }).click();
  const personaForm = page.getByRole("dialog");
  await personaForm.getByLabel("Name").fill("Ancient Ada");
  await personaForm.getByLabel("Period").selectOption("ANCIENT");
  await personaForm.getByRole("button", { name: "Create reenactment profile" }).click();
  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByText("1 of 4 steps complete")).toBeVisible();

  await page.getByRole("link", { name: "Add an item" }).click();
  await page.getByLabel("Collection name").fill("My kit");
  await page.getByRole("dialog").getByRole("button", { name: "Create collection" }).click();
  await page.getByLabel("Item name").fill("Shoes");
  await page.getByRole("dialog").getByRole("button", { name: "Add item" }).click();
  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByText("2 of 4 steps complete")).toBeVisible();

  await page.getByRole("button", { name: "Add a Library source" }).click();
  const sourcePicker = page.getByRole("dialog", { name: "Link existing sources from the library" });
  const sourceResults = sourcePicker.getByRole("region", { name: "Library source results" });
  const sourceRow = sourceResults.getByRole("button", { name: /Excavated shoes/ });
  await sourceRow.click();
  const sourcePreview = sourcePicker.getByRole("region", { name: "Source preview" });
  await expect(sourcePreview.getByText("Within your reenactment profile’s years.")).toBeVisible();
  await expect(sourcePreview.getByText("Museum Store")).toBeVisible();
  expect(item.sources).toHaveLength(0);
  if (page.viewportSize()!.width < 992) {
    await expect(sourceResults).toBeHidden();
    await sourcePreview.getByRole("button", { name: "Back to source results" }).click();
    await expect(sourceRow).toBeFocused();
    await sourceRow.click();
  }
  await sourcePicker.getByRole("button", { name: "Link Excavated shoes" }).click();
  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByText("3 of 4 steps complete")).toBeVisible();

  await page.goto("/profile/ancient-ada");
  await expect(page.getByRole("heading", { name: "Reenactment profile" })).toBeVisible();
  await page.getByRole("link", { name: "Owned items" }).click();
  const stash = page.getByRole("region", { name: "Browse stash" });
  const filter = stash.getByPlaceholder("Filter items");
  await filter.fill("sho");
  await expect(filter).toHaveValue("sho");
  const shoes = stash.getByRole("button", { name: /^Shoes / });
  await shoes.scrollIntoViewIfNeeded();
  const browsePosition = await page.evaluate(() => window.scrollY);
  await shoes.press("Enter");
  const details = page.getByRole("region", { name: "Stash details" });
  await expect(details).toBeFocused();
  await expect(details.getByRole("heading", { name: "Shoes" })).toBeVisible();
  if (page.viewportSize()!.width < 992) {
    await expect(stash).toBeHidden();
    await details.getByRole("button", { name: "Back to items" }).click();
    await expect(shoes).toBeFocused();
    await expect(filter).toHaveValue("sho");
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(browsePosition, 0);
    await expect(stash.getByRole("button", { name: /My kit/ })).toHaveAttribute("aria-pressed", "true");
    await shoes.click();
  }
  await details.getByRole("link", { name: "Open item" }).click();
  await expect(page.getByRole("region", { name: "Evidence" }).getByRole("button", { name: "Add source" })).toBeVisible();
  await page.getByRole("button", { name: "Back to items" }).click();
  await expect(filter).toHaveValue("sho");
  await expect(shoes).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(browsePosition, 0);
  await page.goto("/library/source/shoes-source");
  await expect(page.getByRole("heading", { name: "Excavated shoes" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Source facts" }).getByText("Museum Store")).toBeVisible();
});
