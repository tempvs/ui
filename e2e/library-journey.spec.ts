import { expect, test } from "@playwright/test";
import { buildFixture } from "./support/buildFixture";

let bundle: string;
test.beforeAll(async () => {
  bundle = await buildFixture("library-journey");
});

test("the Wall header opens the profile setup guide and reflects its progress", async ({ page }, testInfo) => {
  let statusReads = 0;
  await page.route(/\/$/, (route) => route.fulfill({
    contentType: "text/html",
    body: '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><script src="/library-fixture.js"></script>',
  }));
  await page.route("**/library-fixture.js", (route) => route.fulfill({ contentType: "text/javascript", body: bundle }));
  await page.route("**/api/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    let body: unknown = { content: [] };
    if (pathname === "/api/profile/profile/onboarding-status") {
      statusReads++;
      body = { personaCount: 1, itemCount: 1, sourcedItemCount: 0, connectionCount: 0 };
    } else if (pathname === "/api/profile/user-profile") {
      body = { id: "member-1", type: "USER" };
    } else if (pathname === "/api/profile/club-profile") {
      body = [{ id: "persona-1", type: "CLUB" }];
    }
    await route.fulfill({ json: body });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Your wall" })).toBeVisible();
  const header = page.locator(".tempvs-section-header");
  await expect(header.getByRole("progressbar", { name: "Profile setup" })).toHaveAttribute("aria-valuenow", "50");
  await header.getByRole("link", { name: "Profile setup" }).click();
  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByRole("progressbar", { name: "Profile setup" })).toHaveAttribute("aria-valuenow", "50");
  await expect(page.getByText("2 of 4 steps complete")).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Wall" })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const checklist = page.getByRole("region", { name: "Setup checklist" });
  const community = checklist.getByRole("button", { name: "Connect with the community" });
  await community.press("Enter");
  const detail = page.getByRole("region", { name: "Setup step details" });
  await expect(detail).toBeFocused();
  await expect(detail.getByRole("link", { name: "Explore clubs" })).toBeVisible();
  if (page.viewportSize()!.width < 992) {
    await expect(checklist).toBeHidden();
    await detail.getByRole("button", { name: "Back to setup checklist" }).click();
    await expect(community).toBeFocused();
  } else {
    await expect(community).toHaveAttribute("aria-current", "true");
  }
  await page.screenshot({ path: testInfo.outputPath("profile-guide.png"), fullPage: true });
  await page.getByRole("link", { name: "Back to Wall" }).click();
  await expect(page.getByRole("heading", { name: "Your wall" })).toBeVisible();
  await expect(header.getByRole("link", { name: "Profile setup" })).toBeVisible();
  await expect(header.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
  await expect(page.getByRole("heading", { name: "Find your community" })).toBeVisible();
  expect(statusReads).toBe(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("wall-profile-setup.png"), fullPage: true });
});

test("Library progress lives on the catalogue until completion and the guide remains available", async ({
  page,
}, testInfo) => {
  const progress = {
    learned: [
      "browse",
      "source",
      "workflow",
      "status",
      "review",
      "tasks",
      "publish",
    ],
    dismissedHints: [] as string[],
    hiddenAudiences: [] as string[],
  };
  let reads = 0;
  let writes = 0;
  await page.route((url) => ["/library", "/library/guide"].includes(url.pathname), (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><script src="/library-fixture.js"></script>',
    }),
  );
  await page.route("**/library-fixture.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: bundle }),
  );
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    let body: unknown = { content: [] };
    if (url.pathname === "/api/user/me")
      body = { userId: "library-learner", roles: ["LIBRARY_SCRIBE"] };
    else if (url.pathname === "/api/library/library")
      body = { roleRequests: [] };
    else if (url.pathname === "/api/library/library/onboarding") {
      if (route.request().method() === "PATCH") {
        writes++;
        const delta = route.request().postDataJSON();
        progress.learned = Array.from(
          new Set([...progress.learned, ...(delta.learned || [])]),
        );
        progress.dismissedHints = Array.from(
          new Set([
            ...progress.dismissedHints,
            ...(delta.dismissedHints || []),
          ]),
        );
      } else reads++;
      body = progress;
    }
    await route.fulfill({ json: body });
  });
  await page.goto("/library");
  await expect(page.getByText("7 of 8 topics learned")).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Library guide" })).toHaveAttribute("aria-valuenow", "88");
  await expect(page.getByRole("link", { name: "Library guide", exact: true })).toHaveAttribute("href", "/library/guide");
  await expect(page.getByRole("link", { name: "Continue Library guide" })).toHaveAttribute("href", "/library/guide?topic=proposal");
  await expect(page.getByRole("link", { name: "Browse periods" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Historical periods" })).toBeInViewport();
  await page.screenshot({
    path: testInfo.outputPath("library-guide.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.locator('a[href="/library/period/ancient"]').click();
  const plus = page.getByRole("button", { name: "Create source", exact: true });
  await expect(page.getByRole("progressbar", { name: "Library guide" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Library guide", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "All periods" })).toHaveAttribute("href", "/library");
  await expect(plus).toBeVisible();
  // A pulsing target deliberately never meets Playwright's stable-element check.
  await plus.evaluate((button) => button.scrollIntoView({ block: "center" }));
  const hint = page.locator(".dismissible-coachmark");
  await expect(hint).toHaveCount(1);
  await expect(hint).toContainText("Use + to propose a source");
  await expect(
    plus.locator(
      "xpath=ancestor::span[contains(@class,'coachmark-anchor')][1]",
    ),
  ).toHaveClass(/coachmark-anchor--visible/);
  expect(
    await plus.evaluate((button) => getComputedStyle(button).animationName),
  ).toBe("coachmark-attention-pulse");
  const pulse = await plus.evaluate((button) => {
    const tooltip = document.querySelector(".dismissible-coachmark")!;
    const frame = tooltip.querySelector(".dismissible-coachmark-frame")!;
    const message = tooltip.querySelector(".dismissible-coachmark-message")!;
    const close = tooltip.querySelector("button")!;
    const buttonAnimation = button.getAnimations()[0];
    const frameAnimation = frame.getAnimations()[0];
    const startDifference = Math.abs(
      Number(buttonAnimation.startTime) - Number(frameAnimation.startTime),
    );
    const duration = Number(buttonAnimation.effect!.getTiming().duration);
    buttonAnimation.pause();
    frameAnimation.pause();
    const samples = [0, duration / 2].map((time) => {
      buttonAnimation.currentTime = time;
      frameAnimation.currentTime = time;
      return {
        buttonScale: new DOMMatrix(getComputedStyle(button).transform).a,
        frameScale: new DOMMatrix(getComputedStyle(frame).transform).a,
        message: message.getBoundingClientRect().toJSON(),
        close: close.getBoundingClientRect().toJSON(),
        frame: frame.getBoundingClientRect().toJSON(),
      };
    });
    return { startDifference, samples };
  });
  expect(pulse.startDifference).toBeLessThan(1);
  expect(pulse.samples[0].buttonScale).toBeLessThan(
    pulse.samples[1].buttonScale,
  );
  expect(pulse.samples[0].frameScale).toBeGreaterThan(
    pulse.samples[1].frameScale,
  );
  expect(pulse.samples[0].message).toEqual(pulse.samples[1].message);
  expect(pulse.samples[0].close).toEqual(pulse.samples[1].close);
  for (const sample of pulse.samples) {
    expect(sample.frame.left).toBeGreaterThanOrEqual(0);
    expect(sample.frame.right).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
  const box = await hint.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.screenshot({
    path: testInfo.outputPath("library-plus-hint.png"),
    fullPage: true,
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(
    await hint
      .locator(".dismissible-coachmark-frame")
      .evaluate((frame) => getComputedStyle(frame).animationName),
  ).toBe("none");
  expect(
    await plus.evaluate((button) => getComputedStyle(button).animationName),
  ).toBe("none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect
    .poll(() =>
      hint
        .locator(".dismissible-coachmark-frame")
        .evaluate((frame) => getComputedStyle(frame).animationName),
    )
    .toBe("coachmark-frame-pulse");
  await page.getByRole("button", { name: "Dismiss hint" }).click();
  await expect(hint).toHaveCount(0);
  expect(
    await plus.evaluate((button) => getComputedStyle(button).animationName),
  ).toBe("none");
  await expect.poll(() => writes).toBe(1);
  await page.getByRole("link", { name: "All periods" }).click();
  await expect(page.getByText("7 of 8 topics learned")).toBeVisible();
  expect(reads).toBe(1);
  expect(progress.dismissedHints).toContain("proposal");
  await expect(page.getByRole("link", { name: "Pending proposals", exact: true })).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const progressFill = page.getByRole("progressbar", { name: "Library guide" }).locator("span");
  await expect(progressFill).toHaveCSS("transition-duration", "0s");
  await page.getByRole("link", { name: "Continue Library guide" }).click();
  await expect(page).toHaveURL(/\/library\/guide\?topic=proposal$/);
  const topics = page.getByRole("region", { name: "Library topics" });
  const proposalTopic = topics.getByRole("button", { name: "Propose or amend a source Next topic" });
  const topicDetail = page.getByRole("region", { name: "Library topic details" });
  await expect(topicDetail).toBeFocused();
  await expect(topicDetail.getByRole("heading", { name: "Propose or amend a source" })).toBeVisible();
  await expect(topicDetail.getByRole("link", { name: "Choose a period" })).toHaveAttribute("href", "/library#library-periods");
  await page.locator(".guide-workspace").screenshot({ path: testInfo.outputPath("library-guide-workspace.png") });
  if (page.viewportSize()!.width < 992) {
    await expect(topics).toBeHidden();
    await topicDetail.getByRole("button", { name: "Back to Library topics" }).click();
    await expect(proposalTopic).toBeFocused();
    await proposalTopic.press("Enter");
  }
  const acknowledge = topicDetail.getByRole("button", { name: "I already know this" });
  await acknowledge.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
  await expect(page.getByText(/Library guide complete/)).toBeVisible();
  await expect(topicDetail).toBeFocused();
  await expect.poll(() => writes).toBe(2);
  expect(reads).toBe(1);
  await page.getByRole("link", { name: "All periods" }).click();
  await expect(page.getByRole("heading", { name: "Historical periods" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Library setup progress" })).toHaveCount(0);
  await page.getByRole("link", { name: "Library guide", exact: true }).click();
  await expect(page.getByText("8 of 8 topics learned")).toBeVisible();
  await page.reload();
  await expect(page.getByText("8 of 8 topics learned")).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
  expect(reads).toBe(2);
  expect(writes).toBe(2);
});
