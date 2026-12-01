import { IntlShape } from "react-intl";

import { SaveStatus } from "../component/EditableFieldRow";
import { GalleryImage } from "../component/StackedImageGallery";
import type { ImageReference } from "../image/RefreshingImage";

export type Id = string | number;

export type MessageFormatter = (
  messageId: string,
  defaultMessage: string,
  values?: Record<string, string | number | boolean | Date>,
) => string;

export type ProfileType = "USER" | "CLUB" | string;

export type Profile = {
  id: string;
  userId?: string | null;
  type?: ProfileType | null;
  firstName?: string | null;
  lastName?: string | null;
  nickName?: string | null;
  profileEmail?: string | null;
  locationPlaceId?: string | null;
  location?: string | null;
  alias?: string | null;
  period?: string | null;
  from?: { year: number; era: "BC" | "AD" } | null;
  to?: { year: number; era: "BC" | "AD" } | null;
  avatarUrl?: string | null;
};

export type PersistedProfile = {
  profileId: string | null;
  userId: string | null;
  type: ProfileType | null;
  firstName: string;
  lastName: string;
  nickName: string;
  profileEmail: string;
  locationPlaceId: string | null;
  location: string;
  alias: string;
  period: string;
  fromYear: string;
  fromEra: "BC" | "AD";
  toYear: string;
  toEra: "BC" | "AD";
};

export type OauthProfile = {
  picture?: string | null;
  name?: string | null;
  email?: string | null;
  userId?: string | null;
};

export type CurrentUserInfo = {
  currentUserId: string | null;
  oauthProfile: OauthProfile | null;
};

export type Avatar = ImageReference & {
  id?: string | null;
  resourceType?: string | null;
  resourceId?: string | null;
  status?: "PENDING" | "READY" | "REJECTED" | null;
  url?: string | null;
  thumbnailUrl?: string | null;
  description?: string | null;
};

export type ProfileField =
  | "firstName"
  | "lastName"
  | "nickName"
  | "profileEmail"
  | "location"
  | "alias"
  | "period"
  | "fromYear"
  | "fromEra"
  | "toYear"
  | "toEra";

export type ProfilePageProps = {
  id?: string | null;
  userId?: string | null;
  /** Changes action controls without changing the viewed profile route. */
  currentProfileValue?: string;
  intl: IntlShape;
};

export type ProfilePageState = PersistedProfile & {
  privatePin: {
    latitude: number;
    longitude: number;
    label?: string | null;
  } | null;
  avatarVisible: boolean;
  avatarLoaded: boolean;
  avatarImage?: string | null;
  avatarId?: string | null;
  avatarUrl?: string | null;
  avatarInfo?: string | null;
  avatarImages: Avatar[];
  avatarImageDrafts: Record<string, string>;
  avatarImageStatuses: Record<string, SaveStatus>;
  loaded: boolean;
  notFound: boolean;
  loadError: boolean;
  createMode: boolean;
  currentUserId: string | null;
  oauthProfile: OauthProfile | null;
  message: string | null;
  messageVariant: string | null;
  clubProfiles: Profile[];
  clubProfilesLoaded: boolean;
  clubProfilesMessage: string | null;
  ownerUserProfile: Profile | null;
  ownerUserProfileLoaded: boolean;
  currentOwnedProfiles: Profile[];
  currentProfileId: Id | null;
  followingProfiles: Profile[];
  followingProfilesLoaded: boolean;
  followStateLoaded: boolean;
  isFollowingCurrentProfile: boolean;
  clubProfileCreateVisible: boolean;
  clubProfileCreateError: boolean;
  clubProfileDeleteTarget: Profile | null;
  clubProfileDeleteError: boolean;
  avatarUploadStatus: SaveStatus | "uploading" | "success";
  avatarUploadMessage: string | null;
  avatarDescriptionDraft: string;
  avatarDescriptionStatus: SaveStatus;
  avatarDescriptionPersisted: string;
  persistedProfile: PersistedProfile | null;
  fieldStatuses: Partial<Record<ProfileField, SaveStatus>>;
};

export type Feedback = {
  variant: string;
  text: string;
};

export type DraftFields = {
  name: string;
  description: string;
};

export type FieldName = keyof DraftFields;

export type StashGroup = {
  id: string;
  name?: string | null;
  description?: string | null;
  items?: StashItem[];
};

export type StashItem = {
  id: string;
  name?: string | null;
  description?: string | null;
  classification?: string | null;
  period?: string | null;
  sources?: string[] | null;
  temporalFit?: TemporalFit | null;
  itemGroup: {
    id: string;
    name?: string | null;
    description?: string | null;
    profile?: {
      id: Id;
      userId?: Id | null;
      name?: string | null;
      alias?: string | null;
      period?: string | null;
    } | null;
  };
};

export type TemporalFitStatus =
  | "STRONG"
  | "GOOD"
  | "PARTIAL"
  | "DISTANT"
  | "NO_SOURCES"
  | "SOURCES_UNDATED"
  | "PROFILE_RANGE_UNSET";

export type TemporalFit = {
  algorithmVersion: 2;
  status: TemporalFitStatus;
  score?: number | null;
  sourceCount: number;
  datedSourceCount: number;
  matchedSourceId?: string | null;
  sourceFits?: TemporalSourceFit[] | null;
};

export type TemporalSourceFit = {
  sourceId: string;
  status: Exclude<TemporalFitStatus, "NO_SOURCES">;
  score?: number | null;
};

export type Stash = {
  groups?: StashGroup[] | null;
};

export type LibrarySourceSummary = {
  id: string;
  name?: string | null;
  description?: string | null;
  type?: string | null;
  classification?: string | null;
  period?: string | null;
  from?: { year: number; era: "BC" | "AD" } | null;
  to?: { year: number; era: "BC" | "AD" } | null;
  discoveredAtPlaceName?: string | null;
  heldAtPlaceName?: string | null;
  coverImageId?: string | null;
};

export type EntityImage = GalleryImage & {
  entityId?: string | number | null;
  belongsTo?: string | null;
  resourceId?: string | number | null;
  resourceType?: string | null;
};

export type StashItemMarker = {
  id?: string | null;
  itemId: string;
  x: number;
  y: number;
};

export type SourceSearchState = {
  query?: string;
  loading?: boolean;
  error?: string | null;
  results?: LibrarySourceSummary[];
  nextToken?: string | null;
};

export type StashItemImage = GalleryImage;

export type ReplacingItemImage = {
  itemId: Id;
  image: StashItemImage;
};

export type StashPanelProps = {
  profile: Profile | null;
  isEditable: boolean;
  t: MessageFormatter;
  getPeriodLabel: (period?: string | null) => string;
  embedded?: boolean;
  initialGroupId?: Id | null;
  onActiveGroupChange?: (group: StashGroup | null) => void;
  onGroupsChange?: (groups: StashGroup[]) => void;
};
