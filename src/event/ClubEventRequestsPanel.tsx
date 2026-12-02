import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Button } from 'react-bootstrap';
import { FaCheck, FaTimes } from 'react-icons/fa';
import { Link } from 'react-router-dom';

import TextFilterInput from '../component/TextFilterInput';
import ThumbnailList from '../component/ThumbnailList';
import usePagedList from '../util/usePagedList';
import { buildProfileLabel } from '../profile/currentProfile';
import { fetchProfileById } from '../profile/profileApi';
import ProfileThumbnailLink from '../profile/components/ProfileThumbnailLink';
import { Profile } from '../profile/profileTypes';
import {
  decideClubApplication,
  EventApplication,
  getClubEventParticipationRequests,
  getEvent,
  TempvsEvent,
} from './eventApi';

type RequestRow = {
  application: EventApplication;
  event: TempvsEvent | null;
  profile: Profile | null;
};

type Props = {
  clubId: string | number;
  reviewerProfileId?: string;
};

const ApproveIcon = FaCheck as React.ComponentType<{ 'aria-hidden'?: string }>;
const RejectIcon = FaTimes as React.ComponentType<{ 'aria-hidden'?: string }>;

function loadProfile(profileId: string): Promise<Profile | null> {
  return new Promise(resolve => fetchProfileById(profileId, {
    onSuccess: resolve,
    onMissing: () => resolve(null),
    onError: () => resolve(null),
  }));
}

export default function ClubEventRequestsPanel({ clubId, reviewerProfileId }: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');
  const [revision, setRevision] = useState(0);
  const readPage = useCallback(async (nextToken: string | undefined, signal: AbortSignal) => {
    const page = await getClubEventParticipationRequests(clubId, nextToken, signal);
    const eventReads = new Map<string, Promise<TempvsEvent | null>>();
    const profileReads = new Map<string, Promise<Profile | null>>();
    const content: RequestRow[] = await Promise.all(page.content.map(async (application) => {
      const { eventId, profileId } = application;
      if (!eventReads.has(eventId)) eventReads.set(eventId, getEvent(eventId, signal).catch(() => null));
      if (profileId && !profileReads.has(profileId)) profileReads.set(profileId, loadProfile(profileId));
      return {
        application,
        event: (await eventReads.get(eventId)) ?? null,
        profile: profileId ? (await profileReads.get(profileId)) ?? null : null,
      };
    }));
    return { ...page, content };
  }, [clubId]);
  const { items: rows, setItems: setRows, loading, error: readError, hasMore, loadMore } =
    usePagedList(readPage, true, revision);

  const visibleRows = useMemo(() => {
    const query = filter.trim().toLocaleLowerCase();
    if (!query) return rows;
    return rows.filter(row => [
      row.event?.name,
      row.profile ? buildProfileLabel(row.profile) : undefined,
    ].some(value => value?.toLocaleLowerCase().includes(query)));
  }, [filter, rows]);

  const decide = async (application: EventApplication, decision: 'approve' | 'reject') => {
    if (!reviewerProfileId) {
      setError('A personal profile is required to review event participation requests.');
      return;
    }
    setBusyId(application.id);
    setError('');
    try {
      await decideClubApplication(application.eventId, application.id, decision, reviewerProfileId);
      setRows(current => current.filter(row => row.application.id !== application.id));
    } catch (caught) {
      setError((caught as Error).message || 'Unable to review this event participation request.');
    } finally {
      setBusyId(null);
    }
  };

  return <section className="club-panel">
    <div className="club-list-heading">
      <h2>Event participation requests</h2>
      <div className="d-flex gap-2">
        <TextFilterInput value={filter} onChange={setFilter} placeholder="Filter event requests" ariaLabel="Filter event requests" className="club-list-filter" />
        <Button size="sm" variant="outline-secondary" disabled={loading || busyId != null} onClick={() => setRevision(value => value + 1)}>Refresh</Button>
      </div>
    </div>
    {(error || readError) && <Alert variant="danger">{error || readError} {readError && <Button variant="link" onClick={loadMore}>Retry</Button>}</Alert>}
    {!loading && !error && !readError && !hasMore && rows.length === 0 && <p>No event participation requests are waiting for club approval.</p>}
    {!loading && !error && !readError && !hasMore && rows.length > 0 && visibleRows.length === 0 && <p>No event requests match this filter.</p>}
    {visibleRows.length > 0 && <ThumbnailList items={visibleRows} getKey={row => `${row.application.eventId}:${row.application.id}`}
      label="Event participation requests" className="club-member-list" renderItem={row => <>
          <div className="profile-list-entry club-event-request-entry">
            {row.profile ? <ProfileThumbnailLink profile={row.profile} /> : <span>Profile unavailable</span>}
            <span className="club-event-request-event">
              {row.event ? <Link to={`/events/${row.event.id}`}>{row.event.name}</Link> : 'Event unavailable'}
            </span>
          </div>
          <div className="club-actions">
            <Button className="club-icon-action" size="sm" variant="outline-success" disabled={busyId != null} aria-label="Approve event participation request" title="Approve" onClick={() => void decide(row.application, 'approve')}><ApproveIcon aria-hidden="true" /></Button>
            <Button className="club-icon-action" size="sm" variant="outline-danger" disabled={busyId != null} aria-label="Reject event participation request" title="Reject" onClick={() => void decide(row.application, 'reject')}><RejectIcon aria-hidden="true" /></Button>
          </div>
        </>} />}
    {hasMore && <Button size="sm" variant="outline-dark" disabled={loading} onClick={loadMore}>Load more requests</Button>}
    {loading && <p role="status">Loading event participation requests…</p>}
  </section>;
}
