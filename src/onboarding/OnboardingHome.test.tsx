import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import OnboardingHome from "./OnboardingHome";

jest.mock("../profile/profileApi", () => ({
  getUserProfileByUserId: jest.fn().mockResolvedValue({ id: "user-profile", type: "USER" }),
  getClubProfiles: jest.fn().mockResolvedValue([]),
  getFollowingProfiles: jest.fn().mockResolvedValue([]),
  getOnboardingPreferences: jest.fn().mockResolvedValue({ dismissedAt: null }),
  getOnboardingStatus: jest.fn().mockRejectedValue(new Error("not deployed")),
  markOnboardingCelebrated: jest.fn().mockResolvedValue({ dismissedAt: null, celebratedAt: null }),
  setOnboardingDismissed: jest.fn().mockResolvedValue({ dismissedAt: null }),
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
jest.mock("../wall/WallPage", () => () => <div>Your wall</div>);

beforeEach(() => {
  window.localStorage.clear();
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
  profileApi.getOnboardingPreferences.mockResolvedValue({ dismissedAt: null });
  profileApi.getOnboardingStatus.mockRejectedValue(new Error("not deployed"));
  profileApi.markOnboardingCelebrated.mockResolvedValue({ dismissedAt: null, celebratedAt: null });
  profileApi.setOnboardingDismissed.mockResolvedValue({ dismissedAt: null });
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
      <OnboardingHome userId="user-1" />
    </MemoryRouter>,
  );

  expect(await screen.findByRole("heading", { name: "Set up your Tempvs home" })).toBeInTheDocument();
  expect(screen.getByText("0 of 4 steps complete")).toBeInTheDocument();
  const detail = screen.getByRole("region", { name: "Setup step details" });
  expect(within(detail).getByRole("link", { name: "Create reenactment profile" })).toHaveAttribute("href", "/profile?setup=persona&returnTo=%2F");
  expect(screen.queryByRole("link", { name: "Add an item" })).not.toBeInTheDocument();
  expect(screen.getByText("Create a reenactment profile first.")).toBeInTheDocument();
  expect(screen.queryByText("Your wall")).not.toBeInTheDocument();
  expect(screen.getByRole("progressbar", { name: "Profile setup" })).toHaveAttribute("aria-valuenow", "0");
});

test("half-completed setup shares its percentage with the compact Wall resume control", async () => {
  const api = jest.requireMock("../profile/profileApi") as Record<string, jest.Mock>;
  api.getOnboardingStatus.mockResolvedValue({ personaCount: 1, itemCount: 1, sourcedItemCount: 0, connectionCount: 0, partial: true });
  render(<MemoryRouter><OnboardingHome userId="half-setup" /></MemoryRouter>);
  await screen.findByText("2 of 4 steps complete");
  expect(screen.getByText(/Some setup details are still updating/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Go to my Wall" }));
  expect(screen.getByText("Your wall")).toBeInTheDocument();
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
  expect(screen.getByText("2 of 4 steps complete")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Resume setup" }));
  await screen.findByRole("heading", { name: "Set up your Tempvs home" });
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
});

test("hands an established member to the regular wall", async () => {
  const profileApi = jest.requireMock("../profile/profileApi") as {
    getClubProfiles: jest.Mock;
    getFollowingProfiles: jest.Mock;
  };
  const stashApi = jest.requireMock("../profile/stashApi") as {
    getProfileStash: jest.Mock;
    getGroupItemsByIds: jest.Mock;
  };
  profileApi.getClubProfiles.mockResolvedValue([{ id: "persona-1", type: "CLUB" }]);
  profileApi.getFollowingProfiles.mockResolvedValueOnce([{ id: "followed-profile" }]);
  stashApi.getProfileStash.mockResolvedValueOnce({ groups: [{ id: "group-1" }] });
  stashApi.getGroupItemsByIds.mockResolvedValueOnce(
    new Map([["group-1", [{ id: "item-1", sources: ["source-1"] }]]]),
  );

  render(
    <MemoryRouter>
      <OnboardingHome userId="user-2" />
    </MemoryRouter>,
  );

  await waitFor(() => expect(screen.getByText("Your wall")).toBeInTheDocument());
});

test("setup query resumes the guide after it was dismissed", async () => {
  const profileApi = jest.requireMock("../profile/profileApi") as Record<string, jest.Mock>;
  profileApi.getOnboardingPreferences.mockResolvedValue({ dismissedAt: "2026-11-03T00:00:00.000Z" });
  profileApi.getOnboardingStatus.mockResolvedValue({
    personaCount: 0,
    itemCount: 0,
    sourcedItemCount: 0,
    connectionCount: 0,
  });

  render(
    <MemoryRouter initialEntries={["/?setup=1"]}>
      <OnboardingHome userId="user-3" />
    </MemoryRouter>,
  );

  expect(await screen.findByRole("heading", { name: "Set up your Tempvs home" })).toBeInTheDocument();
  await waitFor(() => expect(profileApi.setOnboardingDismissed).toHaveBeenCalledWith(false));
});

test("resuming setup survives an older dismissed preference", async () => {
  const api = jest.requireMock("../profile/profileApi") as Record<string, jest.Mock>;
  window.localStorage.setItem("tempvs:onboarding:wall:slow-save", "true");
  let finishRead!: (value: { dismissedAt: string }) => void;
  api.getOnboardingPreferences.mockReturnValue(new Promise((resolve) => { finishRead = resolve; }));

  render(<MemoryRouter><OnboardingHome userId="slow-save" /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Resume setup" }));
  await act(async () => finishRead({ dismissedAt: "2026-11-03T00:00:00.000Z" }));

  await screen.findByRole("heading", { name: "Set up your Tempvs home" });
  expect(screen.queryByText("Your wall")).not.toBeInTheDocument();
  expect(api.setOnboardingDismissed).toHaveBeenCalledWith(false);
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
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<OnboardingHome userId="item-owner" />} />
        <Route path="/stash/:id/items/:itemId" element={<ItemDestination />} />
      </Routes>
    </MemoryRouter>,
  );
  const detail = await screen.findByRole("region", { name: "Setup step details" });
  fireEvent.click(within(detail).getByRole("button", { name: "Add a Library source" }));
  await screen.findByText("/stash/second/items/boots?setup=source&returnTo=%2F");
});
