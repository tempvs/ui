import { expect, test } from "@playwright/test";

test("a shared map on a profile wall keeps its size as the preview loads", async ({
  page,
}) => {
  const profile = { id: "recipient", firstName: "Marcus", type: "USER" };
  const mapReference = {
    placeName: "Rome",
    latitude: 41.9,
    longitude: 12.5,
    radiusKm: 25,
    entityTypes: ["SOURCE"],
    scope: { type: "PROFILE", id: "sender" },
  };
  let releaseProjection!: () => void;
  const projectionGate = new Promise<void>((resolve) => {
    releaseProjection = resolve;
  });
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(
      "/api/public/map/",
      "/api/map/",
    );
    if (path === "/api/user/me")
      return route.fulfill({ status: 401, json: {} });
    if (path === "/api/profile/profile/recipient")
      return route.fulfill({ json: profile });
    if (path === "/api/post/posts") {
      return route.fulfill({
        json: {
          content: [{
            id: "post-1",
            authorProfileId: "sender",
            content: "Here is the map I shared.",
            createdAt: "2026-01-01T00:00:00.000Z",
            mapReference,
          }],
        },
      });
    }
    if (path === "/api/map/projections/profile/sender") {
      await projectionGate;
      return route.fulfill({
        json: {
          scope: "PROFILE",
          id: "sender",
          markers: [{
            entityType: "SOURCE",
            entityId: "source-1",
            locationRole: "DISCOVERED_AT",
            label: "Roman source",
            placeId: "rome",
            placeName: "Rome",
            latitude: 41.9,
            longitude: 12.5,
          }],
          connections: [],
        },
      });
    }
    if (path === "/api/images/lookup") {
      return route.fulfill({
        json: {
          content: request.postDataJSON().resources.map((resource: object) => ({
            ...resource,
            image: { id: "source-image", thumbnailUrl: "/map-post-thumbnail.svg" },
          })),
        },
      });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  await page.route("**/map-post-thumbnail.svg", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"/>',
    }),
  );

  try {
    await page.goto("/profile/recipient");
    if ((page.viewportSize()?.width ?? 0) < 768) {
      await page.getByRole("button", { name: "Posts Load posts and comments" }).click();
    }
    const attachment = page.getByRole("region", { name: "Map: Rome" });
    const frame = attachment.getByTestId("map-preview-frame");
    const frameHeight = await page.locator("html").evaluate((element) =>
      `${16.5 * Number.parseFloat(getComputedStyle(element).fontSize)}px`,
    );
    await expect(frame).toHaveCSS("height", frameHeight);
    await frame.scrollIntoViewIfNeeded();
    const initialHeight = await attachment.evaluate((element) =>
      element.getBoundingClientRect().height,
    );
    releaseProjection();

    const thumbnail = frame.locator("img");
    await expect(thumbnail).toBeVisible();
    await expect(thumbnail).toHaveJSProperty("naturalHeight", 500);
    await expect(thumbnail).toHaveCSS("position", "absolute");
    await expect(frame.locator("canvas")).toHaveJSProperty(
      "height",
      await frame.evaluate((element) => element.clientHeight),
    );
    await expect(frame).toHaveCSS("height", frameHeight);
    expect(await attachment.evaluate((element) =>
      element.getBoundingClientRect().height,
    )).toBe(initialHeight);

    const openMap = attachment.getByRole("button", { name: "Open shared map: Rome" });
    await openMap.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(openMap).toBeFocused();
  } finally {
    releaseProjection();
  }
});
