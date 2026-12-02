import React, { useCallback, useState } from 'react';
import { useIntl } from 'react-intl';
import { Id } from '../profile/profileTypes';
import { getProfileClubPage, isClubServiceUnavailable } from './clubApi';
import ProfileRelationshipPanel from '../profile/components/ProfileRelationshipPanel';
import ClubThumbnailList from './ClubThumbnailList';
import usePagedList from '../util/usePagedList';
import { Button } from 'react-bootstrap';
import './clubs.css';

export default function ProfileClubPanel({ profileId, hideWhenEmpty = false }: { profileId: Id; period?: string; editable: boolean; hideWhenEmpty?: boolean }) {
  const intl = useIntl();
  const t = (key: string, defaultMessage: string) => intl.formatMessage({ id: `clubs.${key}`, defaultMessage });
  const [unavailable, setUnavailable] = useState(false);
  const readPage = useCallback(async (token: string | undefined, signal: AbortSignal) => {
    setUnavailable(false);
    try {
      return await getProfileClubPage(profileId, 'clubs', token, signal);
    } catch (cause) {
      if (!signal.aborted && isClubServiceUnavailable(cause)) {
        setUnavailable(true);
        return { content: [] };
      }
      throw cause;
    }
  }, [profileId]);
  const { items: clubs, loading, hasMore, loadMore, error } = usePagedList(readPage);
  return <ProfileRelationshipPanel
    title={t('title', 'Clubs')}
    items={clubs}
    loaded={!loading || clubs.length > 0}
    loadingMore={loading && clubs.length > 0}
    filterPlaceholder={t('filterMemberships', 'Filter club memberships')}
    getSearchText={club => `${club.name} ${club.alias || ''}`}
    renderItems={visibleClubs => <ClubThumbnailList clubs={visibleClubs} />}
    emptyText={t('noMemberships', 'No club memberships yet.')}
    noMatchesText={t('noMatchingMemberships', 'No club memberships match this filter.')}
    error={error}
    onRetry={loadMore}
    headerAction={hasMore && <Button size="sm" variant="outline-dark" disabled={loading} onClick={loadMore}>
      Load more clubs
    </Button>}
    className={unavailable ? 'club-service-unavailable' : undefined}
    hideWhenEmpty={hideWhenEmpty && !hasMore}
  />;
}
