import React from 'react';

import SectionBreadcrumb from '../../component/SectionBreadcrumb';
import { buildClubProfileLabel, PeriodLabelResolver, ProfileLabelSource } from '../profileLabels';

type ClubProfile = NonNullable<ProfileLabelSource> & {
  id?: string | number;
  alias?: string | null;
};

type ProfilePathBuilder = (profile: ClubProfile) => string;

type ProfileHeaderBreadcrumbProps = {
  ownerLink?: string | null;
  ownerLabel?: React.ReactNode;
  currentProfile: ClubProfile;
  siblingClubProfiles?: ClubProfile[];
  getCanonicalProfilePath: ProfilePathBuilder;
  getPeriodLabel: PeriodLabelResolver;
  switcherLabel: string;
};

function buildProfilePath(getCanonicalProfilePath: ProfilePathBuilder, profile: ClubProfile): string {
  return getCanonicalProfilePath(profile);
}

export default function ProfileHeaderBreadcrumb({
  ownerLink,
  ownerLabel,
  currentProfile,
  siblingClubProfiles = [],
  getCanonicalProfilePath,
  getPeriodLabel,
  switcherLabel,
}: ProfileHeaderBreadcrumbProps) {
  const currentLabel = buildClubProfileLabel(currentProfile, getPeriodLabel);
  const currentItem = {
    label: currentLabel,
    to: buildProfilePath(getCanonicalProfilePath, currentProfile),
    switcher: {
      id: 'club-profile-switcher',
      label: switcherLabel,
      items: siblingClubProfiles.map(clubProfile => ({
        key: clubProfile.id,
        label: buildClubProfileLabel(clubProfile, getPeriodLabel),
        to: buildProfilePath(getCanonicalProfilePath, clubProfile),
      })),
    },
  };

  return (
    <SectionBreadcrumb
      items={[
        ...(ownerLink && ownerLabel ? [{ label: ownerLabel, to: ownerLink }] : []),
        currentItem,
      ]}
    />
  );
}
