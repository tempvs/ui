import React, { Suspense, lazy } from "react";
import "bootstrap/dist/css/bootstrap.css";

import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useParams,
} from "react-router-dom";

import "./App.css";
import { PageShellContext } from "./component/PageHeader";
import AppNotice from "./component/AppNotice";
import Header from "./header/Header";
import { profileSetupPath } from "./onboarding/profileSetupPath";
import { useCurrentProfileValue } from "./profile/currentProfile";

// Route modules contain the expensive editors, feeds, and MapLibre runtime.
// Keeping them out of the application shell prevents a profile visit from
// parsing every feature in the product before it can paint.
const ProfilePage = lazy(() => import("./profile/ProfilePage"));
const ProfileAdminPage = lazy(() => import("./profile/ProfileAdminPage"));
const StashPage = lazy(() => import("./profile/StashPage"));
const StashAdminPage = lazy(() => import("./profile/StashAdminPage"));
const StashItemPage = lazy(() => import("./profile/StashItemPage"));
const StashItemAdminPage = lazy(() => import("./profile/StashItemAdminPage"));
const LibraryPage = lazy(() => import("./library/LibraryPage"));
const HomePage = lazy(() => import("./HomePage"));
const ChatPage = lazy(() => import("./chat/ChatPage"));
const ClubsPage = lazy(() => import("./club/ClubsPage"));
const ClubPage = lazy(() => import("./club/ClubPage"));
const ClubAdminPage = lazy(() => import("./club/ClubAdminPage"));
const EventsPage = lazy(() => import("./event/EventsPage"));
const EventPage = lazy(() => import("./event/EventPage"));
const EventAdminPage = lazy(() => import("./event/EventAdminPage"));
const NotificationsPage = lazy(() => import("./notification/NotificationsPage"));
const MapAdminPage = lazy(() => import("./map/MapAdminPage"));
const MapPlacePage = lazy(() => import("./map/MapPlacePage"));
const MapPlaceProposalsPage = lazy(() => import("./map/MapPlaceProposalsPage"));
const MapProposalPage = lazy(() => import("./map/MapProposalPage"));
const MapPlaceEditPage = lazy(() => import("./map/MapPlaceEditPage"));
const MapPage = lazy(() => import("./map/MapPage"));
const SavedMapsPage = lazy(() => import("./map/SavedMapsPage"));

function ProfilePageWithParam() {
  const { id } = useParams();
  const currentProfileValue = useCurrentProfileValue();
  return (
    <ProfilePage
      key={`profile:${id || ""}`}
      id={id}
      currentProfileValue={currentProfileValue}
    />
  );
}

function ProfileAdminPageWithParam() {
  const { id } = useParams();
  return <ProfileAdminPage key={`profile-admin:${id || ""}`} />;
}

function UserProfilePageWithParam() {
  const { userId } = useParams();
  const currentProfileValue = useCurrentProfileValue();
  return (
    <ProfilePage
      key={`user-profile:${userId || ""}`}
      userId={userId}
      currentProfileValue={currentProfileValue}
    />
  );
}

function CurrentProfilePage() {
  const currentProfileValue = useCurrentProfileValue();
  return <ProfilePage currentProfileValue={currentProfileValue} />;
}

function LibraryPeriodPage() {
  return <LibraryPage view="period" />;
}

function LibrarySourcePage() {
  return <LibraryPage view="source" />;
}
function LibrarySourceEditPage() {
  return <LibraryPage view="source-edit" />;
}
function LibrarySourceChangesetPage() {
  return <LibraryPage view="changeset" />;
}

function LibraryAdminPage() {
  return <LibraryPage view="admin" />;
}
function LibrarySourceProposalsPage() {
  return <LibraryPage view="proposals" />;
}
function LibraryPendingProposalsPage() {
  return <LibraryPage view="pending-proposals" />;
}

function ChatConversationPage() {
  return <ChatPage />;
}

function ClubPageWithParam() {
  const { id } = useParams();
  return <ClubPage key={id} />;
}

function MapPlacePageWithParam() {
  const { placeId } = useParams();
  return <MapPlacePage key={`map-place:${placeId || ""}`} id={placeId} />;
}

function MapPlaceEditPageWithParam() {
  const { placeId } = useParams();
  return (
    <MapPlaceEditPage key={`map-place-edit:${placeId || ""}`} id={placeId} />
  );
}

function MapPlaceProposalsPageWithParam() {
  const { placeId } = useParams();
  return (
    <MapPlaceProposalsPage
      key={`map-place-proposals:${placeId || ""}`}
      id={placeId}
    />
  );
}

function MapProposalPageWithParam() {
  const { proposalId } = useParams();
  return (
    <MapProposalPage key={`map-proposal:${proposalId || ""}`} id={proposalId} />
  );
}

/** Keeps the horizontal navigation mounted while React Router swaps page content. */
function AppShell() {
  const [headerMount, setHeaderMount] = React.useState<HTMLDivElement | null>(
    null,
  );
  return (
    <>
      <Header />
      <AppNotice />
      <div
        ref={setHeaderMount}
        className="app-shell-header-slot px-4 px-xl-5"
      />
      {headerMount && (
        <PageShellContext.Provider value={{ headerMount }}>
          {/* Keep the persistent header outside the loading boundary. React
              Bootstrap's hidden modals retain layout effects, and replaying
              them whenever a lazy route resolves can cause an update loop. */}
          <Suspense fallback={<div className="p-4 text-center text-muted">Loading…</div>}>
            <Outlet />
          </Suspense>
        </PageShellContext.Provider>
      )}
    </>
  );
}

function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<HomePage />} />
            <Route path={profileSetupPath} element={<HomePage showSetup />} />
            <Route path="/profile" element={<CurrentProfilePage />} />
            <Route
              path="/profile/user/:userId"
              element={<UserProfilePageWithParam />}
            />
            <Route
              path="/profile/:id/admin"
              element={<ProfileAdminPageWithParam />}
            />
            <Route path="/profile/:id" element={<ProfilePageWithParam />} />
            <Route path="/stash/:id" element={<StashPage />} />
            <Route path="/stash/:id/admin" element={<StashAdminPage />} />
            <Route
              path="/stash/:id/items/:itemId/admin"
              element={<StashItemAdminPage />}
            />
            <Route
              path="/stash/:id/items/:itemId"
              element={<StashItemPage />}
            />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/library/guide" element={<LibraryPage view="guide" />} />
            <Route
              path="/library/admin"
              element={<Navigate replace to="/library/admin/members" />}
            />
            <Route path="/library/admin/:tab" element={<LibraryAdminPage />} />
            <Route
              path="/library/source/:sourceId/edit"
              element={<LibrarySourceEditPage />}
            />
            <Route
              path="/library/source/:sourceId/changesets/:changesetId"
              element={<LibrarySourceChangesetPage />}
            />
            <Route
              path="/library/source/:sourceId/proposals"
              element={<LibrarySourceProposalsPage />}
            />
            <Route
              path="/library/proposals"
              element={<LibraryPendingProposalsPage />}
            />
            <Route
              path="/library/period/:period/proposals"
              element={<LibraryPendingProposalsPage />}
            />
            <Route
              path="/library/period/:period"
              element={<LibraryPeriodPage />}
            />
            <Route
              path="/library/source/:sourceId"
              element={<LibrarySourcePage />}
            />
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/clubs" element={<ClubsPage />} />
            <Route path="/clubs/:id/admin" element={<ClubAdminPage />} />
            <Route path="/clubs/:id" element={<ClubPageWithParam />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/events/:eventId/admin" element={<EventAdminPage />} />
            <Route path="/events/:eventId" element={<EventPage />} />
            <Route path="/map" element={<MapPage />} />
            <Route path="/map/saved" element={<SavedMapsPage />} />
            <Route path="/map/admin" element={<MapAdminPage />} />
            <Route
              path="/map/place/:placeId"
              element={<MapPlacePageWithParam />}
            />
            <Route
              path="/map/place/:placeId/proposals"
              element={<MapPlaceProposalsPageWithParam />}
            />
            <Route
              path="/map/proposals/:proposalId"
              element={<MapProposalPageWithParam />}
            />
            <Route
              path="/map/place/:placeId/edit"
              element={<MapPlaceEditPageWithParam />}
            />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route
              path="/chat/:conversationId"
              element={<ChatConversationPage />}
            />
          </Route>
        </Routes>
      </BrowserRouter>
    </div>
  );
}

export default App;
