import React, { useCallback, useState } from 'react';
import { Alert, Button, Modal } from 'react-bootstrap';
import { FaCheck, FaTimes, FaUserMinus } from 'react-icons/fa';
import ConfirmationModal from '../component/ConfirmationModal';
import { Club, getClub } from '../club/clubApi';
import ProfileCollectionPanel from '../profile/components/ProfileCollectionPanel';
import { buildProfileLabel } from '../profile/currentProfile';
import { fetchProfileById } from '../profile/profileApi';
import { Profile } from '../profile/profileTypes';
import {
  decideEventApplication,
  EventApplication,
  getEventApplications,
  getEventFollowers,
  getEventParticipants,
  removeEventClubParticipation,
  unfollowEvent,
} from './eventApi';
import usePagedList, { type ListPage } from '../util/usePagedList';
import EventParticipationCollectionPanel from './EventParticipationCollectionPanel';

type Props = {
  eventId: string;
  canManage: boolean;
  revision: number;
  onChanged: () => void;
  showPeople?: boolean;
  showApprovals?: boolean;
  showFollowers?: boolean;
  showParticipants?: boolean;
};
type Removal = { kind: 'follower'; profile: Profile } | { kind: 'participant'; profile: Profile; application: EventApplication };
type ClubRemoval = { club: Club; applications: EventApplication[] };
const RemoveIcon = FaUserMinus as React.ComponentType<{ 'aria-hidden'?: string }>;
const ApproveIcon = FaCheck as React.ComponentType<{ 'aria-hidden'?: string }>;
const RejectIcon = FaTimes as React.ComponentType<{ 'aria-hidden'?: string }>;

function loadProfile(profileId: string): Promise<Profile | null> {
  return new Promise(resolve => fetchProfileById(profileId, { onSuccess: resolve, onMissing: () => resolve(null), onError: () => resolve(null) }));
}

async function hydrateApplications(result: Promise<ListPage<EventApplication>>) {
  const page = await result;
  const profiles = new Map<string, Promise<Profile | null>>();
  const clubs = new Map<string, Promise<Club | null>>();
  for (const { profileId, clubId } of page.content) {
    if (profileId && !profiles.has(profileId)) profiles.set(profileId, loadProfile(profileId));
    if (clubId && !clubs.has(clubId)) clubs.set(clubId, getClub(clubId).catch(() => null));
  }
  const content = await Promise.all(page.content.map(async (application) => ({
    application,
    profile: application.profileId ? await profiles.get(application.profileId) : null,
    club: application.clubId ? await clubs.get(application.clubId) : null,
  })));
  return { ...page, content };
}

function moreButton(page: { hasMore: boolean; loading: boolean; loadMore: () => void }, label: string) {
  return page.hasMore ? (
    <Button size="sm" variant="outline-dark" disabled={page.loading} onClick={page.loadMore}>
      Load more {label}
    </Button>
  ) : undefined;
}

export default function EventPeoplePanels({ eventId, canManage, revision, onChanged, showPeople = true, showApprovals = true, showFollowers = showPeople, showParticipants = showPeople }: Props) {
  const readFollowers = useCallback(async (token: string | undefined, signal: AbortSignal) => {
    const page = await getEventFollowers(eventId, token, signal);
    const profiles = await Promise.all(page.content.map(loadProfile));
    return { ...page, content: profiles.filter((profile): profile is Profile => profile !== null) };
  }, [eventId]);
  const readParticipants = useCallback((token: string | undefined, signal: AbortSignal) =>
    hydrateApplications(getEventParticipants(eventId, token, signal)), [eventId]);
  const readPending = useCallback((token: string | undefined, signal: AbortSignal) =>
    hydrateApplications(getEventApplications(eventId, token, signal)), [eventId]);
  const followers = usePagedList(readFollowers, showFollowers, revision);
  const participants = usePagedList(readParticipants, showParticipants, revision);
  const pending = usePagedList(readPending, showApprovals && canManage, revision);
  const applications = [...participants.items, ...pending.items];
  const profilesById = Object.fromEntries(applications.flatMap(({ profile }) =>
    profile ? [[String(profile.id), profile]] : [],
  ));
  const clubsById = Object.fromEntries(applications.flatMap(({ club }) =>
    club ? [[String(club.id), club]] : [],
  ));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [clubRemoval, setClubRemoval] = useState<ClubRemoval | null>(null);

  const decide = async (application: EventApplication, decision: 'approve' | 'reject') => {
    setBusy(true); setError('');
    try {
      await decideEventApplication(eventId, application.id, decision);
      onChanged();
    } catch (caught) { setError((caught as Error).message); }
    finally { setBusy(false); }
  };
  const confirmRemoval = async () => {
    if (!removal) return;
    setBusy(true); setError('');
    try {
      if (removal.kind === 'follower') await unfollowEvent(eventId, String(removal.profile.id));
      else await decideEventApplication(eventId, removal.application.id, 'complete');
      setRemoval(null); onChanged();
    } catch (caught) { setError((caught as Error).message); }
    finally { setBusy(false); }
  };
  const confirmClubRemoval = async (mode: 'REMOVE_ALL' | 'KEEP_PARTICIPANTS') => {
    if (!clubRemoval) return;
    setBusy(true); setError('');
    try {
      await removeEventClubParticipation(eventId, clubRemoval.club.id, mode);
      setClubRemoval(null); onChanged();
    } catch (caught) { setError((caught as Error).message); }
    finally { setBusy(false); }
  };

  return <div className="event-people-panels">
    {error && <Alert variant="danger">{error}</Alert>}
    <div className="event-people-grid">
      {showFollowers && <ProfileCollectionPanel title="Followers" profiles={followers.items} filterPlaceholder="Filter followers" emptyText="No followers yet." loading={followers.loading} error={followers.error} onRetry={followers.loadMore} headerAction={moreButton(followers, "followers")} renderActions={profile => canManage ? <Button size="sm" variant="outline-danger" aria-label="Remove follower" title="Remove follower" onClick={() => setRemoval({ kind: 'follower', profile })}><RemoveIcon aria-hidden="true" /></Button> : null} />}
      {showParticipants && <EventParticipationCollectionPanel title="Members" applications={participants.items.map(({ application }) => application)} profilesById={profilesById} clubsById={clubsById} filterPlaceholder="Filter members" emptyText="No approved members yet." loading={participants.loading} error={participants.error} onRetry={participants.loadMore} headerAction={moreButton(participants, "members")} renderActions={(application, profile) => canManage ? <Button size="sm" variant="outline-danger" aria-label="Remove member" title="Remove member" onClick={() => setRemoval({ kind: 'participant', profile, application })}><RemoveIcon aria-hidden="true" /></Button> : null} renderClubActions={canManage ? (club, applications) => <Button className="club-icon-action" size="sm" variant="outline-danger" aria-label="Remove club participation" title="Remove club participation" onClick={() => setClubRemoval({ club, applications })}><RemoveIcon aria-hidden="true" /></Button> : undefined} />}
      {showApprovals && canManage && <EventParticipationCollectionPanel title="Participation applications" applications={pending.items.map(({ application }) => application)} profilesById={profilesById} clubsById={clubsById} filterPlaceholder="Filter applications" emptyText="No applications are waiting for event approval." loading={pending.loading} error={pending.error} onRetry={pending.loadMore} headerAction={moreButton(pending, "applications")} renderActions={application => <div className="event-review-actions"><Button size="sm" variant="outline-success" disabled={busy} aria-label="Approve application" onClick={() => void decide(application, 'approve')}><ApproveIcon aria-hidden="true" /></Button><Button size="sm" variant="outline-danger" disabled={busy} aria-label="Reject application" onClick={() => void decide(application, 'reject')}><RejectIcon aria-hidden="true" /></Button></div>} />}
    </div>
    <ConfirmationModal show={removal != null} title={removal?.kind === 'follower' ? 'Remove follower' : 'Remove member'} message={removal ? <>Remove <strong>{buildProfileLabel(removal.profile)}</strong> from this event?</> : ''} confirmLabel="Remove" busy={busy} onHide={() => { if (!busy) setRemoval(null); }} onConfirm={() => void confirmRemoval()} />
    <Modal show={clubRemoval != null} onHide={() => { if (!busy) setClubRemoval(null); }} centered>
      <Modal.Header closeButton={!busy}><Modal.Title>Remove club participation</Modal.Title></Modal.Header>
      <Modal.Body>Do you want to remove <strong>{clubRemoval?.club.name}</strong> together with all its participants, or remove only the club and keep those profiles as individual participants?</Modal.Body>
      <Modal.Footer>
        <Button variant="outline-secondary" disabled={busy} onClick={() => setClubRemoval(null)}>Cancel</Button>
        <Button variant="outline-danger" disabled={busy} onClick={() => void confirmClubRemoval('KEEP_PARTICIPANTS')}>Remove club only</Button>
        <Button variant="danger" disabled={busy} onClick={() => void confirmClubRemoval('REMOVE_ALL')}>Remove club and participants</Button>
      </Modal.Footer>
    </Modal>
  </div>;
}
