import { expect, test } from "@playwright/test";

test("event details highlight the next date and organizers review applications in a workspace", async ({ page }) => {
  const account = { userId: "organizer", roles: [] };
  const member = { id: "member", type: "USER", userId: account.userId, firstName: "Ada" };
  const organizer = { id: "host", type: "CLUB", userId: account.userId, firstName: "Ada Historic" };
  const applicant = { id: "applicant", type: "CLUB", firstName: "Robin Recruit" };
  const occurrence = {
    id: "next-field-day", eventId: "field-day", status: "SCHEDULED",
    startsAt: "2027-02-06T14:00:00Z", endsAt: "2027-02-06T18:00:00Z", timeZone: "UTC",
  };
  const event = {
    id: "field-day", name: "Field day", ownerProfileId: organizer.id, adminProfileIds: [],
    periods: ["ANCIENT"], schedule: { kind: "RECURRING", timeZone: "UTC" },
    venuePlaceName: "Town Hall", venueVisibility: "PUBLIC", upcomingOccurrences: [occurrence],
  };
  const application = {
    id: "application", eventId: event.id, occurrenceId: occurrence.id,
    applicantType: "PROFILE", profileId: applicant.id, status: "PENDING", attendees: [],
  };
  let approved = false;

  await page.route("**/api/**", (route) => {
    const { pathname } = new URL(route.request().url());
    switch (pathname) {
      case "/api/user/me": return route.fulfill({ json: account });
      case "/api/profile/profile":
      case "/api/profile/user-profile": return route.fulfill({ json: member });
      case "/api/profile/club-profile": return route.fulfill({ json: [organizer] });
      case "/api/profile/profile/host": return route.fulfill({ json: organizer });
      case "/api/profile/profile/applicant": return route.fulfill({ json: applicant });
      case "/api/events/field-day": return route.fulfill({ json: event });
      case "/api/events/field-day/private-pin": return route.fulfill({ json: null });
      case "/api/events/field-day/application-state": return route.fulfill({ json: { application: null } });
      case "/api/events/field-day/applications": return route.fulfill({ json: { content: approved ? [] : [application] } });
      case "/api/events/field-day/applications/application/approve":
        expect(route.request().method()).toBe("POST");
        approved = true;
        return route.fulfill({ json: { ...application, status: "APPROVED" } });
      default: return route.fulfill({ json: { content: [] } });
    }
  });

  await page.goto("/events/field-day");
  const overview = page.getByRole("region", { name: "Field day" });
  await expect(overview.getByRole("heading", { name: "Next occurrence" })).toBeVisible();
  await expect(overview.locator(`time[datetime="${occurrence.startsAt}"]`)).toBeVisible();
  await expect(overview.getByText("Town Hall")).toBeVisible();
  await overview.getByRole("button", { name: "Apply for event" }).click();
  const dialog = page.getByRole("dialog", { name: "Apply for event" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();

  await page.getByRole("link", { name: "Admin actions" }).click();
  const queue = page.getByRole("region", { name: "Applications to review" });
  await queue.getByRole("button", { name: /Robin Recruit/ }).press("Enter");
  const details = page.getByRole("region", { name: "Event application details" });
  await expect(details).toBeFocused();
  await expect(details.getByRole("heading", { name: "Robin Recruit" })).toBeVisible();
  if (page.viewportSize()!.width < 992) await expect(queue).toBeHidden();
  await details.getByRole("button", { name: "Approve application" }).click();
  await expect(page.getByText("No applications are waiting for event approval.")).toBeVisible();
});
