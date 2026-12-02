import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

jest.mock("../component/PageLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <main>{children}</main>
  ),
}));

jest.mock("../auth/viewerApi", () => ({
  getViewer: jest.fn(),
}));

jest.mock("./mapApi", () => ({
  approveMapPlace: jest.fn(),
  approveMapRoleRequest: jest.fn(),
  commentOnMapPlaceProposal: jest.fn(),
  findLikelyDuplicateMapPlaces: jest.fn().mockResolvedValue([]),
  getMapPlace: jest.fn().mockResolvedValue(null),
  listMapPlaceProposalActivity: jest.fn(),
  listMapRoleMembers: jest.fn(),
  listPendingMapRoleRequests: jest.fn(),
  listPendingMapPlaces: jest.fn(),
  mergeMapPlace: jest.fn(),
  nearbyMapPlaces: jest.fn(),
  rejectMapPlace: jest.fn(),
  rejectMapRoleRequest: jest.fn(),
  removeMapMemberRole: jest.fn(),
  requestMapPlaceChanges: jest.fn(),
}));

jest.mock("./MapCanvas", () => ({
  __esModule: true,
  default: () => <div data-testid="proposal-map-preview" />,
}));

jest.mock("../profile/profileApi", () => ({
  getUserProfilesByUserIds: jest.fn().mockResolvedValue([]),
  searchProfiles: jest.fn().mockResolvedValue([]),
}));

import { getViewer } from "../auth/viewerApi";
import { getUserProfilesByUserIds } from "../profile/profileApi";
import {
  approveMapPlace,
  commentOnMapPlaceProposal,
  findLikelyDuplicateMapPlaces,
  listMapPlaceProposalActivity,
  listMapRoleMembers,
  listPendingMapRoleRequests,
  listPendingMapPlaces,
  mergeMapPlace,
  nearbyMapPlaces,
  requestMapPlaceChanges,
  removeMapMemberRole,
} from "./mapApi";
import MapAdminPage from "./MapAdminPage";

const getViewerMock = getViewer as jest.MockedFunction<typeof getViewer>;
const listPendingMock = listPendingMapPlaces as jest.MockedFunction<
  typeof listPendingMapPlaces
>;
const approveMock = approveMapPlace as jest.MockedFunction<
  typeof approveMapPlace
>;
const findLikelyDuplicatesMock =
  findLikelyDuplicateMapPlaces as jest.MockedFunction<
    typeof findLikelyDuplicateMapPlaces
  >;
const requestChangesMock = requestMapPlaceChanges as jest.MockedFunction<
  typeof requestMapPlaceChanges
>;
const mergeMapPlaceMock = mergeMapPlace as jest.MockedFunction<
  typeof mergeMapPlace
>;
const commentOnProposalMock = commentOnMapPlaceProposal as jest.MockedFunction<
  typeof commentOnMapPlaceProposal
>;
const listActivityMock = listMapPlaceProposalActivity as jest.MockedFunction<
  typeof listMapPlaceProposalActivity
>;
const listRoleRequestsMock = listPendingMapRoleRequests as jest.MockedFunction<
  typeof listPendingMapRoleRequests
>;
const listRoleMembersMock = listMapRoleMembers as jest.MockedFunction<
  typeof listMapRoleMembers
>;
const removeMapMemberRoleMock = removeMapMemberRole as jest.MockedFunction<
  typeof removeMapMemberRole
>;
const nearbyMapPlacesMock = nearbyMapPlaces as jest.MockedFunction<
  typeof nearbyMapPlaces
>;

const proposal = {
  id: "tempvs:proposal-1",
  status: "PENDING" as const,
  canonicalName: "Augusta Raurica",
  latitude: 47.533,
  longitude: 7.72,
  featureType: "HISTORIC_SETTLEMENT",
  createdByUserId: "author-1",
  createdAt: "2026-10-08T12:00:00.000Z",
};

beforeEach(() => {
  jest.clearAllMocks();
  listPendingMock.mockResolvedValue({ items: [proposal] });
  findLikelyDuplicatesMock.mockResolvedValue([]);
  listActivityMock.mockResolvedValue({ content: [], nextToken: undefined });
  listRoleRequestsMock.mockResolvedValue({ items: [] });
  listRoleMembersMock.mockResolvedValue({ content: [], nextToken: undefined });
  nearbyMapPlacesMock.mockResolvedValue([]);
  jest.mocked(getUserProfilesByUserIds).mockResolvedValue([]);
});

function renderAdmin() {
  return render(
    <MemoryRouter>
      <MapAdminPage />
    </MemoryRouter>,
  );
}

test("lets a map reviewer inspect but not decide proposals", async () => {
  getViewerMock.mockResolvedValue({
    userId: "reviewer-1",
    roles: ["MAP_REVIEWER"],
  });
  renderAdmin();

  expect(await screen.findByText("Augusta Raurica")).toBeInTheDocument();
  expect(screen.getByText(/Submitted by author-1/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Reject" })).toBeNull();
});

test("lets a map editor approve a proposal", async () => {
  getViewerMock.mockResolvedValue({
    userId: "editor-1",
    roles: ["MAP_EDITOR"],
  });
  approveMock.mockResolvedValue();
  renderAdmin();

  fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
  await waitFor(() =>
    expect(approveMock).toHaveBeenCalledWith("tempvs:proposal-1", undefined),
  );
  await waitFor(() => expect(screen.queryByText("Augusta Raurica")).toBeNull());
});

test("filters loaded proposals and opens a private point preview", async () => {
  getViewerMock.mockResolvedValue({
    userId: "reviewer-1",
    roles: ["MAP_REVIEWER"],
  });
  listPendingMock.mockResolvedValue({
    items: [
      proposal,
      {
        ...proposal,
        id: "tempvs:proposal-2",
        canonicalName: "Londinium",
        featureType: "SETTLEMENT",
      },
    ],
  });
  nearbyMapPlacesMock.mockResolvedValue([
    {
      id: "seed:basel",
      canonicalName: "Basel, Switzerland",
      latitude: 47.5596,
      longitude: 7.5886,
      featureType: "SETTLEMENT",
    },
  ]);
  renderAdmin();

  expect(await screen.findByText("Londinium")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox", { name: /filter loaded/i }), {
    target: { value: "augusta" },
  });
  expect(screen.getByText("Augusta Raurica")).toBeInTheDocument();
  expect(screen.queryByText("Londinium")).toBeNull();

  fireEvent.click(screen.getByText(/review submitted details and point/i));
  expect(await screen.findByTestId("proposal-map-preview")).toBeInTheDocument();
  expect(screen.getAllByText("47.533000, 7.720000").length).toBeGreaterThan(0);
  expect(await screen.findByText("Basel, Switzerland")).toBeInTheDocument();
  expect(nearbyMapPlacesMock).toHaveBeenCalledWith(
    47.533,
    7.72,
    25,
    expect.any(AbortSignal),
  );
});

test("lets a map editor request changes and removes the proposal from review", async () => {
  getViewerMock.mockResolvedValue({
    userId: "editor-1",
    roles: ["MAP_EDITOR"],
  });
  requestChangesMock.mockResolvedValue();
  renderAdmin();

  expect(
    await screen.findByRole("button", { name: "Request changes" }),
  ).toBeDisabled();
  fireEvent.change(
    await screen.findByRole("textbox", {
      name: "Review rationale for Augusta Raurica",
    }),
    { target: { value: "Please add a citation." } },
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Request changes" }),
  );
  await waitFor(() =>
    expect(requestChangesMock).toHaveBeenCalledWith(
      "tempvs:proposal-1",
      "Please add a citation.",
    ),
  );
  await waitFor(() => expect(screen.queryByText("Augusta Raurica")).toBeNull());
});

test("shows a field comparison before merging a duplicate proposal", async () => {
  getViewerMock.mockResolvedValue({
    userId: "editor-1",
    roles: ["MAP_EDITOR"],
  });
  findLikelyDuplicatesMock.mockResolvedValue([
    {
      id: "seed:augusta",
      canonicalName: "Augusta Raurica, Switzerland",
      latitude: 47.534,
      longitude: 7.721,
      featureType: "HISTORIC_SETTLEMENT",
      description: "Approved settlement",
    },
  ]);
  mergeMapPlaceMock.mockResolvedValue();
  renderAdmin();

  fireEvent.change(
    await screen.findByRole("textbox", {
      name: "Review rationale for Augusta Raurica",
    }),
    { target: { value: "This is the same approved settlement." } },
  );
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Compare with Augusta Raurica, Switzerland",
    }),
  );

  expect(
    await screen.findByRole("region", { name: "Place merge comparison" }),
  ).toBeInTheDocument();
  expect(screen.getByText("Approved target")).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", {
      name: "Confirm merge into Augusta Raurica, Switzerland",
    }),
  );
  await waitFor(() =>
    expect(mergeMapPlaceMock).toHaveBeenCalledWith(
      "tempvs:proposal-1",
      "seed:augusta",
      "This is the same approved settlement.",
    ),
  );
});

test("records a private reviewer comment in the proposal discussion", async () => {
  getViewerMock.mockResolvedValue({
    userId: "editor-1",
    roles: ["MAP_EDITOR"],
  });
  commentOnProposalMock.mockResolvedValue({
    id: "activity-1",
    placeId: "tempvs:proposal-1",
    kind: "COMMENTED",
    actorUserId: "editor-1",
    occurredAt: "2026-10-09T12:00:00.000Z",
    note: "Please add a citation.",
  });
  renderAdmin();
  fireEvent.click(
    await screen.findByText(/review submitted details and point/i),
  );
  const input = await screen.findByRole("textbox", {
    name: "Comment on Augusta Raurica",
  });
  fireEvent.change(input, { target: { value: "Please add a citation." } });
  fireEvent.click(screen.getByRole("button", { name: "Comment" }));
  await waitFor(() =>
    expect(commentOnProposalMock).toHaveBeenCalledWith(
      "tempvs:proposal-1",
      "Please add a citation.",
    ),
  );
  expect(await screen.findByText("Please add a citation.")).toBeInTheDocument();
});

test("shows an immutable field diff when a proposal was amended", async () => {
  getViewerMock.mockResolvedValue({
    userId: "editor-1",
    roles: ["MAP_EDITOR"],
  });
  listActivityMock.mockResolvedValue({ content: [
    {
      id: "revision-1",
      placeId: "tempvs:proposal-1",
      kind: "SUBMITTED",
      actorUserId: "author-1",
      occurredAt: "2026-10-08T12:00:00.000Z",
      revision: {
        version: 1,
        canonicalName: "Augusta Raurica",
        names: [{ value: "Augusta Raurica", preferred: true }],
        latitude: 47.533,
        longitude: 7.72,
        featureType: "HISTORIC_SETTLEMENT",
        description: "Initial note",
      },
    },
    {
      id: "revision-2",
      placeId: "tempvs:proposal-1",
      kind: "AMENDED",
      actorUserId: "author-1",
      occurredAt: "2026-10-09T12:00:00.000Z",
      revision: {
        version: 2,
        canonicalName: "Augusta Raurica",
        names: [{ value: "Augusta Raurica", preferred: true }],
        latitude: 47.534,
        longitude: 7.72,
        featureType: "HISTORIC_SETTLEMENT",
        description: "Corrected note",
      },
    },
  ], nextToken: undefined });
  renderAdmin();

  fireEvent.click(
    await screen.findByText(/review submitted details and point/i),
  );
  fireEvent.click(
    await screen.findByText("Show changes from revision 1"),
  );
  expect(await screen.findByText("Initial note")).toBeInTheDocument();
  expect(screen.getByText("Corrected note")).toBeInTheDocument();
  expect(screen.getAllByText("47.533000, 7.720000").length).toBeGreaterThan(0);
  expect(screen.getByText("47.534000, 7.720000")).toBeInTheDocument();
});

test("paginates Map role requests and confirms Map member removal", async () => {
  getViewerMock.mockResolvedValue({
    userId: "map-admin-1",
    roles: ["MAP_ADMIN"],
  });
  listRoleRequestsMock
    .mockResolvedValueOnce({
      items: [
        {
          id: "role-request-1",
          userId: "user-1",
          role: "MAP_REVIEWER",
          status: "PENDING",
          createdAt: "2026-10-10T12:00:00.000Z",
          updatedAt: "2026-10-10T12:00:00.000Z",
        },
      ],
      nextCursor: "next-page",
    })
    .mockResolvedValueOnce({
      items: [
        {
          id: "role-request-2",
          userId: "user-2",
          role: "MAP_EDITOR",
          status: "PENDING",
          createdAt: "2026-10-10T12:01:00.000Z",
          updatedAt: "2026-10-10T12:01:00.000Z",
        },
      ],
    });
  listRoleMembersMock.mockResolvedValue({ content: [
    {
      userId: "member-1",
      email: "member@example.test",
      name: "Map Member",
      roles: ["MAP_REVIEWER"],
    },
  ], nextToken: undefined });
  removeMapMemberRoleMock.mockResolvedValue();
  renderAdmin();

  fireEvent.click(
    await screen.findByRole("tab", { name: "Role requests" }),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Load more requests" }),
  );
  await waitFor(() =>
    expect(listRoleRequestsMock).toHaveBeenLastCalledWith("next-page"),
  );
  expect(await screen.findByText("user-2")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("tab", { name: "Map members" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Remove Map Member from the Map" }),
  );
  expect(await screen.findByText("Remove Map member")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Yes" }));
  await waitFor(() =>
    expect(removeMapMemberRoleMock).toHaveBeenCalledWith(
      "member-1",
      "MAP_REVIEWER",
    ),
  );
});

test("keeps direct member assignment in the Map members modal", async () => {
  getViewerMock.mockResolvedValue({
    userId: "map-admin-1",
    roles: ["MAP_ADMIN"],
  });
  renderAdmin();

  fireEvent.click(
    await screen.findByRole("tab", { name: "Role requests" }),
  );
  expect(
    screen.queryByLabelText("Find a user profile to assign a Map role"),
  ).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("tab", { name: "Map members" }));
  fireEvent.click(await screen.findByRole("button", { name: "Add Map member" }));
  expect(
    await screen.findByLabelText("Search user profiles to add"),
  ).toBeInTheDocument();
  expect(screen.getByText("Add Map member")).toBeInTheDocument();
});
