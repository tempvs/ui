import React, { useEffect, useState } from 'react';
import { Alert, Button, Modal } from 'react-bootstrap';
import { FaUserMinus } from 'react-icons/fa';
import { Link } from 'react-router-dom';
import ConfirmationModal from '../component/ConfirmationModal';
import TextFilterInput from '../component/TextFilterInput';
import { formatAppDateTime } from '../i18n/appLocale';
import GuideWorkspace from '../onboarding/GuideWorkspace';
import { Club, getClub } from '../club/clubApi';
import ProfileCollectionPanel from '../profile/components/ProfileCollectionPanel';
import ProfileThumbnailLink from '../profile/components/ProfileThumbnailLink';
import { buildProfileLabel } from '../profile/currentProfile';
import { fetchProfileById } from '../profile/profileApi';
import { Profile } from '../profile/profileTypes';
import {
  decideEventApplication,
  EventApplication,
  EventOccurrence,
  getEventApplications,
  getEventFollowers,
  getEventParticipants,
  removeEventClubParticipation,
  unfollowEvent,
} from './eventApi';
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
  occurrences?: EventOccurrence[];
};
type Removal = { kind: 'follower'; profile: Profile } | { kind: 'participant'; profile: Profile; application: EventApplication };
type ClubRemoval = { club: Club; applications: EventApplication[] };
const RemoveIcon = FaUserMinus as React.ComponentType<{ 'aria-hidden'?: string }>;

function loadProfile(profileId: string): Promise<Profile | null> {
  return new Promise(resolve => fetchProfileById(profileId, { onSuccess: resolve, onMissing: () => resolve(null), onError: () => resolve(null) }));
}

export default function EventPeoplePanels({ eventId, canManage, revision, onChanged, showPeople = true, showApprovals = true, showFollowers = showPeople, showParticipants = showPeople, occurrences }: Props) {
  const [followers, setFollowers] = useState<Profile[]>([]);
  const [participantApplications, setParticipantApplications] = useState<EventApplication[]>([]);
  const [pending, setPending] = useState<EventApplication[]>([]);
  const [applicationFilter, setApplicationFilter] = useState('');
  const [profilesById, setProfilesById] = useState<Record<string, Profile>>({});
  const [clubsById, setClubsById] = useState<Record<string, Club>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [clubRemoval, setClubRemoval] = useState<ClubRemoval | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    const load = async () => {
      try {
        let queueError = '';
        const [followerPage, participantPage, applicationPage] = await Promise.all([
          showFollowers ? getEventFollowers(eventId) : Promise.resolve({ content: [] }),
          showParticipants ? getEventParticipants(eventId) : Promise.resolve({ content: [] }),
          showApprovals && canManage ? getEventApplications(eventId).catch(caught => { queueError = (caught as Error).message; return { content: [] }; }) : Promise.resolve({ content: [] }),
        ]);
        const applications = [...participantPage.content, ...applicationPage.content];
        const ids = Array.from(new Set([...followerPage.content, ...applications.map(value => value.profileId).filter((value): value is string => Boolean(value))]));
        const clubIds = Array.from(new Set(applications.map(value => value.clubId).filter((value): value is string => Boolean(value))));
        const [loaded, loadedClubs] = await Promise.all([
          Promise.all(ids.map(loadProfile)),
          Promise.all(clubIds.map(clubId => getClub(clubId).catch(() => null))),
        ]);
        const availableProfiles = loaded.filter((profile): profile is Profile => profile !== null);
        if (!active) return;
        const byId = Object.fromEntries(availableProfiles.map(profile => [String(profile.id), profile]));
        setProfilesById(byId);
        setClubsById(Object.fromEntries(loadedClubs.filter((club): club is Club => club !== null).map(club => [String(club.id), club])));
        setFollowers(followerPage.content.map(id => byId[id]).filter(Boolean));
        setParticipantApplications(participantPage.content);
        setPending(applicationPage.content);
        setError(queueError);
      } catch (caught) { if (active) setError((caught as Error).message); }
      finally { if (active) setLoading(false); }
    };
    void load(); return () => { active = false; };
  }, [canManage, eventId, revision, showApprovals, showFollowers, showParticipants]);

  const decide = async (application: EventApplication, decision: 'approve' | 'reject') => {
    setBusy(true); setError('');
    try {
      await decideEventApplication(eventId, application.id, decision);
      setPending(current => current.filter(candidate => candidate.id !== application.id));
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

  const query = applicationFilter.trim().toLocaleLowerCase();
  const applicationEntries = pending.map(application => {
    const profile = application.profileId ? profilesById[String(application.profileId)] : undefined;
    const club = application.clubId ? clubsById[String(application.clubId)] : undefined;
    const title = application.applicantType === 'CLUB'
      ? club?.name || 'Club unavailable'
      : profile ? buildProfileLabel(profile) : 'Profile unavailable';
    const summary = application.applicantType === 'CLUB' ? 'Club application' : club?.name || 'Individual application';
    return {
      id: application.id,
      title,
      summary,
      status: { label: 'Pending', tone: 'pending' as const },
      application,
      profile,
      club,
    };
  }).filter(entry => `${entry.title} ${entry.summary}`.toLocaleLowerCase().includes(query));

  return <div className="event-people-panels">
    {error && <Alert variant="danger">{error}</Alert>}
    <div className="event-people-grid">
      {showFollowers && <ProfileCollectionPanel title="Followers" profiles={followers} filterPlaceholder="Filter followers" emptyText="No followers yet." loading={loading} renderActions={profile => canManage ? <Button size="sm" variant="outline-danger" aria-label="Remove follower" title="Remove follower" onClick={() => setRemoval({ kind: 'follower', profile })}><RemoveIcon aria-hidden="true" /></Button> : null} />}
      {showParticipants && <EventParticipationCollectionPanel title="Members" applications={participantApplications} profilesById={profilesById} clubsById={clubsById} filterPlaceholder="Filter members" emptyText="No approved members yet." loading={loading} renderActions={(application, profile) => canManage ? <Button size="sm" variant="outline-danger" aria-label="Remove member" title="Remove member" onClick={() => setRemoval({ kind: 'participant', profile, application })}><RemoveIcon aria-hidden="true" /></Button> : null} renderClubActions={canManage ? (club, applications) => <Button className="club-icon-action" size="sm" variant="outline-danger" aria-label="Remove club participation" title="Remove club participation" onClick={() => setClubRemoval({ club, applications })}><RemoveIcon aria-hidden="true" /></Button> : undefined} />}
    </div>
    {showApprovals && canManage && <section className="club-panel" aria-labelledby="event-review-title">
      <div className="workspace-heading align-items-center mb-3">
        <h2 id="event-review-title" className="h5 mb-0">Participation applications</h2>
        {pending.length > 0 && <TextFilterInput value={applicationFilter} onChange={setApplicationFilter} placeholder="Filter applications" ariaLabel="Filter applications" />}
      </div>
      {loading && <p role="status">Loading applications…</p>}
      {!loading && !error && applicationEntries.length === 0 && (
        <p className="text-muted mb-0">{pending.length ? 'No applications match this filter.' : 'No applications are waiting for event approval.'}</p>
      )}
      {applicationEntries.length > 0 && <GuideWorkspace
        key={eventId}
        entries={applicationEntries}
        listLabel="Applications to review"
        detailLabel="Event application details"
        backLabel="Back to applications"
        renderDetail={({ title, summary, application, profile, club }) => {
          const occurrence = occurrences?.find(candidate => candidate.id === application.occurrenceId);
          return <>
            <header className="workspace-heading"><h3>{title}</h3><span className="workspace-status" data-tone="pending">Pending</span></header>
            <p className="mt-3 mb-2">{summary}</p>
            {profile && <ProfileThumbnailLink profile={profile} />}
            {club && <Link className="d-block mt-2" to={`/clubs/${club.alias || club.id}`}>{club.name}</Link>}
            <dl className="mt-3 mb-0">
              <dt>Event date</dt><dd>{occurrence ? formatAppDateTime(occurrence.startsAt) : 'Date unavailable'}</dd>
              {application.applicantType === 'CLUB' && <><dt>Attendees</dt><dd>{application.attendees?.length || 0}</dd></>}
            </dl>
            <footer className="workspace-actions">
              <Button variant="outline-danger" disabled={busy || loading} onClick={() => void decide(application, 'reject')}>Reject application</Button>
              <Button variant="dark" disabled={busy || loading} onClick={() => void decide(application, 'approve')}>Approve application</Button>
            </footer>
          </>;
        }}
      />}
    </section>}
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
