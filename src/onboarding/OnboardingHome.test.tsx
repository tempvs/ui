import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import OnboardingHome from "./OnboardingHome";

jest.mock("../profile/profileApi", () => ({
  getUserProfileByUserId: jest.fn().mockResolvedValue({ id: "user-profile", type: "USER" }),
  getClubProfiles: jest.fn().mockResolvedValue([]),
  getFollowingProfiles: jest.fn().mockResolvedValue([]),
  getOnboardingStatus: jest.fn().mockRejectedValue(new Error("not deployed")),
}));
jest.mock("../profile/stashApi", () => ({
  getProfileStash: jest.fn(),
  getGroupItemsByIds: jest.fn().mockResolvedValue(new Map()),
  getGroupItemsPage: jest.fn(),
}));
jest.mock("../club/clubApi", () => ({
  getFollowedClubs: jest.fn().mockResolvedValue([]),
  getProfileClubs: jest.fn().mockResolvedValue([]),
}));
jest.mock("../event/eventApi", () => ({
  getFollowedEvents: jest.fn().mockResolvedValue({ content: [] }),
  getParticipatingEvents: jest.fn().mockResolvedValue({ content: [] }),
}));
jest.mock("../wall/WallPage", () => ({ headerActions }: { headerActions: React.ReactNode }) => (
  <div><header>{headerActions}</header>Your wall</div>
));

beforeEach(() => {
  const profileApi = jest.requireMock("../profile/profileApi") as Record<string, jest.Mock>;
  const stashApi = jest.requireMock("../profile/stashApi") as Record<string, jest.Mock>;
  const clubApi = jest.requireMock("../club/clubApi") as Record<string, jest.Mock>;
  const eventApi = jest.requireMock("../event/eventApi") as Record<string, jest.Mock>;
  Object.values(profileApi).forEach((mock) => mock.mockReset());
  Object.values(stashApi).forEach((mock) => mock.mockReset());
  Object.values(clubApi).forEach((mock) => mock.mockReset());
  Object.values(eventApi).forEach((mock) => mock.mockReset());
  profileApi.getUserProfileByUserId.mockResolvedValue({ id: "user-profile", type: "USER" });
  profileApi.getClubProfiles.mockResolvedValue([]);
  profileApi.getFollowingProfiles.mockResolvedValue([]);
  profileApi.getOnboardingStatus.mockRejectedValue(new Error("not deployed"));
  stashApi.getProfileStash.mockResolvedValue({ groups: [] });
  stashApi.getGroupItemsByIds.mockResolvedValue(new Map());
  clubApi.getFollowedClubs.mockResolvedValue([]);
  clubApi.getProfileClubs.mockResolvedValue([]);
  eventApi.getFollowedEvents.mockResolvedValue({ content: [] });
  eventApi.getParticipatingEvents.mockResolvedValue({ content: [] });
});

test("shows the guided journey and does not treat an empty profile as ready", async () => {
  render(
    <MemoryRouter>
      <OnboardingHome userId="user-1" showSetup />
    </MemoryRouter>,
  );

  expect(await screen.findByRole("heading", { name: "Set up your Tempvs home" })).toBeInTheDocument();
  expect(await screen.findByText("0 of 4 steps complete")).toBeInTheDocument();
  const detail = screen.getByRole("region", { name: "Setup step details" });
  expect(within(detail).getByRole("link", { name: "Create reenactment profile" })).toHaveAttribute("href", "/profile?setup=persona&returnTo=%2Fsetup");
  expect(screen.queryByRole("link", { name: "Add an item" })).not.toBeInTheDocument();
  expect(screen.getByText("Create a reenactment profile first.")).toBeInTheDocument();
  expect(screen.queryByText("Your wall")).not.toBeInTheDocument();
  expect(screen.getByRole("progressbar", { name: "Profile setup" })).toHaveAttribute("aria-valuenow", "0");
});

test("the Wall header links to a separate guide with the same progress", async () => {
  const api = jest.requireMock("../profile/profileApi") as Record<string, jest.Mock>;
  api.getOnboardingStatus.mockResolvedValue({ personaCount: 1, itemCount: 1, sourcedItemCount: 0, connectionCount: 0 });
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<OnboardingHome key="wall" userId="half-setup" />} />
        <Route path="/setup" element={<OnboardingHome key="setup" userId="half-setup" showSetup />} />
      </Routes>
    </MemoryRouter>,
  );
  expect(screen.getByText("Your wall")).toBeInTheDocument();
  const header = within(screen.getByRole("banner"));
  expect(await header.findByRole("progressbar", { name: "Profile setup" })).toHaveAttribute("aria-valuenow", "50");
  fireEvent.click(header.getByRole("link", { name: "Profile setup" }));
  await screen.findByRole("heading", { name: "Set up your Tempvs home" });
  expect(await screen.findByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
  fireEvent.click(screen.getByRole("link", { name: "Back to Wall" }));
  expect(await screen.findByText("Your wall")).toBeInTheDocument();
  await screen.findByRole("progressbar");
});

test.each([false, true])("keeps the guide available when progress on the Wall is hidden (partial: %s)", async (partial) => {
  const profileApi = jest.requireMock("../profile/profileApi") as Record<string, jest.Mock>;
  profileApi.getOnboardingStatus.mockResolvedValue({
    personaCount: 1, itemCount: 1, sourcedItemCount: 1, connectionCount: partial ? 0 : 1, partial,
  });

  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<OnboardingHome key="wall" userId="user-2" />} />
        <Route path="/setup" element={<OnboardingHome key="setup" userId="user-2" showSetup />} />
      </Routes>
    </MemoryRouter>,
  );

  expect(screen.getByText("Your wall")).toBeInTheDocument();
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "Profile setup" }));
  await screen.findByRole("heading", { name: "Set up your Tempvs home" });
  await screen.findByText(partial ? /Some setup details are still updating/ : "Profile setup complete.");
  expect(screen.getByRole("region", { name: "Setup checklist" })).toBeInTheDocument();
});

function ItemDestination() {
  const { pathname, search } = useLocation();
  return <p>{pathname}{search}</p>;
}

test("opens source linking for an item on another owned profile", async () => {
  const api = jest.requireMock("../profile/profileApi") as Record<string, jest.Mock>;
  const stashApi = jest.requireMock("../profile/stashApi") as Record<string, jest.Mock>;
  api.getOnboardingStatus.mockResolvedValue({ personaCount: 2, itemCount: 1, sourcedItemCount: 0, connectionCount: 1 });
  api.getClubProfiles.mockResolvedValue([{ id: "first", type: "CLUB" }, { id: "second", type: "CLUB" }]);
  stashApi.getProfileStash.mockResolvedValueOnce({ groups: [] }).mockResolvedValueOnce({ groups: [{ id: "collection" }] });
  stashApi.getGroupItemsPage.mockResolvedValue({ content: [{ id: "boots", sources: [] }] });

  render(
    <MemoryRouter initialEntries={["/setup"]}>
      <Routes>
        <Route path="/setup" element={<OnboardingHome userId="item-owner" showSetup />} />
        <Route path="/stash/:id/items/:itemId" element={<ItemDestination />} />
      </Routes>
    </MemoryRouter>,
  );
  const detail = await screen.findByRole("region", { name: "Setup step details" });
  fireEvent.click(within(detail).getByRole("button", { name: "Add a Library source" }));
  await screen.findByText("/stash/second/items/boots?setup=source&returnTo=%2Fsetup");
});
