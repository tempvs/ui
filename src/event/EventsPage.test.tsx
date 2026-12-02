import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { IntlProvider } from "react-intl";
import { MemoryRouter } from "react-router-dom";
import EventsPage from "./EventsPage";
import { searchEvents } from "./eventApi";

jest.mock("./eventApi", () => ({ searchEvents: jest.fn() }));
jest.mock("../component/PlacePickerField", () => () => null);
jest.mock("../image/RefreshingImage", () => () => null);
jest.mock("../profile/profileApi", () => ({ fetchCurrentUserInfo: jest.fn() }));

test("can continue past an empty search page to later events", async () => {
  jest.mocked(searchEvents)
    .mockResolvedValueOnce({ content: [], nextToken: "page-2" })
    .mockResolvedValueOnce({ content: [{
      id: "event-2",
      ownerProfileId: "owner",
      adminProfileIds: [],
      name: "Later event",
      description: null,
      periods: [],
      autoApproveParticipation: false,
      schedule: { kind: "ONE_TIME", timeZone: "UTC" },
      image: null,
      isActive: true,
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
      version: 1,
    }] });

  render(<IntlProvider locale="en"><MemoryRouter><EventsPage /></MemoryRouter></IntlProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "Load more events" }));

  expect(await screen.findByRole("link", { name: "Later event" })).toHaveAttribute("href", "/events/event-2");
  expect(searchEvents).toHaveBeenLastCalledWith(expect.objectContaining({ nextToken: "page-2" }));
  expect(screen.queryByRole("button", { name: "Load more events" })).not.toBeInTheDocument();
});
