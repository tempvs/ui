import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button, Form, Modal } from "react-bootstrap";
import { useIntl } from "react-intl";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { FaUnlink } from "react-icons/fa";

import ConfirmationModal from "../component/ConfirmationModal";
import DefaultHourglassImage from "../component/DefaultHourglassImage";
import EntityDetailPage from "../component/EntityDetailPage";
import EditableDescriptionField from "../component/EditableDescriptionField";
import { formatHistoricalRange } from "../component/HistoricalRangeFilter";
import ImmediateImageUploadModal from "../component/ImmediateImageUploadModal";
import InlineEditableText from "../component/InlineEditableText";
import PlacePickerField from "../component/PlacePickerField";
import SectionBreadcrumb from "../component/SectionBreadcrumb";
import PageLayout from "../component/PageLayout";
import GuideWorkspace from "../onboarding/GuideWorkspace";
import { isProfileSetupReturnPath, profileSetupPath } from "../onboarding/profileSetupPath";
import Spinner from "../component/Spinner";
import StackedImageGallery from "../component/StackedImageGallery";
import TextFilterInput from "../component/TextFilterInput";
import { SaveStatus } from "../component/EditableFieldRow";
import { getClassificationLabel, getTypeLabel } from "../library/libraryShared";
import type { MapPlace } from "../map/mapApi";
import { clearAllTimers, clearTimer } from "../util/timers";
import { getPeriodLabel as getSharedPeriodLabel } from "../util/periods";
import { prepareImageFile } from "../util/fileUtils";
import RefreshingImage from "../image/RefreshingImage";
import { buildClubProfileLabel, buildProfileLabel } from "./profileLabels";
import TemporalFitBadge from "./TemporalFitBadge";
import PostPanel from "../post/PostPanel";
import {
  fetchCurrentUserInfo,
  fetchOwnerUserProfile,
  fetchProfileById,
} from "./profileApi";
import {
  deleteStashItemImage,
  getLibrarySourcesByIds,
  getStashEntityImages,
  getStashItem,
  getProfileStash,
  linkStashItemSource,
  searchLibrarySources,
  unlinkStashItemSource,
  updateStashItemDescription,
  updateStashItemImageDescription,
  updateStashItemName,
  uploadStashItemImage,
  replaceStashItemImage,
} from "./stashApi";
import {
  EntityImage,
  Id,
  LibrarySourceSummary,
  Profile,
  SourceSearchState,
  StashItem,
  StashGroup,
} from "./profileTypes";

type IdRecord<T> = Record<string, T>;
type FieldName = "name" | "description";
type FieldStatusMap = Partial<Record<FieldName, SaveStatus>>;
type ItemNavigationState = { fromStash?: boolean; initialItemImages?: EntityImage[] };
const NO_INITIAL_ITEM_IMAGES: EntityImage[] = [];

const ALL_SOURCE_TYPES = ["WRITTEN", "GRAPHIC", "ARCHAEOLOGICAL", "OTHER"];
const UnlinkIcon = FaUnlink as React.ComponentType<{ className?: string }>;

function toRecordKey(value: Id) {
  return String(value);
}

function getImageSrc(image?: EntityImage | null) {
  if (!image) {
    return null;
  }

  return image.thumbnailUrl || image.url || null;
}

function buildFirstImageMap(images: EntityImage[]) {
  return images.reduce<IdRecord<EntityImage>>((accumulator, image) => {
    const entityId = image.entityId || "";
    if (!entityId || accumulator[entityId]) {
      return accumulator;
    }

    return {
      ...accumulator,
      [entityId]: image,
    };
  }, {});
}

function truncateLabel(value?: string | null, limit = 30) {
  if (!value) {
    return value || "";
  }

  return value.length > limit ? `${value.slice(0, limit - 3)}...` : value;
}

function describeSourceDateFit(source: LibrarySourceSummary, profile: Profile) {
  if (!source.from || !source.to) return "This source has no complete date range.";
  if (!profile.from || !profile.to) return "Set your reenactment profile’s years to compare the dates.";

  const ordinal = ({ year, era }: NonNullable<LibrarySourceSummary["from"]>) => era === "BC" ? 1 - year : year;
  const [start, end] = [ordinal(source.from), ordinal(source.to)];
  const [profileStart, profileEnd] = [ordinal(profile.from), ordinal(profile.to)];
  if (start >= profileStart && end <= profileEnd) return "Within your reenactment profile’s years.";
  if (end >= profileStart && start <= profileEnd) return "Partly overlaps your reenactment profile’s years.";
  return "Outside your reenactment profile’s years.";
}

function StashItemPage() {
  const intl = useIntl();
  const { id, itemId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const navigationState = location.state as ItemNavigationState | null;
  const itemSearch = new URLSearchParams(location.search);
  const guidedSourceSetup = itemSearch.get("setup") === "source";
  const startedSourceSetup = useRef<string | null>(null);
  const navigationImages = useMemo(
    () =>
      navigationState?.initialItemImages || NO_INITIAL_ITEM_IMAGES,
    [navigationState],
  );
  const [loaded, setLoaded] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ownerUserProfile, setOwnerUserProfile] = useState<Profile | null>(
    null,
  );
  const [item, setItem] = useState<StashItem | null>(null);
  const [collectionGroups, setCollectionGroups] = useState<StashGroup[]>([]);
  const [itemDrafts, setItemDrafts] = useState({ name: "", description: "" });
  const [itemStatuses, setItemStatuses] = useState<FieldStatusMap>({});
  const [itemImages, setItemImages] = useState<EntityImage[]>([]);
  const [initialItemImages, setInitialItemImages] =
    useState<EntityImage[]>(navigationImages);
  const [imageDrafts, setImageDrafts] = useState<IdRecord<string>>({});
  const [imageStatuses, setImageStatuses] = useState<IdRecord<SaveStatus>>({});
  const [sources, setSources] = useState<LibrarySourceSummary[]>([]);
  const [sourceImages, setSourceImages] = useState<IdRecord<EntityImage>>({});
  const [currentUserId, setCurrentUserId] = useState<Id | null>(null);
  const [sourceLinkModalVisible, setSourceLinkModalVisible] = useState(false);
  const [linkingSource, setLinkingSource] = useState(false);
  const [sourceLinkError, setSourceLinkError] = useState("");
  const [sourceSearch, setSourceSearch] = useState<SourceSearchState>({});
  const [sourceFilter, setSourceFilter] = useState("");
  const [sourceTypeFilter, setSourceTypeFilter] = useState("");
  const [sourceDiscoveryPlaceFilter, setSourceDiscoveryPlaceFilter] =
    useState<MapPlace | null>(null);
  const [sourcePendingUnlink, setSourcePendingUnlink] =
    useState<LibrarySourceSummary | null>(null);
  const [imageUploadVisible, setImageUploadVisible] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const itemSaveTimersRef = useRef<Record<string, number>>({});
  const imageSaveTimersRef = useRef<Record<string, number>>({});
  const replaceImageInputRef = useRef<HTMLInputElement>(null);
  const replacingImageRef = useRef<EntityImage | null>(null);

  const displayedItemImages = [
    ...itemImages,
    ...initialItemImages.filter(
      (initialImage) =>
        !itemImages.some(
          (persistedImage) => persistedImage.id === initialImage.id,
        ),
    ),
  ];

  const t = (
    messageId: string,
    defaultMessage: string,
    values?: Record<string, string | number | boolean | Date>,
  ) => intl.formatMessage({ id: messageId, defaultMessage }, values);

  const getPeriodLabel = (period?: string | null) =>
    getSharedPeriodLabel(intl, period);
  const isEditable =
    profile?.type === "CLUB" &&
    currentUserId != null &&
    currentUserId === profile?.userId;

  useEffect(() => {
    if (!guidedSourceSetup || !loaded || !isEditable || !itemId ||
        String(item?.id ?? "") !== itemId || startedSourceSetup.current === itemId) return;

    startedSourceSetup.current = itemId;
    setSourceLinkModalVisible(true);
  }, [guidedSourceSetup, isEditable, item?.id, itemId, loaded]);
  const availableSourceResults = (sourceSearch.results || []).filter(
    (sourceResult) => !(item?.sources || []).includes(sourceResult.id),
  );
  const filteredSources = sources.filter((source) => {
    const query = sourceFilter.trim().toLowerCase();
    if (!query) return true;
    return [source.name, source.description, source.type, source.classification]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(query));
  });
  const sourceFitsBySourceId = useMemo(
    () =>
      new Map(
        (item?.temporalFit?.sourceFits || []).map((fit) => [
          fit.sourceId,
          fit,
        ]),
      ),
    [item?.temporalFit?.sourceFits],
  );
  const sourceSearchFailedMessage = intl.formatMessage({
    id: "profile.stash.sourceSearchFailed",
    defaultMessage: "Unable to search library sources.",
  });

  useEffect(
    () => () => {
      clearAllTimers(itemSaveTimersRef.current);
      clearAllTimers(imageSaveTimersRef.current);
    },
    [],
  );

  useEffect(() => {
    fetchCurrentUserInfo((result) => {
      setCurrentUserId(result.currentUserId || null);
    });
  }, []);

  useEffect(() => {
    setInitialItemImages(navigationImages);
  }, [itemId, location.key, navigationImages]);

  useEffect(() => {
    if (
      initialItemImages.length > 0 &&
      initialItemImages.every((initialImage) =>
        itemImages.some(
          (persistedImage) => persistedImage.id === initialImage.id,
        ),
      )
    ) {
      setInitialItemImages([]);
    }
  }, [initialItemImages, itemImages]);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoaded(false);

      try {
        const nextItem = await getStashItem(itemId || "");
        const nextProfile = await new Promise<Profile | null>((resolve) => {
          fetchProfileById(id, {
            onSuccess: (value) => resolve(value || null),
            onMissing: () => resolve(null),
            onError: () => resolve(null),
          });
        });

        if (!active) {
          return;
        }

        setItem(nextItem || null);
        setItemDrafts({
          name: nextItem?.name || "",
          description: nextItem?.description || "",
        });
        setItemStatuses({});
        setProfile(nextProfile || null);

        if (nextProfile?.userId) {
          fetchOwnerUserProfile(nextProfile.userId, {
            onSuccess: (ownerProfile) => {
              if (active) {
                setOwnerUserProfile(ownerProfile || null);
              }
            },
            onError: () => {
              if (active) {
                setOwnerUserProfile(null);
              }
            },
          });
        } else {
          setOwnerUserProfile(null);
        }

        const [nextItemImages, nextSources, nextStash] = await Promise.all([
          getStashEntityImages("item", nextItem?.id ? [nextItem.id] : []),
          getLibrarySourcesByIds(nextItem?.sources || []),
          nextProfile ? getProfileStash(nextProfile.id) : Promise.resolve(null),
        ]);

        if (!active) {
          return;
        }

        const imageArray = Array.isArray(nextItemImages) ? nextItemImages : [];
        setItemImages(imageArray);
        setImageDrafts(
          Object.fromEntries(
            imageArray.map((image) => [
              toRecordKey(image.id),
              image.description || "",
            ]),
          ),
        );
        setImageStatuses({});
        setSources(Array.isArray(nextSources) ? nextSources : []);
        setCollectionGroups(nextStash?.groups || []);

        const nextSourceImages = await getStashEntityImages(
          "source",
          (nextSources || []).map((source) => source.id),
        );
        if (!active) {
          return;
        }

        setSourceImages(buildFirstImageMap(nextSourceImages));
      } catch (error) {
        if (!active) {
          return;
        }

        setItem(null);
        setProfile(null);
        setOwnerUserProfile(null);
        setItemImages([]);
        setSources([]);
        setSourceImages({});
        setCollectionGroups([]);
      } finally {
        if (active) {
          setLoaded(true);
        }
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [id, itemId]);

  async function refreshItemData() {
    if (!itemId) {
      return;
    }

    const nextItem = await getStashItem(itemId);
    setItem(nextItem || null);
    setItemDrafts({
      name: nextItem?.name || "",
      description: nextItem?.description || "",
    });

    const [nextItemImages, nextSources] = await Promise.all([
      getStashEntityImages("item", nextItem?.id ? [nextItem.id] : []),
      getLibrarySourcesByIds(nextItem?.sources || []),
    ]);

    const imageArray = Array.isArray(nextItemImages) ? nextItemImages : [];
    setItemImages(imageArray);
    setImageDrafts(
      Object.fromEntries(
        imageArray.map((image) => [
          toRecordKey(image.id),
          image.description || "",
        ]),
      ),
    );
    setSources(Array.isArray(nextSources) ? nextSources : []);
    const nextSourceImages = await getStashEntityImages(
      "source",
      (nextSources || []).map((source) => source.id),
    );
    setSourceImages(buildFirstImageMap(nextSourceImages));
  }

  function setItemField(field: FieldName, value: string) {
    setItemDrafts((previousState) => ({ ...previousState, [field]: value }));
    setItemStatuses((previousState) => ({
      ...previousState,
      [field]: value === (item?.[field] || "") ? null : "pending",
    }));
    clearTimer(itemSaveTimersRef.current, field);
    itemSaveTimersRef.current[field] = window.setTimeout(() => {
      void handleSaveItemField(field);
    }, 1800);
  }

  async function handleSaveItemField(field: FieldName) {
    if (!item) {
      return;
    }

    const draft = itemDrafts[field] || "";
    const persisted = item?.[field] || "";
    clearTimer(itemSaveTimersRef.current, field);

    if (draft === persisted) {
      setItemStatuses((previousState) => ({ ...previousState, [field]: null }));
      return;
    }

    try {
      setItemStatuses((previousState) => ({
        ...previousState,
        [field]: "saving",
      }));
      if (field === "name") {
        await updateStashItemName(item.id, draft);
      } else {
        await updateStashItemDescription(item.id, draft);
      }
      setItem((previousState) =>
        previousState ? { ...previousState, [field]: draft } : previousState,
      );
      setItemStatuses((previousState) => ({
        ...previousState,
        [field]: "saved",
      }));
      window.setTimeout(() => {
        setItemStatuses((previousState) => ({
          ...previousState,
          [field]: null,
        }));
      }, 1000);
    } catch (error) {
      setItemDrafts((previousState) => ({
        ...previousState,
        [field]: persisted,
      }));
      setItemStatuses((previousState) => ({
        ...previousState,
        [field]: "error",
      }));
    }
  }

  async function handleUploadImage(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length || !item) {
      return;
    }

    setImageUploading(true);
    try {
      const uploadedImages = await Promise.all(
        files.map(async (file) => {
          const preparedFile = await prepareImageFile(file);
          const uploadedImage = await uploadStashItemImage(item.id, preparedFile);
          return {
            ...uploadedImage,
            entityId: item.id,
            belongsTo: "item",
            resourceId: item.id,
            resourceType: "item",
          } as EntityImage;
        }),
      );
      setItemImages((current) => [
        ...uploadedImages,
        ...current.filter(
          (image) => !uploadedImages.some((uploaded) => uploaded.id === image.id),
        ),
      ]);
      setImageDrafts((current) => ({
        ...current,
        ...Object.fromEntries(
          uploadedImages.map((image) => [
            toRecordKey(image.id),
            image.description || "",
          ]),
        ),
      }));
      setImageUploadVisible(false);
    } finally {
      setImageUploading(false);
    }
  }

  async function handleDeleteItemImage(imageId: Id) {
    if (!item) {
      return;
    }
    const deletedImage = itemImages.find((image) => image.id === imageId);
    setItemImages((current) => current.filter((image) => image.id !== imageId));
    setInitialItemImages((current) =>
      current.filter((image) => image.id !== imageId),
    );
    setImageDrafts((current) => {
      const next = { ...current };
      delete next[toRecordKey(imageId)];
      return next;
    });
    try {
      await deleteStashItemImage(item.id, imageId);
    } catch (error) {
      if (deletedImage) {
        setItemImages((current) => [deletedImage, ...current]);
      }
      throw error;
    }
  }

  function handleOpenReplaceImagePicker(image: EntityImage) {
    replacingImageRef.current = image;
    if (replaceImageInputRef.current) {
      replaceImageInputRef.current.value = "";
      replaceImageInputRef.current.click();
    }
  }

  async function handleReplaceImage(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    const target = replacingImageRef.current;

    if (!file || !target || !item) {
      return;
    }

    setImageUploading(true);
    try {
      const preparedFile = await prepareImageFile(file);
      await replaceStashItemImage(
        item.id,
        target.id,
        preparedFile,
        imageDrafts[toRecordKey(target.id)] ?? target.description ?? null,
      );
      await refreshItemData();
    } finally {
      setImageUploading(false);
      replacingImageRef.current = null;
      event.target.value = "";
    }
  }

  function handleImageDescriptionChange(imageId: Id, value: string) {
    const key = toRecordKey(imageId);
    setImageDrafts((previousState) => ({ ...previousState, [key]: value }));
    setImageStatuses((previousState) => ({
      ...previousState,
      [key]: "pending",
    }));
    clearTimer(imageSaveTimersRef.current, key);
    imageSaveTimersRef.current[key] = window.setTimeout(() => {
      void handleImageDescriptionBlur(imageId);
    }, 1800);
  }

  async function handleImageDescriptionBlur(imageId: Id) {
    if (!item) {
      return;
    }

    const key = toRecordKey(imageId);
    clearTimer(imageSaveTimersRef.current, key);
    try {
      setImageStatuses((previousState) => ({
        ...previousState,
        [key]: "saving",
      }));
      await updateStashItemImageDescription(
        item.id,
        imageId,
        imageDrafts[key] || "",
      );
      setImageStatuses((previousState) => ({
        ...previousState,
        [key]: "saved",
      }));
      window.setTimeout(() => {
        setImageStatuses((previousState) => ({
          ...previousState,
          [key]: null,
        }));
      }, 1000);
    } catch (error) {
      setImageStatuses((previousState) => ({
        ...previousState,
        [key]: "error",
      }));
    }
  }

  async function handleUnlinkSource(sourceId: string) {
    if (!item) {
      return;
    }
    await unlinkStashItemSource(item.id, sourceId);
    await refreshItemData();
  }

  async function handleLinkSource(sourceId: string) {
    if (!item || linkingSource) return;
    setLinkingSource(true);
    setSourceLinkError("");
    let linkedItem: StashItem;
    try {
      linkedItem = await linkStashItemSource(item.id, sourceId);
    } catch {
      setSourceLinkError(t("profile.stash.linkFailed", "We couldn’t link this source. Try again."));
      return;
    } finally {
      setLinkingSource(false);
    }
    const linkedSource = (sourceSearch.results || []).find(
      (source) => source.id === sourceId,
    );
    setItem((previousState) =>
      previousState
        ? {
            ...previousState,
            sources: linkedItem.sources || previousState.sources,
          }
        : linkedItem,
    );
    const returnTo = new URLSearchParams(location.search).get("returnTo");
    if (isProfileSetupReturnPath(returnTo)) {
      navigate(returnTo);
      return;
    }
    if (linkedSource) {
      setSources((previousState) =>
        previousState.some((source) => source.id === sourceId)
          ? previousState
          : [...previousState, linkedSource],
      );
    }
    closeSourceLinkModal();
    await refreshItemData().catch(() => undefined);
  }

  function closeSourceLinkModal() {
    setSourceLinkModalVisible(false);
    setSourceLinkError("");
    setSourceSearch({});
    setSourceTypeFilter("");
    setSourceDiscoveryPlaceFilter(null);
  }

  function resetSourceSearchResults() {
    setSourceSearch((previousState) => ({
      ...previousState,
      results: [],
      nextToken: null,
      error: null,
    }));
  }

  const handleSearchSources = useCallback(
    async (nextToken?: string) => {
      if (!item) {
        return;
      }
      setSourceSearch((previousState) => ({
        ...previousState,
        loading: true,
        error: null,
      }));
      try {
        const page = await searchLibrarySources({
          query: sourceSearch.query || "",
          period: item.period,
          classifications: item.classification ? [item.classification] : [],
          types: sourceTypeFilter ? [sourceTypeFilter] : ALL_SOURCE_TYPES,
          discoveredAtPlaceId: sourceDiscoveryPlaceFilter?.id,
          nextToken,
        });
        setSourceSearch((previousState) => ({
          ...previousState,
          loading: false,
          results: nextToken
            ? [...(previousState.results || []), ...page.content]
            : page.content,
          nextToken: page.nextToken,
          error: null,
        }));
      } catch (error) {
        setSourceSearch((previousState) => ({
          ...previousState,
          loading: false,
          results: nextToken ? previousState.results || [] : [],
          nextToken: nextToken || null,
          error: sourceSearchFailedMessage,
        }));
      }
    },
    [
      item,
      sourceDiscoveryPlaceFilter?.id,
      sourceSearch.query,
      sourceSearchFailedMessage,
      sourceTypeFilter,
    ],
  );

  useEffect(() => {
    if (!sourceLinkModalVisible || !item) {
      return;
    }

    const timerId = window.setTimeout(() => {
      void handleSearchSources();
    }, 250);

    return () => window.clearTimeout(timerId);
  }, [handleSearchSources, item, sourceSearch.query, sourceLinkModalVisible]);

  if (!loaded) {
    return (
      <PageLayout header={{ title: "ITEM" }}>
        <Spinner />
      </PageLayout>
    );
  }

  if (!profile || !item) {
    return (
      <PageLayout header={{ title: "ITEM" }}>
        {t("profile.stash.notFound", "Club stash not found.")}
      </PageLayout>
    );
  }

  const clubLabel = buildClubProfileLabel(profile, getPeriodLabel);
  const ownerLabel = buildProfileLabel(ownerUserProfile);

  const sourcePickerFilters = (
      <>
      <div className="input-group input-group-sm mb-2">
        <Form.Control
          aria-label="Find matching library sources"
          value={sourceSearch.query || ""}
          onChange={(event) =>
            setSourceSearch((previousState) => ({
              ...previousState,
              query: event.target.value,
            }))
          }
          placeholder={t(
            "profile.stash.sourceSearchPlaceholder",
            "Find matching library sources",
          )}
        />
      </div>
      <div className="d-flex flex-column gap-2">
        <Form.Select
          size="sm"
          aria-label={t(
            "profile.stash.sourceTypeFilter",
            "Filter by source type",
          )}
          value={sourceTypeFilter}
          onChange={(event) => {
            setSourceTypeFilter(event.target.value);
            resetSourceSearchResults();
          }}
        >
          <option value="">
            {t("profile.stash.sourceTypeAll", "All source types")}
          </option>
          {ALL_SOURCE_TYPES.map((type) => (
            <option key={type} value={type}>
              {getTypeLabel(intl, type)}
            </option>
          ))}
        </Form.Select>
        <PlacePickerField
          label={t("profile.stash.sourceDiscoveredAt", "Discovered at")}
          value={sourceDiscoveryPlaceFilter}
          editable
          placeholder={t(
            "profile.stash.sourceDiscoveryPlaceAll",
            "Any discovery place",
          )}
          labelWidth="auto"
          fieldMaxWidth="100%"
          className="mb-0"
          onChange={(place) => {
            setSourceDiscoveryPlaceFilter(place);
            resetSourceSearchResults();
          }}
        />
      </div>
    </>
  );

  const collectionSearch = new URLSearchParams();
  if (item.itemGroup?.id) collectionSearch.set("group", item.itemGroup.id);
  const browseFilter = itemSearch.get("filter");
  if (browseFilter) collectionSearch.set("filter", browseFilter);
  const collectionPath = `/stash/${profile.alias || profile.id}?${collectionSearch}`;

  return (
    <PageLayout
      header={{
        title: (
          <SectionBreadcrumb
            items={[
              ownerUserProfile
                ? {
                    label: ownerLabel,
                    to: `/profile/${ownerUserProfile.alias || ownerUserProfile.id}`,
                  }
                : null,
              {
                label: clubLabel,
                to: `/profile/${profile.alias || profile.id}`,
              },
              {
                label: "Stash",
                to: `/stash/${profile.alias || profile.id}`,
              },
              item.itemGroup?.name
                ? {
                    label: item.itemGroup.name,
                    to: collectionPath,
                    switcher: {
                      id: "item-collection-switcher",
                      emptyLabel: t(
                        "profile.stash.collectionsEmpty",
                        "No collections",
                      ),
                      items: collectionGroups.map((group) => ({
                        key: group.id,
                        label:
                          group.name ||
                          t("profile.stash.groupName", "Collection"),
                        to: `/stash/${profile.alias || profile.id}?group=${group.id}`,
                        active: String(group.id) === String(item.itemGroup?.id),
                      })),
                    },
                  }
                : null,
              {
                label: truncateLabel(
                  item.name || t("profile.stash.itemName", "Item"),
                ),
                to: `/stash/${profile.alias || profile.id}/items/${item.id}`,
              },
            ]}
          />
        ),
        backgroundColor: "#f8f4ea",
        borderColor: "#d8c7a1",
        rightContent: isEditable && guidedSourceSetup ? (
          <Link className="btn btn-outline-dark" to={profileSetupPath}>Back to setup</Link>
        ) : isEditable ? (
          <Link
            className="btn btn-outline-dark"
            to={`/stash/${profile.alias || profile.id}/items/${item.id}/admin`}
          >
            {t("profile.stash.itemManage", "Manage item")}
          </Link>
        ) : undefined,
      }}
    >
      <EntityDetailPage className="stash-item-page-shell">
        {navigationState?.fromStash && (
          <Button variant="outline-dark" size="sm" className="mb-3 align-self-start" onClick={() => navigate(-1)}>
            Back to items
          </Button>
        )}
        <div className="stash-item-page-hero">
          <div className="stash-item-page-main-image-shell">
            <StackedImageGallery
              images={displayedItemImages}
              title={item.name || t("profile.stash.itemName", "Item")}
              previewSize="default"
              mode="multiple"
              editable={isEditable}
              disabled={imageUploading}
              onAddImage={
                isEditable ? () => setImageUploadVisible(true) : undefined
              }
              canAddImage={isEditable}
              onReplaceImage={
                isEditable ? handleOpenReplaceImagePicker : undefined
              }
              onDeleteImage={isEditable ? handleDeleteItemImage : undefined}
              imageDrafts={imageDrafts}
              imageStatuses={imageStatuses}
              onDescriptionChange={handleImageDescriptionChange}
              onDescriptionBlur={handleImageDescriptionBlur}
              showInlineDescription
              emptyContent={
                <div className="stash-empty-state stash-empty-state--compact">
                  <DefaultHourglassImage
                    alt={t(
                      "profile.stash.imagesEmpty",
                      "No images uploaded for this item yet.",
                    )}
                    className="stash-empty-image-art"
                  />
                </div>
              }
            />
          </div>
          <div className="stash-item-page-copy">
            <div className="stash-item-page-title-row">
              <InlineEditableText
                editable={isEditable}
                value={itemDrafts.name}
                readOnlyValue={item.name}
                onChange={(event) => setItemField("name", event.target.value)}
                onBlur={() => {
                  void handleSaveItemField("name");
                }}
                status={itemStatuses.name}
                textClassName="stash-item-page-title stash-item-page-title-text"
              />
            </div>
            <Link
              className="stash-inline-link stash-item-page-collection-link"
              to={`/stash/${profile.alias || profile.id}?group=${item.itemGroup?.id}`}
            >
              {item.itemGroup?.name ||
                t("profile.stash.groupName", "Collection")}
            </Link>
            <EditableDescriptionField
              editable={isEditable}
              value={itemDrafts.description}
              readOnlyValue={
                item.description ||
                t("profile.stash.noDescription", "No description")
              }
              onValueChange={(value) => setItemField("description", value)}
              onBlur={() => {
                void handleSaveItemField("description");
              }}
              status={itemStatuses.description}
              textClassName="stash-item-page-description"
              placeholderDisplay={!item.description}
              placeholder={t("profile.stash.noDescription", "No description")}
              rows={4}
              multilineUseContentEditable
              className="mt-2"
            />
            <div className="stash-meta-row mt-2">
              <TemporalFitBadge fit={item.temporalFit} t={t} showScore />
              <span className="stash-meta-chip stash-meta-chip-soft">
                {getClassificationLabel(intl, item.classification)}
              </span>
              <span className="stash-meta-chip stash-meta-chip-soft">
                {getPeriodLabel(item.period)}
              </span>
              <span className="stash-meta-chip stash-meta-chip-soft">
                {sources.length} {t("profile.stash.sourcesCount", "source(s)")}
              </span>
              <span className="stash-meta-chip stash-meta-chip-soft">
                {itemImages.length} {t("profile.stash.imagesCount", "image(s)")}
              </span>
            </div>
          </div>
        </div>

        <section className="stash-source-list-shell workspace-surface p-3 p-lg-4" aria-labelledby="item-evidence-heading">
          <div className="stash-source-list-header">
            <div className="stash-source-list-heading">
              <h2 id="item-evidence-heading" className="stash-source-list-title">
                {t("profile.stash.evidenceTitle", "Evidence")}
              </h2>
              {sources.length > 0 && <TextFilterInput
                value={sourceFilter}
                onChange={setSourceFilter}
                placeholder={t(
                  "profile.stash.sourceFilterPlaceholder",
                  "Filter sources",
                )}
                className="stash-source-filter"
              />}
            </div>
            {isEditable && (
              <Button variant="dark" className="workspace-primary text-nowrap" onClick={() => setSourceLinkModalVisible(true)}>
                {t("profile.stash.sourceAdd", "Add source")}
              </Button>
            )}
          </div>

          {sources.length === 0 && (
            <div className="stash-empty-state stash-empty-state--compact">
              <div className="small text-muted">
                {t(
                  "profile.stash.sourcesEmpty",
                  "No supporting sources linked yet.",
                )}
              </div>
            </div>
          )}

          {sources.length > 0 && filteredSources.length === 0 && (
            <div className="stash-empty-state stash-empty-state--compact">
              <div className="small text-muted">
                {t(
                  "profile.stash.sourceFilterEmpty",
                  "No linked sources match this filter.",
                )}
              </div>
            </div>
          )}

          {filteredSources.map((source) => {
            const sourceImage = sourceImages[toRecordKey(source.id)];
            const sourceImageSrc = getImageSrc(sourceImage);
            const sourceFit = sourceFitsBySourceId.get(source.id);

            return (
              <div key={source.id} className="stash-source-card">
                <Link
                  to={`/library/source/${source.id}`}
                  className="stash-source-thumb-shell"
                >
                  {sourceImageSrc ? (
                    <RefreshingImage
                      image={
                        sourceImage || {
                          url: sourceImageSrc,
                          resourceType: "source",
                          resourceId: source.id,
                        }
                      }
                      variant="thumbnail"
                      alt={source.name || "Source"}
                      className="stash-source-thumb"
                    />
                  ) : (
                    <DefaultHourglassImage
                      alt={t("profile.stash.imagesEmptyShort", "No images")}
                      className="stash-source-thumb"
                    />
                  )}
                </Link>
                <Link
                  to={`/library/source/${source.id}`}
                  className="stash-source-copy text-decoration-none text-reset"
                >
                  <div className="stash-source-title">{source.name}</div>
                  <div className="stash-source-description">
                    {source.description ||
                      t("profile.stash.noDescription", "No description")}
                  </div>
                  <div className="stash-meta-row">
                    <span className="stash-meta-chip stash-meta-chip-soft">
                      {formatHistoricalRange(source.from, source.to)}
                    </span>
                    <TemporalFitBadge fit={sourceFit} t={t} showScore />
                    <span className="stash-meta-chip stash-meta-chip-soft">
                      {getTypeLabel(intl, source.type)}
                    </span>
                    {source.classification && (
                      <span className="stash-meta-chip stash-meta-chip-soft">
                        {getClassificationLabel(intl, source.classification)}
                      </span>
                    )}
                  </div>
                </Link>
                {isEditable && (
                  <button
                    type="button"
                    className="stash-source-unlink-button"
                    title={t("profile.stash.sourceUnlink", "Unlink source")}
                    onClick={() => setSourcePendingUnlink(source)}
                  >
                    <UnlinkIcon />
                  </button>
                )}
              </div>
            );
          })}
        </section>
      </EntityDetailPage>

      <PostPanel targetType="ITEM" targetId={item.id} canCreate={isEditable} />

      <Modal
        show={sourceLinkModalVisible}
        onHide={linkingSource ? undefined : closeSourceLinkModal}
        aria-labelledby="stash-link-sources-title"
        size="xl"
        scrollable
        centered
      >
        <Modal.Header closeButton={!linkingSource}>
          <Modal.Title id="stash-link-sources-title">
            {t(
              "profile.stash.sourceLinkModalTitle",
              "Link existing sources from the library",
            )}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {sourceSearch.error && (
            <div className="small text-danger mb-2">{sourceSearch.error}</div>
          )}
          {sourceLinkError && <p className="small text-danger mb-2" role="alert">{sourceLinkError}</p>}
          <GuideWorkspace
            entries={availableSourceResults.map((source) => ({
              id: source.id,
              title: source.name || "Unnamed source",
              summary: getTypeLabel(intl, source.type),
              source,
            }))}
            listLabel="Library source results"
            detailLabel="Source preview"
            backLabel="Back to source results"
            toolbar={sourcePickerFilters}
            listEmpty={sourceSearch.loading ? <Spinner size="sm" /> : !sourceSearch.error && (
              <p className="small text-muted mb-0">No matching sources available to link.</p>
            )}
            listFooter={sourceSearch.nextToken && (
              <Button variant="outline-dark" size="sm" disabled={sourceSearch.loading}
                onClick={() => void handleSearchSources(sourceSearch.nextToken || undefined)}>
                {t("profile.action.loadMore", "Load more")}
              </Button>
            )}
            renderDetail={({ title, source }) => (
              <>
                <header className="workspace-heading"><h2>{title}</h2></header>
                {source.coverImageId && <RefreshingImage image={{ id: source.coverImageId, resourceType: "source", resourceId: source.id }}
                  variant="thumbnail" alt="Source cover" className="img-fluid mt-3" style={{ maxHeight: "10rem" }} />}
                <dl className="workspace-facts mt-3 mb-2">
                  <dt>Type</dt><dd>{getTypeLabel(intl, source.type)}</dd>
                  <dt>Source years</dt><dd>{formatHistoricalRange(source.from, source.to)}</dd>
                  <dt>Profile years</dt><dd>{formatHistoricalRange(profile.from, profile.to)}</dd>
                  <dt>Date fit</dt><dd>{describeSourceDateFit(source, profile)}</dd>
                  {source.discoveredAtPlaceName && <><dt>Discovered at</dt><dd>{source.discoveredAtPlaceName}</dd></>}
                  {source.heldAtPlaceName && <><dt>Held at</dt><dd>{source.heldAtPlaceName}</dd></>}
                </dl>
                {source.description && <EditableDescriptionField editable={false} value={source.description} readOnlyValue={source.description} />}
                <footer className="workspace-actions">
                  <Link className="btn btn-outline-dark" to={`/library/source/${source.id}`} target="_blank" rel="noreferrer">Open source</Link>
                  <Button variant="dark" aria-label={`Link ${title}`} disabled={linkingSource} onClick={() => void handleLinkSource(source.id)}>
                    {linkingSource ? "Linking…" : "Link source"}
                  </Button>
                </footer>
              </>
            )}
          />
        </Modal.Body>
      </Modal>

      <ConfirmationModal
        show={sourcePendingUnlink !== null}
        title={t("profile.stash.sourceUnlink", "Unlink source")}
        message={t(
          "profile.stash.sourceUnlinkConfirm",
          "Are you sure you want to unlink this source?",
        )}
        confirmLabel={t("profile.stash.sourceUnlink", "Unlink source")}
        onHide={() => setSourcePendingUnlink(null)}
        onConfirm={() => {
          const source = sourcePendingUnlink;
          setSourcePendingUnlink(null);
          if (source) void handleUnlinkSource(source.id);
        }}
      />

      <Form.Control
        ref={replaceImageInputRef}
        type="file"
        accept="image/jpeg,image/png,image/gif"
        onChange={handleReplaceImage}
        className="d-none"
      />

      <ImmediateImageUploadModal
        show={imageUploadVisible}
        title={t("profile.stash.itemImageUpload", "Upload image")}
        fileLabel={t("profile.stash.itemImageFile", "Image file")}
        onHide={() => setImageUploadVisible(false)}
        onFileChange={handleUploadImage}
        multiple
        uploading={imageUploading}
        uploadingText={t("profile.stash.itemImageUploading", "Uploading...")}
      />
    </PageLayout>
  );
}

export default StashItemPage;
