import React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { IntlProvider } from "react-intl";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ClubPage from "./ClubPage";
import ClubAdminPage from "./ClubAdminPage";
import ClubForm from "./ClubForm";
import ClubsPage from "./ClubsPage";
import ProfileClubPanel from "./ProfileClubPanel";
import ProfileFollowedClubsPanel from "./ProfileFollowedClubsPanel";
import JoinClubModal from "./JoinClubModal";
import ClubPhotoPanel from "./ClubPhotoPanel";
import * as api from "./clubApi";
import * as profileApi from "../profile/profileApi";
import * as eventApi from "../event/eventApi";
import messages from "../translations/en.json";

jest.mock("./clubApi", () => ({
  ...jest.requireActual("./clubApi"),
  getClub: jest.fn(),
  getParticipants: jest.fn(),
  listClubs: jest.fn(),
  getProfileClubs: jest.fn(),
  getJoinOptions: jest.fn(),
  requestJoin: jest.fn(),
  getMembershipRequest: jest.fn(),
  withdrawMembershipRequest: jest.fn(),
  getJoinRequests: jest.fn(),
  decideJoinRequest: jest.fn(),
  attachProfile: jest.fn(),
  detachProfile: jest.fn(),
  updateClub: jest.fn(),
  deleteClub: jest.fn(),
  addAdmin: jest.fn(),
  addAdminProfile: jest.fn(),
  removeAdmin: jest.fn(),
  removeAdminProfile: jest.fn(),
  createClub: jest.fn(),
  getClubFollowers: jest.fn(),
  getClubFollowState: jest.fn(),
  followClub: jest.fn(),
  unfollowClub: jest.fn(),
  getFollowedClubs: jest.fn(),
  uploadClubPhoto: jest.fn(),
  removeClubPhoto: jest.fn(),
}));
jest.mock("../profile/profileApi", () => ({
  fetchCurrentUserInfo: jest.fn(),
  fetchClubProfiles: jest.fn(),
  fetchProfileById: jest.fn(),
  fetchOwnerUserProfile: jest.fn(),
  getUserProfileByUserId: jest.fn(),
  searchProfiles: jest.fn(),
}));
jest.mock("../event/eventApi", () => ({
  ...jest.requireActual("../event/eventApi"),
  getClubEventParticipationRequests: jest.fn(),
  getEvent: jest.fn(),
  decideClubApplication: jest.fn(),
}));

const club: api.Club = {
  id: 1,
  name: "Longbow Company",
  description: "Living history",
  location: "York",
  contactEmail: null,
  period: "HIGH_MIDDLE_AGES",
  creatorUserId: "user-10",
  adminUserIds: ["user-20"],
  canManage: false,
  canManageAdmins: false,
};
const mock = <T extends (...args: any[]) => any>(fn: T) =>
  fn as jest.MockedFunction<T>;

function wrap(child: React.ReactNode, path = "/") {
  return render(
    <IntlProvider locale="en" messages={{}}>
      <MemoryRouter
        initialEntries={[path]}
      >
        {child}
      </MemoryRouter>
    </IntlProvider>,
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  mock(profileApi.fetchCurrentUserInfo).mockImplementation((onResult) =>
    onResult({ currentUserId: null, oauthProfile: null }),
  );
  mock(profileApi.fetchClubProfiles).mockImplementation((_userId, handlers) =>
    handlers.onSuccess([]),
  );
  mock(profileApi.fetchProfileById).mockImplementation((_profileId, handlers) =>
    handlers.onMissing?.(),
  );
  mock(profileApi.fetchOwnerUserProfile).mockImplementation(
    (_userId, handlers) => handlers.onSuccess(null),
  );
  mock(profileApi.getUserProfileByUserId).mockResolvedValue(null);
  mock(profileApi.searchProfiles).mockResolvedValue([]);
  mock(api.getClub).mockResolvedValue(club);
  mock(api.getParticipants).mockResolvedValue({
    content: [
      { id: "5", firstName: "Alex", lastName: "Archer", alias: "alex-archer" },
    ],
    hasMore: false,
  });
  mock(api.listClubs).mockResolvedValue({ content: [club], hasMore: false });
  mock(api.getJoinRequests).mockResolvedValue({ content: [], hasMore: false });
  mock(api.getJoinOptions).mockResolvedValue({
    content: [{ club, status: null }],
    hasMore: false,
  });
  mock(api.getProfileClubs).mockResolvedValue([]);
  mock(api.getMembershipRequest).mockResolvedValue(null);
  mock(api.getClubFollowers).mockResolvedValue({ content: [], hasMore: false });
  mock(api.getFollowedClubs).mockResolvedValue([]);
  mock(api.getClubFollowState).mockResolvedValue(false);
  mock(eventApi.getClubEventParticipationRequests).mockResolvedValue({
    content: [],
  });
});

test("visitors see participants linked to profiles and no management controls", async () => {
  wrap(
    <Routes>
      <Route path="/clubs/:id" element={<ClubPage />} />
    </Routes>,
    "/clubs/1",
  );
  expect(
    await screen.findByRole("link", { name: "Alex Archer" }),
  ).toHaveAttribute("href", "/profile/alex-archer");
  expect(
    screen
      .getByRole("region", { name: "Members" })
      .querySelector(".profile-thumbnail-link-image"),
  ).toHaveAttribute("src", "default-image.png");
  expect(
    screen.getByRole("searchbox", { name: "Filter members" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("searchbox", { name: "Filter followers" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Apply for membership" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Follow" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Edit club" }),
  ).not.toBeInTheDocument();
  expect(screen.queryByText("Assign an admin")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Previous" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Next" }),
  ).not.toBeInTheDocument();
});

test("club admins remove followers only from the administration panel", async () => {
  mock(api.getClub).mockResolvedValue({ ...club, canManage: true });
  mock(api.getClubFollowers).mockResolvedValue({
    content: [{ id: "6", firstName: "Robin", lastName: "Hood" }],
    hasMore: false,
  });
  mock(api.unfollowClub).mockResolvedValue(undefined);
  wrap(
    <Routes>
      <Route path="/clubs/:id/admin" element={<ClubAdminPage />} />
    </Routes>,
    "/clubs/1/admin",
  );
  expect(
    screen.queryByRole("button", { name: "Remove follower" }),
  ).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole("tab", { name: "Followers" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Remove follower" }),
  );
  fireEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", {
      name: "Remove",
    }),
  );
  await waitFor(() => expect(api.unfollowClub).toHaveBeenCalledWith(1, "6"));
});

test("alias club pages load members and followers using the resolved club id", async () => {
  mock(api.getClub).mockResolvedValue({
    ...club,
    id: "club-uuid",
    alias: "longbow-company",
  });
  mock(api.getClubFollowers).mockResolvedValue({
    content: [{ id: "6", firstName: "Robin", lastName: "Hood" }],
    hasMore: false,
  });
  wrap(
    <Routes>
      <Route path="/clubs/:id" element={<ClubPage />} />
    </Routes>,
    "/clubs/longbow-company",
  );
  expect(
    await screen.findByRole("link", { name: "Alex Archer" }),
  ).toBeInTheDocument();
  expect(
    await screen.findByRole("link", { name: "Robin Hood" }),
  ).toBeInTheDocument();
  expect(screen.getByText("@longbow-company")).toBeInTheDocument();
  expect(api.getParticipants).toHaveBeenCalledWith("club-uuid", undefined);
  expect(api.getClubFollowers).toHaveBeenCalledWith("club-uuid", undefined);
});

test("the club form explains its alias and submits it without the display prefix", async () => {
  const user = userEvent.setup();
  const onSave = jest.fn();
  render(
    <IntlProvider locale="en" messages={messages}>
      <ClubForm busy={false} onSave={onSave} onCancel={jest.fn()} />
    </IntlProvider>,
  );

  const alias = screen.getByRole("textbox", { name: "Alias" });
  expect(alias.parentElement).toHaveTextContent("@");
  await user.type(screen.getByRole("textbox", { name: "Club name" }), club.name);
  const help = screen.getByRole("button", { name: "About the alias" });
  expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

  await user.hover(help);
  const helpText = "An alias is the short name at the end of the club’s web address in your browser.";
  expect(await screen.findByRole("tooltip")).toHaveTextContent(helpText);
  await user.unhover(help);
  await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());

  await user.tab();
  expect(help).toHaveFocus();
  expect(await screen.findByRole("tooltip")).toHaveTextContent(helpText);
  await user.keyboard("{Enter}");
  expect(onSave).not.toHaveBeenCalled();

  await user.type(alias, "longbow");
  expect(alias).toHaveValue("longbow");
  await user.click(screen.getByRole("button", { name: "Create club" }));
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ alias: "longbow" }));
});

test("a signed-in user can follow and unfollow a club through any owned profile", async () => {
  mock(profileApi.fetchCurrentUserInfo).mockImplementation((onResult) =>
    onResult({ currentUserId: "user-42", oauthProfile: null }),
  );
  mock(profileApi.fetchOwnerUserProfile).mockImplementation(
    (_userId, handlers) =>
      handlers.onSuccess({
        id: "personal-1",
        firstName: "Alex",
        lastName: "Archer",
        type: "USER",
      }),
  );
  mock(profileApi.fetchClubProfiles).mockImplementation((_userId, handlers) =>
    handlers.onSuccess([
      { id: "club-1", firstName: "Longbow", lastName: "Company", type: "CLUB" },
    ]),
  );
  mock(api.followClub).mockResolvedValue(undefined);
  mock(api.unfollowClub).mockResolvedValue(undefined);
  wrap(
    <Routes>
      <Route path="/clubs/:id" element={<ClubPage />} />
    </Routes>,
    "/clubs/1",
  );
  fireEvent.click(await screen.findByRole("button", { name: "Follow" }));
  const modal = await screen.findByRole("dialog");
  expect(within(modal).getByText("Alex Archer")).toBeInTheDocument();
  expect(within(modal).getByText("Longbow Company")).toBeInTheDocument();
  fireEvent.click(within(modal).getAllByRole("button", { name: "Follow" })[0]);
  await waitFor(() =>
    expect(api.followClub).toHaveBeenCalledWith(1, "personal-1"),
  );
  expect(
    await within(modal).findByRole("button", { name: "Unfollow" }),
  ).toBeInTheDocument();
  fireEvent.click(within(modal).getByRole("button", { name: "Unfollow" }));
  await waitFor(() => expect(screen.getAllByRole("dialog")).toHaveLength(2));
  const confirmUnfollow = screen.getAllByRole("dialog")[1];
  fireEvent.click(
    within(confirmUnfollow).getByRole("button", { name: "Unfollow" }),
  );
  await waitFor(() =>
    expect(api.unfollowClub).toHaveBeenCalledWith(1, "personal-1"),
  );
});

test("profile owners can leave from the scrollable club participant list", async () => {
  mock(profileApi.fetchCurrentUserInfo).mockImplementation((onResult) =>
    onResult({ currentUserId: "user-42", oauthProfile: null }),
  );
  mock(api.getParticipants).mockResolvedValue({
    content: [
      { id: "5", userId: "user-42", firstName: "Alex", lastName: "Archer" },
    ],
    hasMore: false,
  });
  mock(api.detachProfile).mockResolvedValue(undefined);
  wrap(
    <Routes>
      <Route path="/clubs/:id" element={<ClubPage />} />
    </Routes>,
    "/clubs/1",
  );
  const leave = await screen.findByRole("button", {
    name: "Leave this club",
  });
  expect(screen.getByRole("region", { name: "Members" })).toHaveClass(
    "club-scroll-list",
  );
  fireEvent.click(leave);
  const confirmLeave = await screen.findByRole("dialog");
  fireEvent.click(
    within(confirmLeave).getByRole("button", { name: "Leave club" }),
  );
  await waitFor(() => expect(api.detachProfile).toHaveBeenCalledWith(1, "5"));
});

test("membership actions are shown for every owned club profile", async () => {
  mock(profileApi.fetchCurrentUserInfo).mockImplementation((onResult) =>
    onResult({ currentUserId: "user-42", oauthProfile: null }),
  );
  mock(profileApi.fetchClubProfiles).mockImplementation((_userId, handlers) =>
    handlers.onSuccess([
      {
        id: "member-profile",
        firstName: "Existing",
        lastName: "Member",
        type: "CLUB",
        period: "HIGH_MIDDLE_AGES",
      },
      {
        id: "apply-profile",
        firstName: "New",
        lastName: "Applicant",
        type: "CLUB",
        period: "HIGH_MIDDLE_AGES",
      },
    ]),
  );
  mock(api.getParticipants).mockResolvedValue({
    content: [
      {
        id: "member-profile",
        firstName: "Existing",
        lastName: "Member",
        type: "CLUB",
      },
    ],
    hasMore: false,
  });
  mock(api.getProfileClubs).mockImplementation(async (profileId) =>
    String(profileId) === "member-profile" ? [club] : [],
  );
  mock(api.requestJoin).mockResolvedValue({
    id: "request-1",
    clubId: 1,
    profileId: "apply-profile",
    status: "PENDING",
    requestedDate: "2026-10-18T00:00:00.000Z",
    profile: null,
  });
  wrap(
    <Routes>
      <Route path="/clubs/:id" element={<ClubPage />} />
    </Routes>,
    "/clubs/1",
  );
  const applyForMembership = await screen.findByRole("button", {
    name: "Apply for membership",
  });
  fireEvent.click(applyForMembership);
  const dialog = await screen.findByRole("dialog");
  expect(
    within(dialog).getByRole("button", { name: "Leave club" }),
  ).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
  await waitFor(() =>
    expect(api.requestJoin).toHaveBeenCalledWith(1, "apply-profile"),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(screen.getByText("Request pending")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Manage membership" })).toBeInTheDocument();
});

test("the primary membership action becomes Leave club once all owned club profiles belong", async () => {
  mock(profileApi.fetchCurrentUserInfo).mockImplementation((onResult) =>
    onResult({ currentUserId: "user-42", oauthProfile: null }),
  );
  mock(profileApi.fetchClubProfiles).mockImplementation((_userId, handlers) =>
    handlers.onSuccess([
      {
        id: "member-profile",
        firstName: "Existing",
        lastName: "Member",
        type: "CLUB",
        period: "HIGH_MIDDLE_AGES",
      },
    ]),
  );
  mock(api.getParticipants).mockResolvedValue({
    content: [
      {
        id: "member-profile",
        firstName: "Existing",
        lastName: "Member",
        type: "CLUB",
      },
    ],
    hasMore: false,
  });
  mock(api.getProfileClubs).mockResolvedValue([club]);
  wrap(
    <Routes>
      <Route path="/clubs/:id" element={<ClubPage />} />
    </Routes>,
    "/clubs/1",
  );
  const leave = await screen.findByRole("button", {
    name: "Leave this club",
  });
  fireEvent.click(leave);
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByText("Existing Member")).toBeInTheDocument();
  expect(
    within(dialog).getByRole("button", { name: "Leave club" }),
  ).toBeInTheDocument();
});

test("scrolling participants appends the next page without pagination buttons", async () => {
  mock(api.getParticipants)
    .mockResolvedValueOnce({
      content: [{ id: "5", firstName: "Alex", lastName: "Archer" }],
      hasMore: true,
      nextToken: "participants-2",
    })
    .mockResolvedValueOnce({
      content: [{ id: "6", firstName: "Robin", lastName: "Hood" }],
      hasMore: false,
    });
  wrap(
    <Routes>
      <Route path="/clubs/:id" element={<ClubPage />} />
    </Routes>,
    "/clubs/1",
  );
  await screen.findByRole("link", { name: "Alex Archer" });
  const region = screen.getByRole("region", { name: "Members" });
  Object.defineProperties(region, {
    scrollTop: { value: 260, configurable: true },
    clientHeight: { value: 100, configurable: true },
    scrollHeight: { value: 320, configurable: true },
  });
  fireEvent.scroll(region);
  expect(
    await screen.findByRole("link", { name: "Robin Hood" }),
  ).toBeInTheDocument();
  expect(api.getParticipants).toHaveBeenLastCalledWith(1, "participants-2");
  expect(
    screen.queryByRole("button", { name: "Previous" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Next" }),
  ).not.toBeInTheDocument();
});

test("admins edit Club fields inline but manage people from administration", async () => {
  mock(api.getClub).mockResolvedValue({ ...club, canManage: true });
  wrap(
    <Routes>
      <Route path="/clubs/:id" element={<ClubPage />} />
    </Routes>,
    "/clubs/1",
  );
  const name = await screen.findByDisplayValue("Longbow Company");
  fireEvent.click(name);
  expect(name).not.toHaveAttribute("readonly");
  expect(
    screen.queryByRole("button", { name: "Edit club" }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Admin actions" })).toHaveAttribute(
    "href",
    "/clubs/1/admin",
  );
  expect(screen.queryByText("Join requests")).not.toBeInTheDocument();
  expect(screen.queryByText("Assign an admin")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Delete club" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Remove member" }),
  ).not.toBeInTheDocument();
});

test("the signed-in creator can edit an alias even when an initial club read is public", async () => {
  mock(profileApi.fetchCurrentUserInfo).mockImplementation((onResult) =>
    onResult({ currentUserId: "user-10", oauthProfile: null }),
  );
  mock(api.getClub).mockResolvedValue({ ...club, alias: "longbow-company" });
  wrap(
    <Routes>
      <Route path="/clubs/:id" element={<ClubPage />} />
    </Routes>,
    "/clubs/longbow-company",
  );

  const alias = await screen.findByDisplayValue("longbow-company");
  expect(alias).toHaveAttribute("readonly");
  expect(alias.parentElement).toHaveTextContent("@");
  fireEvent.click(alias);
  expect(alias).not.toHaveAttribute("readonly");
  expect(alias.parentElement).toHaveTextContent("@");
  expect(alias).toHaveValue("longbow-company");
});

test("creator can revoke admin access and sees refreshed management", async () => {
  mock(api.getClub).mockResolvedValue({
    ...club,
    canManage: true,
    canManageAdmins: true,
  });
  mock(api.removeAdmin).mockResolvedValue({ ...club, adminUserIds: [] });
  wrap(
    <Routes>
      <Route path="/clubs/:id/admin" element={<ClubAdminPage />} />
    </Routes>,
    "/clubs/1/admin",
  );
  fireEvent.click(await screen.findByRole("tab", { name: "Administration" }));
  expect(await screen.findByText("Assign an admin")).toBeInTheDocument();
  const adminLink = screen.getByRole("link", { name: "View profile #user-20" });
  fireEvent.click(adminLink.closest("li")!.querySelector("button")!);
  fireEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", {
      name: "Remove",
    }),
  );
  await waitFor(() =>
    expect(api.removeAdmin).toHaveBeenCalledWith(1, "user-20"),
  );
});

test("club admins can review club event participation requests from the admin page", async () => {
  mock(profileApi.fetchCurrentUserInfo).mockImplementation((onResult) =>
    onResult({ currentUserId: "user-10", oauthProfile: null }),
  );
  mock(profileApi.fetchOwnerUserProfile).mockImplementation(
    (_userId, handlers) =>
      handlers.onSuccess({
        id: "reviewer-1",
        userId: "user-10",
        firstName: "Alex",
        lastName: "Archer",
        type: "USER",
      }),
  );
  mock(profileApi.fetchProfileById).mockImplementation((_profileId, handlers) =>
    handlers.onSuccess({
      id: "applicant-1",
      firstName: "Robin",
      lastName: "Hood",
      type: "CLUB",
    }),
  );
  mock(api.getClub).mockResolvedValue({ ...club, canManage: true });
  mock(eventApi.getClubEventParticipationRequests).mockResolvedValue({
    content: [
      {
        id: "occ-1:applicant-1",
        eventId: "event-1",
        occurrenceId: "occ-1",
        applicantType: "CLUB",
        clubId: "1",
        profileId: "applicant-1",
        status: "CLUB_PENDING",
        attendees: [],
      },
    ],
  });
  mock(eventApi.getEvent).mockResolvedValue({
    id: "event-1",
    ownerProfileId: "owner-1",
    adminProfileIds: [],
    name: "Autumn muster",
    description: null,
    periods: ["OTHER"],
    autoApproveParticipation: false,
    schedule: {
      kind: "ONE_TIME",
      startsAt: "2026-10-10T12:00:00.000Z",
      endsAt: "2026-10-10T15:00:00.000Z",
      timeZone: "UTC",
    },
    image: null,
    isActive: true,
    createdAt: "",
    updatedAt: "",
    version: 1,
  });
  mock(eventApi.decideClubApplication).mockResolvedValue({
    id: "occ-1:applicant-1",
    eventId: "event-1",
    occurrenceId: "occ-1",
    applicantType: "CLUB",
    clubId: "1",
    profileId: "applicant-1",
    status: "PENDING",
    attendees: [],
  });

  wrap(
    <Routes>
      <Route path="/clubs/:id/admin" element={<ClubAdminPage />} />
    </Routes>,
    "/clubs/1/admin",
  );

  expect(
    await screen.findByRole("link", { name: "Autumn muster" }),
  ).toHaveAttribute("href", "/events/event-1");
  expect(screen.getByRole("link", { name: "Robin Hood" })).toHaveAttribute(
    "href",
    "/profile/applicant-1",
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Approve event participation request" }),
  );
  await waitFor(() =>
    expect(eventApi.decideClubApplication).toHaveBeenCalledWith(
      "event-1",
      "occ-1:applicant-1",
      "approve",
      "reviewer-1",
    ),
  );
  expect(
    await screen.findByText(
      "No event participation requests are waiting for club approval.",
    ),
  ).toBeInTheDocument();
});

test("creator administration searches matching club profiles while typing", async () => {
  mock(api.getClub).mockResolvedValue({
    ...club,
    canManage: true,
    canManageAdmins: true,
  });
  mock(profileApi.searchProfiles).mockResolvedValue([
    {
      id: "club-profile-1",
      userId: "user-30",
      type: "CLUB",
      firstName: "York",
      lastName: "Archers",
      period: "HIGH_MIDDLE_AGES",
    },
  ]);
  mock(api.addAdminProfile).mockResolvedValue({
    ...club,
    canManage: true,
    canManageAdmins: true,
    adminUserIds: ["user-30"],
  });
  wrap(
    <Routes>
      <Route path="/clubs/:id/admin" element={<ClubAdminPage />} />
    </Routes>,
    "/clubs/1/admin",
  );
  fireEvent.click(await screen.findByRole("tab", { name: "Administration" }));
  fireEvent.change(
    await screen.findByRole("textbox", {
      name: "Search profiles by name or alias",
    }),
    { target: { value: "york" } },
  );
  await waitFor(() =>
    expect(profileApi.searchProfiles).toHaveBeenCalledWith({
      query: "york",
      type: "CLUB",
      period: "HIGH_MIDDLE_AGES",
      size: 20,
    }),
  );
  expect(
    screen.queryByRole("button", { name: "Search" }),
  ).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole("button", { name: "Assign" }));
  await waitFor(() =>
    expect(api.addAdminProfile).toHaveBeenCalledWith(
      1,
      "club-profile-1",
      "Administrator",
    ),
  );
});

test("club membership uses the shared panel without an add control", async () => {
  mock(api.getProfileClubs).mockResolvedValue([]);
  wrap(<ProfileClubPanel profileId={5} editable />);
  expect(
    await screen.findByRole("heading", { name: "Clubs" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Join club" }),
  ).not.toBeInTheDocument();
});

test("profile visitors see club references without join or leave controls", async () => {
  mock(api.getProfileClubs).mockResolvedValue([
    { ...club, photoUrl: "/club-photo" },
    { ...club, id: 2, name: "Second club" },
  ]);
  const view = wrap(<ProfileClubPanel profileId={5} editable={false} />);
  expect(
    await screen.findByRole("link", { name: "Longbow Company" }),
  ).toHaveAttribute("href", "/clubs/1");
  expect(
    screen.queryByRole("button", { name: "Leave club" }),
  ).not.toBeInTheDocument();
  expect(screen.queryByText("HIGH_MIDDLE_AGES")).not.toBeInTheDocument();
  expect(view.container.querySelector(".club-list-thumbnail")).toHaveAttribute(
    "src",
    "/club-photo",
  );
  expect(screen.getByRole("link", { name: "Second club" })).toHaveAttribute(
    "href",
    "/clubs/2",
  );
  expect(
    screen.queryByRole("button", { name: "Join club" }),
  ).not.toBeInTheDocument();
});

test("unattached profiles show an empty membership section without owner controls", async () => {
  mock(api.getProfileClubs).mockResolvedValue([]);
  wrap(<ProfileClubPanel profileId={5} editable={false} />);
  await waitFor(() => expect(api.getProfileClubs).toHaveBeenCalledWith(5));
  expect(screen.getByRole("heading", { name: "Clubs" })).toBeInTheDocument();
  expect(await screen.findByText("No club memberships yet.")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Join club" }),
  ).not.toBeInTheDocument();
});

test("club memberships do not render an add button for owners", async () => {
  mock(api.getProfileClubs).mockResolvedValue([club]);
  wrap(<ProfileClubPanel profileId={5} editable />);
  expect(
    await screen.findByRole("link", { name: "Longbow Company" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Join club" }),
  ).not.toBeInTheDocument();
});

test.each(["accept", "reject"] as const)(
  "club admins can %s a pending request from the admin page",
  async (decision) => {
    mock(api.getClub).mockResolvedValue({ ...club, canManage: true });
    const request: api.JoinRequest = {
      id: 9,
      clubId: 1,
      profileId: "6",
      status: "PENDING",
      requestedDate: "",
      profile: { id: "6", firstName: "Robin", lastName: "Hood" },
    };
    mock(api.getJoinRequests)
      .mockResolvedValueOnce({ content: [request], hasMore: false })
      .mockResolvedValue({ content: [], hasMore: false });
    mock(api.decideJoinRequest).mockResolvedValue({
      ...request,
      status: decision === "accept" ? "ACCEPTED" : "REJECTED",
    });
    wrap(
      <Routes>
        <Route path="/clubs/:id/admin" element={<ClubAdminPage />} />
      </Routes>,
      "/clubs/1/admin",
    );
    const queue = await screen.findByRole("region", { name: "Join requests" });
    fireEvent.click(within(queue).getByRole("button", { name: /Robin Hood/ }));
    const details = screen.getByRole("region", { name: "Membership request details" });
    expect(within(details).getByRole("heading", { name: "Robin Hood" })).toBeInTheDocument();
    fireEvent.click(within(details).getByRole("button", { name: decision === "accept" ? "Accept" : "Reject" }));
    await waitFor(() =>
      expect(api.decideJoinRequest).toHaveBeenCalledWith(1, 9, decision),
    );
    expect(
      await screen.findByText("No pending join requests."),
    ).toBeInTheDocument();
  },
);

test("profile club memberships use the shared text filter", async () => {
  mock(api.getProfileClubs).mockResolvedValue([
    club,
    { ...club, id: 2, name: "Sherwood Foresters", alias: "sherwood" },
  ]);
  wrap(<ProfileClubPanel profileId={5} editable />);

  fireEvent.change(
    await screen.findByRole("searchbox", { name: "Filter club memberships" }),
    { target: { value: "sherwood" } },
  );

  expect(
    screen.getByRole("link", { name: "Sherwood Foresters" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Longbow Company" }),
  ).not.toBeInTheDocument();
});

test("followed clubs use the shared text filter", async () => {
  mock(api.getFollowedClubs).mockResolvedValue([
    club,
    { ...club, id: 2, name: "Sherwood Foresters", alias: "sherwood" },
  ]);
  wrap(<ProfileFollowedClubsPanel profileId={5} />);

  fireEvent.change(
    await screen.findByRole("searchbox", { name: "Filter followed clubs" }),
    { target: { value: "sherwood" } },
  );

  expect(
    screen.getByRole("link", { name: "Sherwood Foresters" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Longbow Company" }),
  ).not.toBeInTheDocument();
});

test("non-admins cannot see membership applications on the admin page", async () => {
  wrap(
    <Routes>
      <Route path="/clubs/:id/admin" element={<ClubAdminPage />} />
    </Routes>,
    "/clubs/1/admin",
  );
  expect(
    await screen.findByText(
      "Club administration is available only to club admins.",
    ),
  ).toBeInTheDocument();
  expect(api.getJoinRequests).not.toHaveBeenCalled();
});

test("club browsing searches as the user types and changes period", async () => {
  mock(api.listClubs).mockResolvedValue({
    content: [{ ...club, photoUrl: "/club-photo" }],
    hasMore: false,
  });
  const view = wrap(<ClubsPage />);
  expect(
    await screen.findByRole("link", { name: "Longbow Company" }),
  ).toHaveAttribute("href", "/clubs/1");
  expect(view.container.querySelector(".club-list-thumbnail")).toHaveAttribute(
    "src",
    "/club-photo",
  );
  fireEvent.change(screen.getByLabelText("Search clubs"), {
    target: { value: "longbow" },
  });
  expect(
    screen.queryByRole("button", { name: "Search" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Previous" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Next" }),
  ).not.toBeInTheDocument();
  await waitFor(() =>
    expect(api.listClubs).toHaveBeenLastCalledWith(
      "longbow",
      "",
      undefined,
      expect.any(AbortSignal),
    ),
  );
  fireEvent.click(screen.getByLabelText("HIGH_MIDDLE_AGES"));
  await waitFor(() =>
    expect(api.listClubs).toHaveBeenLastCalledWith(
      "longbow",
      "HIGH_MIDDLE_AGES",
      undefined,
      expect.any(AbortSignal),
    ),
  );
});

test("scrolling the clubs page appends another page and stops at the end", async () => {
  mock(api.listClubs)
    .mockResolvedValueOnce({
      content: [club],
      hasMore: true,
      nextToken: "clubs-2",
    })
    .mockResolvedValueOnce({
      content: [{ ...club, id: 2, name: "Second club" }],
      hasMore: false,
    });
  const view = wrap(<ClubsPage />);
  await screen.findByRole("link", { name: "Longbow Company" });
  const sentinel = view.container.querySelector(".clubs-load-sentinel")!;
  jest
    .spyOn(sentinel, "getClientRects")
    .mockReturnValue([{ top: 0 }] as unknown as DOMRectList);
  fireEvent.scroll(window);
  await screen.findByRole("link", { name: "Second club" });
  expect(
    screen.getByRole("link", { name: "Longbow Company" }),
  ).toBeInTheDocument();
  expect(api.listClubs).toHaveBeenLastCalledWith(
    "",
    "",
    "clubs-2",
    expect.any(AbortSignal),
  );
  fireEvent.scroll(window);
  expect(api.listClubs).toHaveBeenCalledTimes(2);
});

test("managers upload a club photo and see the saved image", async () => {
  const onChange = jest.fn();
  const saved = {
    ...club,
    canManage: true,
    hasPhoto: true,
    photoImageId: "image-id",
    photoUrl: "https://s3/photo",
    photoThumbnailUrl: null,
  };
  mock(api.uploadClubPhoto).mockResolvedValue(saved);
  wrap(
    <ClubPhotoPanel club={{ ...club, canManage: true }} onChange={onChange} />,
  );
  const input = screen.getByLabelText("Upload club photo");
  const openPicker = jest.spyOn(input, "click");
  fireEvent.click(screen.getByRole("button", { name: "Upload image" }));
  expect(openPicker).toHaveBeenCalledTimes(1);
  const file = new File(["photo"], "club.png", { type: "image/png" });
  fireEvent.change(input, {
    target: { files: [file] },
  });
  await waitFor(() =>
    expect(api.uploadClubPhoto).toHaveBeenCalledWith(1, file),
  );
  await waitFor(() => expect(onChange).toHaveBeenCalledWith(saved));
});

test("photo uploads reject unsupported files and visitors cannot upload", async () => {
  const view = wrap(
    <ClubPhotoPanel club={{ ...club, canManage: true }} onChange={() => {}} />,
  );
  fireEvent.change(screen.getByLabelText("Upload club photo"), {
    target: { files: [new File(["text"], "file.txt", { type: "text/plain" })] },
  });
  expect(await screen.findByRole("alert")).toHaveTextContent("JPEG or PNG");
  expect(api.uploadClubPhoto).not.toHaveBeenCalled();
  view.unmount();
  wrap(
    <ClubPhotoPanel
      club={{ ...club, photoUrl: "/photo" }}
      onChange={() => {}}
    />,
  );
  expect(screen.getByRole("img", { name: club.name })).toHaveAttribute(
    "src",
    "/photo",
  );
  expect(screen.queryByLabelText("Replace club photo")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Upload image|Replace image|Delete image/ })).not.toBeInTheDocument();
});

test("club search and profile tiles resolve migrated image IDs through the image API", async () => {
  const photoClub = { ...club, hasPhoto: true, photoImageId: "club-image-id" };
  mock(api.getJoinOptions).mockResolvedValue({
    content: [{ club: photoClub, status: null }],
    hasMore: false,
  });
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue({
    ok: true,
    json: async () => ({
      content: [{ id: "club-image-id", url: "/signed-club-photo" }],
    }),
  } as Response);
  const view = wrap(<JoinClubModal profileId={5} onClose={() => {}} />);
  await waitFor(() => {
    expect(document.querySelector(".join-club-photo")).toHaveAttribute(
      "src",
      "/signed-club-photo",
    );
  });
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/images/club/1?limit=1&imageIds=club-image-id",
  );
  fetchMock.mockRestore();
  view.unmount();
});

test("join modal searches as typing settles, with no search, pagination, or close buttons", async () => {
  wrap(<JoinClubModal profileId={5} onClose={() => {}} />);
  await screen.findByRole("link", { name: "Longbow Company" });
  for (const name of ["Search", "Previous", "Next", "Close"]) {
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  }
  const input = screen.getByRole("textbox", { name: "Search clubs" });
  fireEvent.change(input, { target: { value: "l" } });
  fireEvent.change(input, { target: { value: "long" } });
  fireEvent.change(input, { target: { value: "longbow" } });
  await waitFor(() =>
    expect(api.getJoinOptions).toHaveBeenLastCalledWith(
      5,
      "longbow",
      undefined,
      expect.any(AbortSignal),
    ),
  );
  expect(api.getJoinOptions).toHaveBeenCalledTimes(2);
});

test("join tiles append the next server page once and stop when hasMore is false", async () => {
  const firstPage = Array.from({ length: 20 }, (_, index) => ({
    club: { ...club, id: index + 1, name: `Club ${index + 1}` },
    status: null,
  }));
  let resolveNext!: (page: api.JoinOptionsPage) => void;
  mock(api.getJoinOptions)
    .mockResolvedValueOnce({
      content: firstPage,
      hasMore: true,
      nextToken: "join-2",
    })
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveNext = resolve;
        }),
    );
  wrap(<JoinClubModal profileId={5} onClose={() => {}} />);
  await screen.findByRole("link", { name: "Club 20" });
  const region = screen.getByRole("region", { name: "Club search results" });
  Object.defineProperties(region, {
    scrollHeight: { value: 1000 },
    clientHeight: { value: 300 },
    scrollTop: { value: 750, writable: true },
  });
  fireEvent.scroll(region);
  fireEvent.scroll(region);
  expect(api.getJoinOptions).toHaveBeenCalledTimes(2);
  expect(api.getJoinOptions).toHaveBeenLastCalledWith(
    5,
    "",
    "join-2",
    expect.any(AbortSignal),
  );
  await act(async () =>
    resolveNext({
      content: [{ club: { ...club, id: 21, name: "Club 21" }, status: null }],
      hasMore: false,
    }),
  );
  expect(screen.getByRole("link", { name: "Club 1" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Club 21" })).toBeInTheDocument();
  fireEvent.scroll(region);
  expect(api.getJoinOptions).toHaveBeenCalledTimes(2);
});

test("a late response from an old search cannot overwrite the latest tiles", async () => {
  let resolveOld!: (page: api.JoinOptionsPage) => void;
  mock(api.getJoinOptions)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOld = resolve;
        }),
    )
    .mockResolvedValueOnce({
      content: [{ club: { ...club, id: 2, name: "New result" }, status: null }],
      hasMore: false,
    });
  wrap(<JoinClubModal profileId={5} onClose={() => {}} />);
  await waitFor(() => expect(api.getJoinOptions).toHaveBeenCalledTimes(1));
  const oldSignal = mock(api.getJoinOptions).mock.calls[0][3];
  fireEvent.change(screen.getByRole("textbox", { name: "Search clubs" }), {
    target: { value: "new" },
  });
  expect(oldSignal?.aborted).toBe(true);
  await screen.findByRole("link", { name: "New result" });
  await act(async () =>
    resolveOld({ content: [{ club, status: null }], hasMore: true }),
  );
  expect(
    screen.queryByRole("link", { name: "Longbow Company" }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "New result" })).toBeInTheDocument();
});

test("failed pages can be retried without skipping results", async () => {
  mock(api.getJoinOptions)
    .mockRejectedValueOnce(new Error("Unable to load clubs"))
    .mockResolvedValueOnce({
      content: [{ club, status: null }],
      hasMore: false,
    });
  wrap(<JoinClubModal profileId={5} onClose={() => {}} />);
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await screen.findByRole("link", { name: "Longbow Company" });
  expect(mock(api.getJoinOptions).mock.calls.map((call) => call[2])).toEqual([
    undefined,
    undefined,
  ]);
});

test("clicking outside the modal content closes it", async () => {
  const onClose = jest.fn();
  wrap(<JoinClubModal profileId={5} onClose={onClose} />);
  fireEvent.click(await screen.findByRole("dialog"));
  expect(onClose).toHaveBeenCalledTimes(1);
});
