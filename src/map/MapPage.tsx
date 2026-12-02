import usePagedList from "../util/usePagedList";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Alert, Button, Form, Modal } from "react-bootstrap";
import {
  FaFloppyDisk as FloppyDiskIcon,
  FaLink as LinkIcon,
  FaPaperPlane as PaperPlaneIcon,
} from "react-icons/fa6";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { getViewer, type Viewer } from "../auth/viewerApi";
import PageLayout from "../component/PageLayout";
import SectionBreadcrumb from "../component/SectionBreadcrumb";
import PlaceSearchAutocomplete from "../component/PlaceSearchAutocomplete";
import {
  isValidHistoricalRange,
  type HistoricalYearInput,
} from "../component/HistoricalRangeFilter";
import {
  getMapPlace,
  listMyMapPlaceProposals,
  nearbyMapEntitiesPage,
  searchMapPlaces,
  type MapEntityLocation,
  type MapEntityLocationPage,
  mapPlaceReference,
  mapPlacePath,
  type MapClubFilters,
  type MapEventFilters,
  type MapProfileFilters,
  type MapPlace,
  type MapPlaceProposalRecord,
  type MapSourceFilters,
  type SourceLocationRole,
  saveMapSnapshot,
} from "./mapApi";
import MapCanvas, { entityKey } from "./MapCanvas";
import MapEntityFilterControls from "./MapEntityFilterControls";
import {
  loadSharedMapScope,
  filterOwnedMapContentByProfiles,
  type OwnedMapConnection,
  type OwnedMapMarker,
  type OwnedMapProfile,
} from "./ownedMapContent";
import { appendSharedMapScope, parseSharedMapScope } from "./sharedMapScope";
import PlaceProposalModal from "./PlaceProposalModal";
import { matchingPlaceName } from "./placeNames";
import { preferSourceDiscoveryLocations } from "./sourceLocationPreference";
import { stageMapAttachment } from "./pendingMapAttachment";
import type { PublicMapReference } from "./MapReferenceAttachment";
import {
  fetchClubProfiles,
  getUserProfileByUserId,
} from "../profile/profileApi";
import ProfileSearchPicker from "../profile/components/ProfileSearchPicker";
import type { Profile } from "../profile/profileTypes";
import { listEvents, type TempvsEvent } from "../event/eventApi";
import { getProfileClubs, type Club } from "../club/clubApi";

const entityTypes: MapEntityLocation["entityType"][] = [
  "PROFILE",
  "CLUB",
  "EVENT",
  "SOURCE",
];
const FaLink = LinkIcon as React.ComponentType<{ "aria-hidden"?: boolean }>;
const FaFloppyDisk = FloppyDiskIcon as React.ComponentType<{
  "aria-hidden"?: boolean;
}>;
const FaPaperPlane = PaperPlaneIcon as React.ComponentType<{
  "aria-hidden"?: boolean;
}>;

function canProposePlace(viewer: Viewer | null): boolean {
  return Boolean(
    viewer?.roles.some((role) =>
      ["TEMPVS_ADMIN", "MAP_ADMIN", "MAP_EDITOR", "MAP_REVIEWER"].includes(
        role,
      ),
    ),
  );
}

/**
 * Public, keyboard-accessible discovery fallback. It persists its query in
 * the URL so a searched place can be shared before the tile-backed map lands.
 */
export default function MapPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [query, setQuery] = useState(params.get("q") || "");
  const [latitude, setLatitude] = useState(params.get("lat") || "");
  const [longitude, setLongitude] = useState(params.get("lng") || "");
  const [radius, setRadius] = useState(params.get("radiusKm") || "25");
  const [showModernBorders, setShowModernBorders] = useState(
    params.get("borders") === "modern",
  );
  const [items, setItems] = useState<MapPlace[]>([]);
  const [suggestions, setSuggestions] = useState<MapPlace[] | null>(null);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsFailed, setSuggestionsFailed] = useState(false);
  const [entities, setEntities] = useState<MapEntityLocation[]>([]);
  const [entityNextCursor, setEntityNextCursor] = useState<string | null>(null);
  const [loadingMoreEntities, setLoadingMoreEntities] = useState(false);
  const [entitiesTruncated, setEntitiesTruncated] = useState(false);
  const [types, setTypes] = useState<MapEntityLocation["entityType"][]>(() =>
    parseEntityTypes(params.get("types")),
  );
  const [sourceRoles, setSourceRoles] = useState<SourceLocationRole[]>(() =>
    parseSourceRoles(params.get("sourceRoles")),
  );
  const [periods, setPeriods] = useState(() => parseMapPeriods(params));
  const [periodsEnabled, setPeriodsEnabled] = useState(
    () => parseMapPeriods(params).length > 0,
  );
  const [sourceType, setSourceType] = useState(params.get("sourceType") || "");
  const [from, setFrom] = useState<HistoricalYearInput>(() =>
    parseHistoricalYear(
      params.get("from") ||
        params.get("sourceFrom") ||
        params.get("eventFrom") ||
        params.get("profileFrom"),
    ),
  );
  const [to, setTo] = useState<HistoricalYearInput>(() =>
    parseHistoricalYear(
      params.get("to") ||
        params.get("sourceTo") ||
        params.get("eventTo") ||
        params.get("profileTo"),
    ),
  );
  const [eventRoles, setEventRoles] = useState<
    Array<"VENUE" | "HISTORICAL_SITE">
  >(() => parseEventRoles(params.get("eventRoles")));
  const [includePastEvents, setIncludePastEvents] = useState(
    () => params.get("includePastEvents") === "true",
  );
  const [profileTypes, setProfileTypes] = useState<Array<"USER" | "CLUB">>(() =>
    parseProfileTypes(params),
  );
  const [error, setError] = useState("");
  const [mapError, setMapError] = useState("");
  const [selectedEntityKey, setSelectedEntityKey] = useState<string | null>(
    null,
  );
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [ownedTruncated, setOwnedTruncated] = useState(false);
  const [ownedMapLoading, setOwnedMapLoading] = useState(false);
  const [ownedMapError, setOwnedMapError] = useState("");
  const [ownedMapAttempt, setOwnedMapAttempt] = useState(0);
  const [ownedMarkers, setOwnedMarkers] = useState<OwnedMapMarker[]>([]);
  const [ownedConnections, setOwnedConnections] = useState<
    OwnedMapConnection[]
  >([]);
  const [renderedOwnedMap, setRenderedOwnedMap] = useState<{
    markers: OwnedMapMarker[];
    connections: OwnedMapConnection[];
  }>({ markers: [], connections: [] });
  const [ownedProfiles, setOwnedProfiles] = useState<OwnedMapProfile[]>([]);
  const [showOwnedMap, setShowOwnedMap] = useState(
    () =>
      !params.get("placeId") &&
      !params.get("lat") &&
      !params.get("lng") &&
      !params.get("scope"),
  );
  const [hiddenProfileIds, setHiddenProfileIds] = useState<string[]>(() =>
    parseHiddenProfileIds(params.get("hiddenProfiles")),
  );
  const [showProposalModal, setShowProposalModal] = useState(false);
  const { items: ownProposals, setItems: setOwnProposals, hasMore: moreOwnProposals, loading: loadingOwnProposals, loadMore: loadMoreOwnProposals } =
    usePagedList(listMyMapPlaceProposals, Boolean(viewer), viewer?.userId || "");
  const [editingProposal, setEditingProposal] =
    useState<MapPlaceProposalRecord | null>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const [snapshotStatus, setSnapshotStatus] = useState("");
  const [showShare, setShowShare] = useState(false);
  const [shareTitle, setShareTitle] = useState("Saved map");
  const [shareDestination, setShareDestination] = useState<
    "chat" | "profile" | "club" | "event"
  >("chat");
  const [shareProfiles, setShareProfiles] = useState<Profile[]>([]);
  const [shareEvents, setShareEvents] = useState<TempvsEvent[]>([]);
  const [shareClubs, setShareClubs] = useState<Club[]>([]);
  const [shareDestinationsLoading, setShareDestinationsLoading] =
    useState(false);
  const suggestionRequest = useRef(0);
  const resultRequest = useRef<AbortController | null>(null);
  const filterRefreshTimer = useRef<number | undefined>(undefined);
  const paginationInFlight = useRef(false);
  const [resultQueryKey, setResultQueryKey] = useState<string | null>(null);
  const editableFilterSignature = `${from.year}:${from.era}|${to.year}:${to.era}|${radius}`;
  const previousEditableFilters = useRef(editableFilterSignature);
  const beginResultRequest = useCallback(() => {
    resultRequest.current?.abort();
    window.clearTimeout(filterRefreshTimer.current);
    filterRefreshTimer.current = undefined;
    paginationInFlight.current = false;
    setLoadingMoreEntities(false);
    const controller = new AbortController();
    resultRequest.current = controller;
    return controller;
  }, []);
  useEffect(
    () => () => {
      resultRequest.current?.abort();
      window.clearTimeout(filterRefreshTimer.current);
    },
    [],
  );
  const appliedEntityFilterSignature = useRef<string | null>(null);
  const coordinateFieldsRef = useRef<HTMLDivElement>(null);
  const mapSectionRef = useRef<HTMLElement>(null);
  const scopeType = params.get("scope");
  const scopeId = params.get("scopeId");
  // Profile visibility is persisted in the URL, but does not change which
  // graph is loaded. Keep the scope identity stable across filter changes.
  const sharedScope = useMemo(() => {
    const scopeParams = new URLSearchParams();
    if (scopeType) scopeParams.set("scope", scopeType);
    if (scopeId) scopeParams.set("scopeId", scopeId);
    return parseSharedMapScope(scopeParams);
  }, [scopeType, scopeId]);

  useEffect(() => {
    void getViewer().then(setViewer);
  }, []);

  useEffect(() => {
    if (params.get("share") !== "true") return;
    setShareTitle(params.get("q") || "Saved map");
    setShowShare(true);
    const next = new URLSearchParams(params);
    next.delete("share");
    setParams(next, { replace: true });
  }, [params, setParams]);

  useEffect(() => {
    if (!showShare || !viewer || shareDestination === "chat") return;
    let active = true;
    setShareDestinationsLoading(true);
    void Promise.all([
      getUserProfileByUserId(viewer.userId).catch(() => null),
      new Promise<Profile[]>((resolve) =>
        fetchClubProfiles(viewer.userId, {
          onSuccess: (profiles) => resolve(profiles || []),
          onError: () => resolve([]),
        }),
      ),
    ])
      .then(async ([personalProfile, clubProfiles]) => {
        if (!active) return;
        const profiles = [
          ...(personalProfile ? [personalProfile] : []),
          ...clubProfiles,
        ];
        setShareProfiles(profiles);
        if (shareDestination === "profile") return;
        const profileIds = new Set(
          profiles.map((profile) => String(profile.id)),
        );
        if (shareDestination === "club") {
          const clubGroups = await Promise.all(
            profiles.map((profile) =>
              getProfileClubs(profile.id).catch(() => []),
            ),
          );
          if (active)
            setShareClubs(
              Array.from(
                new Map(
                  clubGroups.flat().map((club) => [String(club.id), club]),
                ).values(),
              ),
            );
          return;
        }
        const events = await listEvents().catch(() => ({
          content: [] as TempvsEvent[],
        }));
        if (active)
          setShareEvents(
            events.content.filter(
              (event) =>
                profileIds.has(String(event.ownerProfileId)) ||
                event.adminProfileIds.some((id) => profileIds.has(String(id))),
            ),
          );
      })
      .finally(() => active && setShareDestinationsLoading(false));
    return () => {
      active = false;
    };
  }, [shareDestination, showShare, viewer]);

  // The horizontal-navigation map starts as a personal map. Make the owner
  // explicit as soon as identity is known, so copying the address from this
  // page keeps the original person's public graph for every recipient.
  useEffect(() => {
    if (!viewer || sharedScope) return;
    const next = new URLSearchParams(params);
    appendSharedMapScope(next, { type: "USER", id: viewer.userId });
    setParams(next, { replace: true });
  }, [params, setParams, sharedScope, viewer]);

  // Active proposals are a private author view. They are deliberately fetched
  // only after identity is known and never folded into public map results.


  const effectiveScopeType =
    sharedScope?.type || (viewer && showOwnedMap ? "USER" : undefined);
  const effectiveScopeId =
    sharedScope?.id || (viewer && showOwnedMap ? viewer.userId : undefined);
  const effectiveScope = useMemo(
    () =>
      effectiveScopeType && effectiveScopeId
        ? { type: effectiveScopeType, id: effectiveScopeId }
        : null,
    [effectiveScopeType, effectiveScopeId],
  );
  const loadedScopeKey = useRef<string | undefined>(undefined);

  // URL hydration adds the same USER scope used for the initial personal map.
  // Its identity must stay stable so it does not start a second graph load.
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const key = effectiveScope
      ? `${effectiveScope.type}:${effectiveScope.id}`
      : undefined;
    if (loadedScopeKey.current !== key) {
      setOwnedMarkers([]);
      setOwnedConnections([]);
      setOwnedProfiles([]);
      setOwnedTruncated(false);
      loadedScopeKey.current = key;
    }
    setOwnedMapError("");
    if (!effectiveScope) {
      setOwnedMapLoading(false);
      return;
    }
    setOwnedMapLoading(true);
    const publish = (
      content: Parameters<typeof filterOwnedMapContentByProfiles>[0],
    ) => {
      if (!active) return;
      setOwnedMarkers(content.markers);
      setOwnedTruncated(content.truncated === true);
      setOwnedConnections(content.connections);
      setOwnedProfiles(content.profiles || []);
      if (content.markers.length) setOwnedMapLoading(false);
    };
    void loadSharedMapScope(effectiveScope, publish, controller.signal)
      .then(publish)
      .catch(() => {
        if (active)
          setOwnedMapError(
            "Some map data could not be loaded. Retry to load your map.",
          );
      })
      .finally(() => {
        if (active) setOwnedMapLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [effectiveScope, ownedMapAttempt]);

  const fromYear = toAstronomicalYear(from);
  const toYear = toAstronomicalYear(to);
  const sourceFilters = useMemo<MapSourceFilters>(
    () => ({
      ...(periodsEnabled && periods.length ? { periods } : {}),
      ...(sourceType ? { types: [sourceType] } : {}),
      ...(fromYear !== undefined ? { from: fromYear } : {}),
      ...(toYear !== undefined ? { to: toYear } : {}),
    }),
    [fromYear, periods, periodsEnabled, sourceType, toYear],
  );
  const eventFilters = useMemo<MapEventFilters>(
    () => ({
      ...(eventRoles.length ? { locationRoles: eventRoles } : {}),
      ...(includePastEvents ? { includePast: true } : {}),
      ...(periodsEnabled && periods.length ? { periods } : {}),
      ...(fromYear !== undefined ? { from: fromYear } : {}),
      ...(toYear !== undefined ? { to: toYear } : {}),
    }),
    [periods, periodsEnabled, eventRoles, fromYear, includePastEvents, toYear],
  );
  const profileFilters = useMemo<MapProfileFilters>(
    () => ({
      ...(periodsEnabled && periods.length ? { periods } : {}),
      types: profileTypes,
      ...(fromYear !== undefined ? { from: fromYear } : {}),
      ...(toYear !== undefined ? { to: toYear } : {}),
    }),
    [fromYear, periods, periodsEnabled, profileTypes, toYear],
  );
  const clubFilters = useMemo<MapClubFilters>(
    () => (periodsEnabled && periods.length ? { periods } : {}),
    [periods, periodsEnabled],
  );
  const entityFilterSignature = useMemo(
    () =>
      [
        types.join(","),
        sourceRoles.join(","),
        eventRoles.join(","),
        includePastEvents ? "include-past" : "exclude-past",
        sourceType,
        periodsEnabled ? periods.join(",") : "",
        profileTypes.join(","),
        `${from.year}:${from.era}`,
        `${to.year}:${to.era}`,
        radius,
      ].join("|"),
    [
      eventRoles,
      includePastEvents,
      from.era,
      from.year,
      periods,
      periodsEnabled,
      profileTypes,
      radius,
      sourceRoles,
      sourceType,
      to.era,
      to.year,
      types,
    ],
  );

  const entityViewFilters = useMemo(
    () => ({
      types,
      sourceRoles,
      periods: periodsEnabled ? periods : [],
      fromYear,
      toYear,
      includePastEvents,
    }),
    [
      types,
      sourceRoles,
      periods,
      periodsEnabled,
      fromYear,
      toYear,
      includePastEvents,
    ],
  );
  const [appliedViewFilters, setAppliedViewFilters] =
    useState(entityViewFilters);
  const currentResultQueryKey = `${latitude}|${longitude}|${entityFilterSignature}`;

  // Keep the last complete result page until the replacement succeeds. Text
  // edits settle briefly; checkbox changes refresh immediately.
  useEffect(() => {
    const editableChanged =
      previousEditableFilters.current !== editableFilterSignature;
    previousEditableFilters.current = editableFilterSignature;
    if (appliedEntityFilterSignature.current === null) {
      appliedEntityFilterSignature.current = entityFilterSignature;
      return;
    }
    if (appliedEntityFilterSignature.current === entityFilterSignature) return;
    appliedEntityFilterSignature.current = entityFilterSignature;
    const controller = beginResultRequest();
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (
      latitude === "" ||
      longitude === "" ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      !isValidHistoricalRange(from, to)
    ) {
      setLoading(false);
      return;
    }
    setError("");
    if (!types.length) {
      setEntities([]);
      setEntityNextCursor(null);
      setEntitiesTruncated(false);
      setAppliedViewFilters(entityViewFilters);
      setResultQueryKey(currentResultQueryKey);
      setLoading(false);
      return;
    }
    setLoading(true);
    const refresh = async () => {
      try {
        const page = await nearbyMapEntitiesPage(
          lat,
          lng,
          Number(radius),
          types,
          undefined,
          controller.signal,
          sourceRoles,
          sourceFilters,
          eventFilters,
          undefined,
          undefined,
          profileFilters,
          clubFilters,
        );
        if (controller.signal.aborted) return;
        setEntities(page.items);
        setEntityNextCursor(page.nextCursor ?? null);
        setEntitiesTruncated(page.truncated === true);
        setAppliedViewFilters(entityViewFilters);
        setResultQueryKey(currentResultQueryKey);
      } catch {
        if (!controller.signal.aborted)
          setError(
            "Unable to refresh nearby content. Previous results are still shown.",
          );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    const timer = editableChanged
      ? window.setTimeout(() => void refresh(), 250)
      : undefined;
    filterRefreshTimer.current = timer;
    if (timer === undefined) void refresh();
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    beginResultRequest,
    currentResultQueryKey,
    editableFilterSignature,
    entityFilterSignature,
    entityViewFilters,
    eventFilters,
    from,
    latitude,
    longitude,
    profileFilters,
    clubFilters,
    radius,
    sourceFilters,
    sourceRoles,
    to,
    types,
  ]);

  // Match the profile picker: query after a short pause and discard every
  // superseded response. This keeps the main map stable while someone types.
  useEffect(() => {
    const normalized = query.trim();
    if (selectedPlaceId || normalized.length < 2) {
      setSuggestions(null);
      setSuggestionsLoading(false);
      setSuggestionsFailed(false);
      return undefined;
    }
    const requestId = ++suggestionRequest.current;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSuggestionsLoading(true);
      setSuggestionsFailed(false);
      searchPlacesWithNameRange(normalized, controller.signal, from, to)
        .then((places) => {
          if (requestId !== suggestionRequest.current) return;
          setSuggestions(
            places.map((place) => ({
              ...place,
              matchedName: matchingPlaceName(place, normalized),
            })),
          );
        })
        .catch((caught: unknown) => {
          if (
            requestId === suggestionRequest.current &&
            (caught as Error).name !== "AbortError"
          ) {
            setSuggestions(null);
            setSuggestionsFailed(true);
          }
        })
        .finally(() => {
          if (requestId === suggestionRequest.current)
            setSuggestionsLoading(false);
        });
    }, 200);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, selectedPlaceId, from, to]);

  const selectPlace = async (place: MapPlace) => {
    const controller = beginResultRequest();
    setLoading(true);
    const selected = {
      ...place,
      matchedName: place.matchedName || matchingPlaceName(place, query),
    };
    const nextQuery = selected.matchedName || selected.canonicalName;
    setError("");
    setMapError("");
    setQuery(nextQuery);
    setLatitude(String(selected.latitude));
    setLongitude(String(selected.longitude));
    setShowOwnedMap(false);
    setOwnedMarkers([]);
    setOwnedTruncated(false);
    setOwnedConnections([]);
    setOwnedProfiles([]);
    setSelectedPlaceId(selected.id);
    setSelectedEntityKey(null);
    setSuggestions(null);
    const next = new URLSearchParams({
      placeId: mapPlaceReference(selected),
      q: nextQuery,
      lat: String(selected.latitude),
      lng: String(selected.longitude),
      radiusKm: radius,
    });
    appendEntityTypes(next, types);
    appendSourceRoles(next, sourceRoles);
    appendSourceFilters(next, sourceFilters);
    appendEventFilters(next, eventFilters);
    appendProfileFilters(next, profileFilters);
    appendClubFilters(next, clubFilters);
    appendHistoricalContext(next, from, to);
    if (showModernBorders) next.set("borders", "modern");
    setParams(next, { replace: true });
    setLoading(true);
    try {
      const nearbyEntityPage = await (types.length
        ? nearbyMapEntitiesPage(
            selected.latitude,
            selected.longitude,
            Number(radius),
            types,
            undefined,
            controller.signal,
            sourceRoles,
            sourceFilters,
            eventFilters,
            undefined,
            undefined,
            profileFilters,
            clubFilters,
          )
        : Promise.resolve<MapEntityLocationPage>({ items: [] }));
      if (controller.signal.aborted) return;
      setAppliedViewFilters(entityViewFilters);
      setResultQueryKey(
        `${selected.latitude}|${selected.longitude}|${entityFilterSignature}`,
      );
      setItems([selected]);
      setEntities(nearbyEntityPage.items);
      setEntityNextCursor(nearbyEntityPage.nextCursor ?? null);
      setEntitiesTruncated(nearbyEntityPage.truncated === true);
    } catch (caught) {
      if (!controller.signal.aborted)
        setError((caught as Error).message || "Unable to load places.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  const search = async (options?: {
    useCurrentCoordinates?: boolean;
    scrollToMap?: boolean;
  }) => {
    const controller = beginResultRequest();
    setLoading(false);
    setError("");
    setMapError("");
    const trimmed = query.trim();
    const linkedPlaceId = options?.useCurrentCoordinates
      ? null
      : params.get("placeId");
    let linkedPlace: MapPlace | null = null;
    if (linkedPlaceId) {
      setLoading(true);
      try {
        linkedPlace = await getMapPlace(linkedPlaceId, controller.signal);
        if (controller.signal.aborted) return;
      } catch (caught) {
        if (!controller.signal.aborted) {
          setError((caught as Error).message || "Unable to load this place.");
          setLoading(false);
        }
        return;
      }
      if (!linkedPlace) {
        setLoading(false);
        setError("This place is no longer available.");
        return;
      }
    }
    const activeLatitude = linkedPlace
      ? String(linkedPlace.latitude)
      : latitude;
    const activeLongitude = linkedPlace
      ? String(linkedPlace.longitude)
      : longitude;
    const lat = Number(activeLatitude);
    const lng = Number(activeLongitude);
    const hasCoordinates = activeLatitude !== "" || activeLongitude !== "";
    if (!isValidHistoricalRange(from, to)) {
      setLoading(false);
      setError("Years must be chronological positive years.");
      return;
    }
    if (!hasCoordinates && trimmed.length < 2) {
      setError("Enter at least two characters, or both coordinates.");
      return;
    }
    if (hasCoordinates && (!Number.isFinite(lat) || !Number.isFinite(lng))) {
      setError("Enter valid latitude and longitude values.");
      return;
    }
    if (options?.scrollToMap)
      mapSectionRef.current?.scrollIntoView?.({
        behavior: "smooth",
        block: "start",
      });
    const next = new URLSearchParams();
    if (linkedPlace) next.set("placeId", mapPlaceReference(linkedPlace));
    // Keep the requested historical label in the URL. Replacing it with the
    // canonical/modern name makes a refreshed map silently lose the period
    // context the person deliberately selected.
    if (trimmed || linkedPlace?.canonicalName)
      next.set("q", trimmed || linkedPlace?.canonicalName || "");
    appendSourceRoles(next, sourceRoles);
    appendEntityTypes(next, types);
    appendSourceFilters(next, sourceFilters);
    appendEventFilters(next, eventFilters);
    appendProfileFilters(next, profileFilters);
    appendClubFilters(next, clubFilters);
    appendHistoricalContext(next, from, to);
    if (showModernBorders) next.set("borders", "modern");
    // A shared page graph is part of the address, not a viewer preference.
    // This invocation is the initial URL hydration (rather than an explicit
    // new search), so retain it while loading the focal place. Otherwise a
    // pasted link briefly loads its graph and then silently replaces it with
    // the recipient's private map (or nothing when they are signed out).
    if (!options?.useCurrentCoordinates)
      appendSharedMapScope(next, sharedScope || undefined);
    if (hiddenProfileIds.length)
      next.set("hiddenProfiles", hiddenProfileIds.join(","));
    if (hasCoordinates) {
      next.set("lat", String(lat));
      next.set("lng", String(lng));
      next.set("radiusKm", radius);
    }
    setParams(next, { replace: true });
    if (linkedPlace) {
      linkedPlace = {
        ...linkedPlace,
        matchedName: matchingPlaceName(linkedPlace, trimmed),
      };
      setQuery(linkedPlace.matchedName || linkedPlace.canonicalName);
      setLatitude(String(linkedPlace.latitude));
      setLongitude(String(linkedPlace.longitude));
      setSelectedPlaceId(linkedPlace.id);
    } else {
      setSelectedPlaceId(null);
    }
    setLoading(true);
    try {
      if (hasCoordinates) {
        const nearbyEntityPage = await (types.length
          ? nearbyMapEntitiesPage(
              lat,
              lng,
              Number(radius),
              types,
              undefined,
              controller.signal,
              sourceRoles,
              sourceFilters,
              eventFilters,
              undefined,
              undefined,
              profileFilters,
              clubFilters,
            )
          : Promise.resolve<MapEntityLocationPage>({ items: [] }));
        if (controller.signal.aborted) return;
        setAppliedViewFilters(entityViewFilters);
        setResultQueryKey(
          `${activeLatitude}|${activeLongitude}|${entityFilterSignature}`,
        );
        setItems(linkedPlace ? [linkedPlace] : []);
        setEntities(nearbyEntityPage.items);
        setEntityNextCursor(nearbyEntityPage.nextCursor ?? null);
        setEntitiesTruncated(nearbyEntityPage.truncated === true);
      } else {
        const places = await searchPlacesWithNameRange(
          trimmed,
          controller.signal,
          from,
          to,
        );
        if (controller.signal.aborted) return;
        setItems(
          places.map((place) => ({
            ...place,
            matchedName: matchingPlaceName(place, trimmed),
          })),
        );
        setEntities([]);
        setEntityNextCursor(null);
        setEntitiesTruncated(false);
      }
    } catch (caught) {
      if (!controller.signal.aborted)
        setError((caught as Error).message || "Unable to load places.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  const searchCoordinatesOnBlur = () => {
    window.setTimeout(() => {
      // Moving from one coordinate field to the other is not a completed
      // coordinate entry. Search only after focus has left the pair.
      if (coordinateFieldsRef.current?.contains(document.activeElement)) return;
      if (!latitude.trim() || !longitude.trim()) return;
      void search({ useCurrentCoordinates: true, scrollToMap: true });
    }, 0);
  };

  useEffect(() => {
    if (
      params.get("placeId") ||
      params.get("q") ||
      (params.get("lat") && params.get("lng"))
    )
      void search();
    // Query parameters are intentionally applied only on navigation.
    // oxlint-disable-next-line react/exhaustive-deps
  }, []);

  const loadMoreEntities = async () => {
    if (
      paginationInFlight.current ||
      loading ||
      !entityNextCursor ||
      resultQueryKey !== currentResultQueryKey
    )
      return;
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const controller = beginResultRequest();
    paginationInFlight.current = true;
    setLoadingMoreEntities(true);
    try {
      const page = await nearbyMapEntitiesPage(
        lat,
        lng,
        Number(radius),
        types,
        undefined,
        controller.signal,
        sourceRoles,
        sourceFilters,
        eventFilters,
        undefined,
        entityNextCursor,
        profileFilters,
        clubFilters,
      );
      if (controller.signal.aborted) return;
      setEntities((current) => {
        const known = new Set(current.map((entity) => entityKey(entity)));
        return [
          ...current,
          ...page.items.filter((entity) => !known.has(entityKey(entity))),
        ];
      });
      setEntityNextCursor(page.nextCursor ?? null);
      setEntitiesTruncated(page.truncated === true);
    } catch (caught) {
      if (!controller.signal.aborted)
        setError((caught as Error).message || "Unable to load more content.");
    } finally {
      if (!controller.signal.aborted) {
        paginationInFlight.current = false;
        setLoadingMoreEntities(false);
      }
    }
  };

  // A source's discovery site is its primary public map location. An explicit
  // advanced source-role filter still permits inspecting holding locations.
  const visibleEntities = useMemo(() => {
    const { types, sourceRoles, periods, fromYear, toYear, includePastEvents } =
      appliedViewFilters;
    const entitiesForLocationMode = sourceRoles.length
      ? entities
      : preferSourceDiscoveryLocations(entities);
    return entitiesForLocationMode.filter(
      (entity) =>
        types.includes(entity.entityType) &&
        matchesMapEntityPeriods(entity, periods) &&
        matchesMapEntityYears(entity, fromYear, toYear) &&
        (includePastEvents ||
          entity.entityType !== "EVENT" ||
          !eventHasEnded(entity.eventEndsAt)),
    );
  }, [entities, appliedViewFilters]);

  const visibleOwnedMarkers = useMemo(
    () =>
      filterOwnedMapContentByProfiles(
        {
          markers: ownedMarkers,
          connections: ownedConnections,
          profiles: ownedProfiles,
        },
        hiddenProfileIds,
      ).markers.filter(
        (marker) =>
          types.includes(marker.entityType) &&
          (!periodsEnabled ||
            periods.length === 0 ||
            marker.periods?.some((period) => periods.includes(period))) &&
          matchesYearRange(
            marker.temporalFrom,
            marker.temporalTo,
            fromYear,
            toYear,
          ) &&
          (includePastEvents ||
            marker.entityType !== "EVENT" ||
            !eventHasEnded(marker.eventEndsAt)),
      ),
    [
      fromYear,
      hiddenProfileIds,
      includePastEvents,
      ownedConnections,
      ownedMarkers,
      ownedProfiles,
      periods,
      periodsEnabled,
      toYear,
      types,
    ],
  );

  const visibleOwnedConnections = useMemo(() => {
    const visibleMarkerKeys = new Set(
      visibleOwnedMarkers.map((marker) => marker.key),
    );

    return ownedConnections.filter(
      (connection) =>
        visibleMarkerKeys.has(connection.fromKey) &&
        visibleMarkerKeys.has(connection.toKey),
    );
  }, [ownedConnections, visibleOwnedMarkers]);

  // MapLibre renders relationship edges in WebGL while profile thumbnails are
  // DOM markers. Applying a checkbox change in the same frame can briefly
  // expose their different render schedules. Keep the last complete graph on
  // screen for a moment, then replace markers and edges in one settled update.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setRenderedOwnedMap({
        markers: visibleOwnedMarkers,
        connections: visibleOwnedConnections,
      });
    }, 200);
    return () => window.clearTimeout(timer);
  }, [visibleOwnedConnections, visibleOwnedMarkers]);

  // A profile can have more than one projected role/location. It is still
  // one choice: toggling it must never render duplicate controls or leave a
  // second copy of the same profile selected.
  const selectableProfiles = useMemo(() => {
    const seen = new Set<string>();
    const choices: Array<
      Pick<OwnedMapMarker, "entityId" | "label" | "profileType">
    > = ownedProfiles.length
      ? ownedProfiles.map((profile) => ({
          entityId: profile.id,
          label: profile.label,
          profileType: profile.profileType,
        }))
      : ownedMarkers.filter((marker) => marker.entityType === "PROFILE");
    return choices
      .reduce<typeof choices>((profiles, marker) => {
        if (seen.has(marker.entityId)) return profiles;
        seen.add(marker.entityId);
        profiles.push(marker);
        return profiles;
      }, [])
      .sort(
        (left, right) =>
          left.label.localeCompare(right.label) ||
          left.entityId.localeCompare(right.entityId),
      );
  }, [ownedMarkers, ownedProfiles]);

  const activeMapFilters = useMemo(() => {
    const filters: string[] = [];
    if (types.length !== entityTypes.length)
      filters.push(
        `${types.length} content type${types.length === 1 ? "" : "s"}`,
      );
    if (sourceRoles.length !== 1 || sourceRoles[0] !== "DISCOVERED_AT")
      filters.push("source place");
    if (sourceType) filters.push("source type");
    if (eventRoles.length) filters.push("event place");
    if (includePastEvents) filters.push("past events");
    if (profileTypes.length !== 2) filters.push("profile type");
    if (periodsEnabled && periods.length)
      filters.push(
        `${periods.length} period${periods.length === 1 ? "" : "s"}`,
      );
    if (from.year || to.year) filters.push("years");
    if (radius !== "25") filters.push(`${radius} km`);
    if (showModernBorders) filters.push("modern borders");
    return filters;
  }, [
    eventRoles.length,
    from.year,
    includePastEvents,
    periods.length,
    periodsEnabled,
    profileTypes.length,
    radius,
    showModernBorders,
    sourceRoles,
    sourceType,
    to.year,
    types.length,
  ]);

  const resetMapFilters = () => {
    setTypes(entityTypes);
    setSourceRoles(["DISCOVERED_AT"]);
    setSourceType("");
    setEventRoles([]);
    setIncludePastEvents(false);
    setProfileTypes(["USER", "CLUB"]);
    setPeriods([]);
    setPeriodsEnabled(false);
    setFrom({ year: "", era: "AD" });
    setTo({ year: "", era: "AD" });
    setRadius("25");
    setShowModernBorders(false);
  };

  const focus = useMemo(() => {
    const selected = visibleEntities.find(
      (entity) => entityKey(entity) === selectedEntityKey,
    );
    if (selected)
      return { latitude: selected.latitude, longitude: selected.longitude };
    if (latitude !== "" && longitude !== "") {
      const lat = Number(latitude);
      const lng = Number(longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng))
        return { latitude: lat, longitude: lng };
    }
    const first = items[0];
    if (first) return { latitude: first.latitude, longitude: first.longitude };
    return null;
  }, [visibleEntities, items, latitude, longitude, selectedEntityKey]);

  // A shared graph may span several places. Once it is available, fitting its
  // markers is more useful than centering on the focal location encoded in
  // the link; MapCanvas then keeps every related profile, club and source in
  // view. Before that graph arrives, retain the focal place as feedback that
  // the copied link itself was understood.
  // Visibility filters must never reactivate the focal-place fly animation.
  // Once a scoped graph has loaded, retain its camera regardless of how many
  // of its profiles are temporarily hidden.
  const mapFocus = sharedScope && ownedMarkers.length ? null : focus;
  const selectedPlace = useMemo(
    () => items.find((place) => place.id === selectedPlaceId) || null,
    [items, selectedPlaceId],
  );
  const copyMapLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyStatus("Map link copied.");
    } catch {
      setCopyStatus("Copy the address from your browser to share this map.");
    }
  };
  const currentMapReference = (): PublicMapReference | null => {
    const viewportAnchor =
      focus || visibleOwnedMarkers[0] || visibleEntities[0] || null;
    const lat =
      latitude.trim() && longitude.trim()
        ? Number(latitude)
        : viewportAnchor?.latitude;
    const lng =
      latitude.trim() && longitude.trim()
        ? Number(longitude)
        : viewportAnchor?.longitude;
    if (
      lat === undefined ||
      lng === undefined ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng)
    ) {
      setSnapshotStatus("Choose a place or coordinates before saving a map.");
      return null;
    }
    return {
      ...(selectedPlace
        ? {
            placeId: mapPlaceReference(selectedPlace),
            placeName: selectedPlace.canonicalName,
          }
        : {}),
      latitude: lat,
      longitude: lng,
      radiusKm: Number(radius),
      entityTypes: types.length ? types : entityTypes,
      ...(sharedScope ? { scope: sharedScope } : {}),
      ...(hiddenProfileIds.length ? { hiddenProfileIds } : {}),
    };
  };
  const saveCurrentMap = async (
    requestedTitle?: string,
  ): Promise<PublicMapReference | null> => {
    const reference = currentMapReference();
    if (!reference) return null;
    const title =
      requestedTitle ??
      window.prompt(
        "Name this saved map",
        selectedPlace?.canonicalName || "Saved map",
      );
    if (!title?.trim()) return null;
    try {
      await saveMapSnapshot({
        title: title.trim(),
        reference,
        ...(sharedScope?.type === "PROFILE"
          ? { profileId: sharedScope.id }
          : {}),
        ...(sharedScope
          ? {
              scope: {
                type:
                  sharedScope.type === "USER" ? "PERSONAL" : sharedScope.type,
                ...(sharedScope.type === "USER" ? {} : { id: sharedScope.id }),
              },
            }
          : {}),
      });
      setSnapshotStatus("Saved to your maps.");
      return reference;
    } catch (caught) {
      setSnapshotStatus((caught as Error).message);
      return null;
    }
  };

  return (
    <PageLayout
      className="map-page"
      header={{
        title: <SectionBreadcrumb items={[{ label: "Map" }]} />,
        rightContent: viewer ? (
          <div className="d-flex gap-2 flex-wrap justify-content-end">
            <Link className="btn btn-outline-dark" to="/map/saved">
              Saved maps
            </Link>
            {canProposePlace(viewer) ? (
              <Button
                type="button"
                variant="outline-dark"
                onClick={() => {
                  setEditingProposal(null);
                  setShowProposalModal(true);
                }}
              >
                Propose a place
              </Button>
            ) : (
              <Link className="btn btn-outline-dark" to="/map/admin">
                Request Map reviewer role
              </Link>
            )}
            <Link className="btn btn-outline-dark" to="/map/admin">
              Map administration
            </Link>
          </div>
        ) : null,
      }}
    >
      <section
        className="club-panel map-discovery-panel"
        aria-label="Map place search"
      >
        <div className="map-discovery-heading">
          <h1>Discover places</h1>
          <p className="text-muted mb-0">
            Start with a place, then refine what appears on the map.
          </p>
          <div className="d-flex gap-2 flex-wrap mt-2">
            <Button
              type="button"
              size="sm"
              variant="outline-dark"
              title="Copy public map link"
              aria-label="Copy public map link"
              onClick={() => void copyMapLink()}
            >
              <FaLink aria-hidden />
            </Button>
            {viewer && (
              <Button
                type="button"
                size="sm"
                variant="outline-dark"
                title="Save map"
                aria-label="Save map"
                onClick={() => void saveCurrentMap()}
              >
                <FaFloppyDisk aria-hidden />
              </Button>
            )}
            {viewer && (
              <Button
                type="button"
                size="sm"
                variant="outline-dark"
                title="Send map"
                aria-label="Send map"
                onClick={() => {
                  setShareTitle(
                    selectedPlace?.canonicalName || query.trim() || "Saved map",
                  );
                  setShowShare(true);
                }}
              >
                <FaPaperPlane aria-hidden />
              </Button>
            )}
          </div>
          {(copyStatus || snapshotStatus) && (
            <span className="small text-muted d-block mt-1">
              {copyStatus || snapshotStatus}
            </span>
          )}
        </div>
        <div className="map-discovery-controls">
          <div className="map-place-search-and-coordinates">
            <Form.Group className="map-place-search-field">
              <Form.Label htmlFor="map-place-search">Place</Form.Label>
              <PlaceSearchAutocomplete
                inputId="map-place-search"
                query={query}
                onQueryChange={(value) => {
                  setQuery(value);
                  setSelectedPlaceId(null);
                  setLatitude("");
                  setLongitude("");
                }}
                results={suggestions}
                loading={suggestionsLoading}
                failed={suggestionsFailed}
                onSelect={(place) => void selectPlace(place)}
                placeholder="Rome, Constantinople…"
                ariaLabel="Place"
                resultsClassName="map-place-suggestions"
                optionClassName="map-place-suggestion"
                statusClassName="map-place-suggestions-status"
              />
            </Form.Group>
            <div
              ref={coordinateFieldsRef}
              className="map-coordinate-fields"
              onBlur={searchCoordinatesOnBlur}
            >
              <Form.Group controlId="map-latitude">
                <Form.Label>Latitude</Form.Label>
                <Form.Control
                  size="sm"
                  value={latitude}
                  onChange={(event) => setLatitude(event.target.value)}
                  inputMode="decimal"
                />
              </Form.Group>
              <Form.Group controlId="map-longitude">
                <Form.Label>Longitude</Form.Label>
                <Form.Control
                  size="sm"
                  value={longitude}
                  onChange={(event) => setLongitude(event.target.value)}
                  inputMode="decimal"
                />
              </Form.Group>
            </div>
          </div>
          <MapEntityFilterControls
            idPrefix="map"
            entityTypes={types}
            onEntityTypesChange={setTypes}
            from={from}
            onFromChange={setFrom}
            to={to}
            onToChange={setTo}
            sourceRoles={sourceRoles}
            onSourceRolesChange={setSourceRoles}
            sourceType={sourceType}
            onSourceTypeChange={setSourceType}
            eventRoles={eventRoles}
            onEventRolesChange={setEventRoles}
            includePastEvents={includePastEvents}
            onIncludePastEventsChange={setIncludePastEvents}
            profileTypes={profileTypes}
            onProfileTypesChange={setProfileTypes}
            periods={periods}
            onPeriodsChange={setPeriods}
            periodsEnabled={periodsEnabled}
            onPeriodsEnabledChange={setPeriodsEnabled}
          />
          <Form.Group className="map-filter-radius mb-0">
            <Form.Label>Within</Form.Label>
            <div className="d-flex align-items-center gap-1">
              <Form.Control
                value={radius}
                onChange={(event) => setRadius(event.target.value)}
                type="number"
                min={1}
                max={200}
                size="sm"
                aria-label="Radius in kilometres"
              />
              <span className="small text-muted">km</span>
            </div>
          </Form.Group>
          <div className="map-main-options">
            <Form.Check
              id="map-modern-borders"
              label="Show modern borders"
              checked={showModernBorders}
              onChange={(event) => setShowModernBorders(event.target.checked)}
            />
          </div>
          {selectableProfiles.length > 0 && (
            <Form.Group className="map-profile-visibility mb-0">
              <Form.Label>Profiles on this map</Form.Label>
              <div>
                {selectableProfiles.map((marker) => (
                  <Form.Check
                    key={marker.entityId}
                    id={`map-profile-${marker.entityId}`}
                    label={`${
                      marker.profileType === "CLUB"
                        ? "Reenactment profile"
                        : "User profile"
                    }: ${marker.label}`}
                    checked={!hiddenProfileIds.includes(marker.entityId)}
                    onChange={(event) => {
                      const next = event.target.checked
                        ? hiddenProfileIds.filter(
                            (id) => id !== marker.entityId,
                          )
                        : [...hiddenProfileIds, marker.entityId];
                      setHiddenProfileIds(next);
                      const parameters = new URLSearchParams(params);
                      if (next.length)
                        parameters.set("hiddenProfiles", next.join(","));
                      else parameters.delete("hiddenProfiles");
                      setParams(parameters, { replace: true });
                    }}
                  />
                ))}
              </div>
            </Form.Group>
          )}
        </div>
        <div className="map-active-filter-bar" aria-live="polite">
          <span>
            {items.length} place{items.length === 1 ? "" : "s"} ·{" "}
            {visibleEntities.length + visibleOwnedMarkers.length} visible item
            {visibleEntities.length + visibleOwnedMarkers.length === 1
              ? ""
              : "s"}
          </span>
          <div className="map-active-filter-actions">
            {activeMapFilters.length ? (
              <div
                className="map-active-filter-chips"
                aria-label="Active map filters"
              >
                {activeMapFilters.map((filter) => (
                  <span key={filter}>{filter}</span>
                ))}
              </div>
            ) : (
              <span className="text-muted">All map content types</span>
            )}
            {activeMapFilters.length > 0 && (
              <Button size="sm" variant="link" onClick={resetMapFilters}>
                Reset filters
              </Button>
            )}
          </div>
        </div>
        {ownedMapLoading && (
          <p className="small text-muted mt-2 mb-0" role="status">
            Loading map objects...
          </p>
        )}
        {ownedMapError && (
          <Alert className="mt-3 mb-0" variant="warning">
            {ownedMapError}{" "}
            <Button
              size="sm"
              variant="outline-dark"
              onClick={() => setOwnedMapAttempt((attempt) => attempt + 1)}
            >
              Retry map data
            </Button>
          </Alert>
        )}
        {ownedTruncated && (
          <Alert className="mt-3 mb-0" variant="warning">
            This map shows a limited part of the collection.
          </Alert>
        )}
        {entitiesTruncated && (
          <Alert className="mt-3 mb-0" variant="warning">
            Showing a limited set of nearby results. Narrow the area or filters
            to explore more.
          </Alert>
        )}
        {loading && (
          <p className="small text-muted mt-2 mb-0" role="status">
            Updating map�
          </p>
        )}
        {error && (
          <Alert className="mt-3 mb-0" variant="danger">
            {error}
          </Alert>
        )}
        {selectedPlace && (
          <section
            className="map-selected-place-card"
            aria-label="Selected place"
          >
            <div>
              <span className="small text-muted">Selected place</span>
              <strong>
                {selectedPlace.matchedName || selectedPlace.canonicalName}
              </strong>
              <span className="small text-muted">
                {selectedPlace.featureType.replaceAll("_", " ")} ·{" "}
                {visibleEntities.length} nearby item
                {visibleEntities.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="d-flex gap-2 flex-wrap">
              <Link
                className="btn btn-sm btn-dark"
                to={mapPlacePath(selectedPlace)}
              >
                Open place
              </Link>
            </div>
          </section>
        )}
      </section>
      {viewer && (
        <Modal show={showShare} onHide={() => setShowShare(false)} centered>
          <Modal.Header closeButton>
            <Modal.Title>Send this map</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <p>
              Choose a destination. The composer opens with the attachment
              ready; saving is optional and does not block sending.
            </p>
            <Form.Group className="mb-3">
              <Form.Label htmlFor="map-share-title">Saved map name</Form.Label>
              <Form.Control
                id="map-share-title"
                value={shareTitle}
                maxLength={200}
                onChange={(event) => setShareTitle(event.target.value)}
              />
            </Form.Group>
            <div className="d-flex gap-2 flex-wrap">
              <Button
                variant={shareDestination === "chat" ? "dark" : "outline-dark"}
                onClick={() => setShareDestination("chat")}
              >
                Send to chat
              </Button>
              <Button
                variant={
                  shareDestination === "profile" ? "dark" : "outline-dark"
                }
                onClick={() => setShareDestination("profile")}
              >
                Profile wall
              </Button>
              <Button
                variant={shareDestination === "club" ? "dark" : "outline-dark"}
                onClick={() => setShareDestination("club")}
              >
                Club wall
              </Button>
              <Button
                variant={shareDestination === "event" ? "dark" : "outline-dark"}
                onClick={() => setShareDestination("event")}
              >
                Event wall
              </Button>
            </div>
            <div
              className={`mt-3 map-share-destination-content${
                shareDestination === "profile"
                  ? " map-share-destination-content--profile"
                  : ""
              }`}
            >
              {shareDestination === "chat" && (
                <>
                  <p className="small text-muted">
                    Search for a profile in the next step. The map is sent with
                    the first message and then the exact conversation opens.
                  </p>
                  <Button
                    variant="dark"
                    onClick={() => {
                      const reference = currentMapReference();
                      if (!reference) return;
                      stageMapAttachment(reference);
                      setShowShare(false);
                      window.setTimeout(
                        () =>
                          navigate("/chat", { state: { composeMap: true } }),
                        0,
                      );
                    }}
                  >
                    Choose chat recipient
                  </Button>
                </>
              )}
              {shareDestination === "profile" && (
                <>
                  <p className="small text-muted">
                    Choose a profile wall. Your profiles are shown first; use
                    search to send the map to another profile.
                  </p>
                  {shareDestinationsLoading ? (
                    <span className="small text-muted">Loading profiles…</span>
                  ) : (
                    <section
                      className="map-share-profile-picker"
                      aria-label="Choose a profile wall"
                    >
                      <ProfileSearchPicker
                        ownedProfiles={shareProfiles}
                        includeOwnedMatchesWhenSearching={false}
                        placeholder="Search profiles by name or alias"
                        selectLabel="Post map"
                        onSelect={(profile) => {
                          const reference = currentMapReference();
                          if (!reference) return;
                          const destinationId = String(profile.id);
                          stageMapAttachment(reference, undefined, {
                            type: "PROFILE",
                            id: destinationId,
                          });
                          setShowShare(false);
                          window.setTimeout(
                            () =>
                              navigate(
                                `/profile/${profile.alias || profile.id}`,
                                {
                                  state: {
                                    mapAttachment: reference,
                                    mapTarget: {
                                      type: "PROFILE",
                                      id: destinationId,
                                    },
                                  },
                                },
                              ),
                            0,
                          );
                        }}
                      />
                    </section>
                  )}
                </>
              )}
              {shareDestination !== "chat" &&
                shareDestination !== "profile" && (
                  <>
                    <p className="small text-muted">
                      Choose a wall you manage. Its post composer will open with
                      the map attached, ready for your text.
                    </p>
                    {shareDestinationsLoading ? (
                      <span className="small text-muted">Loading walls…</span>
                    ) : (
                      <div className="d-flex flex-column gap-2">
                        {(shareDestination === "event"
                          ? shareEvents.map((event) => ({
                              id: event.id,
                              label: event.name,
                              path: `/events/${event.id}`,
                            }))
                          : shareDestination === "club"
                          ? shareClubs.map((club) => ({
                              id: String(club.id),
                              label: club.name,
                              path: `/clubs/${club.id}`,
                            }))
                          : []
                        ).map((destination) => (
                          <Button
                            key={destination.id}
                            variant="outline-dark"
                            className="text-start"
                            onClick={() => {
                              const reference = currentMapReference();
                              if (!reference) return;
                              const club =
                                shareDestination === "club"
                                  ? shareClubs.find(
                                      (candidate) =>
                                        String(candidate.id) === destination.id,
                                    )
                                  : undefined;
                              const authorProfileId = shareProfiles.find(
                                (profile) =>
                                  String(profile.id) ===
                                  String(club?.ownerProfileId || ""),
                              )?.id;
                              stageMapAttachment(
                                reference,
                                authorProfileId
                                  ? String(authorProfileId)
                                  : undefined,
                                {
                                  type: shareDestination.toUpperCase(),
                                  id: destination.id,
                                },
                              );
                              setShowShare(false);
                              window.setTimeout(
                                () =>
                                  navigate(destination.path, {
                                    state: {
                                      mapAttachment: reference,
                                      ...(authorProfileId
                                        ? {
                                            mapAuthorProfileId:
                                              String(authorProfileId),
                                          }
                                        : {}),
                                      mapTarget: {
                                        type: shareDestination.toUpperCase(),
                                        id: destination.id,
                                      },
                                    },
                                  }),
                                0,
                              );
                            }}
                          >
                            {destination.label}
                          </Button>
                        ))}
                      </div>
                    )}
                  </>
                )}
            </div>
          </Modal.Body>
        </Modal>
      )}
      {viewer && (ownProposals.length > 0 || moreOwnProposals) && (
        <section className="club-panel mt-3" aria-label="Your place proposals">
          <h2 className="h5">Your place proposals</h2>
          <ul className="list-unstyled mb-0">
            {ownProposals.map((proposal) => (
              <li
                key={proposal.id}
                className="border-top py-2 d-flex align-items-center justify-content-between gap-3"
              >
                <div>
                  <strong>{proposal.canonicalName}</strong>
                  <span className="text-muted ms-2">
                    {proposal.status === "CHANGES_REQUESTED"
                      ? "Changes requested"
                      : "Pending review"}
                  </span>
                  {proposal.review?.note && (
                    <p className="small text-muted mb-0">
                      Reviewer: {proposal.review.note}
                    </p>
                  )}
                </div>
                <Button
                  size="sm"
                  variant="outline-dark"
                  onClick={() => {
                    setEditingProposal(proposal);
                    setShowProposalModal(true);
                  }}
                >
                  Amend
                </Button>
              </li>
            ))}
          </ul>
          {moreOwnProposals && <Button size="sm" variant="outline-dark" disabled={loadingOwnProposals} onClick={loadMoreOwnProposals}>
            Load more proposals
          </Button>}
        </section>
      )}
      <section
        ref={mapSectionRef}
        className="club-panel mt-3"
        aria-label="Interactive map"
      >
        <MapCanvas
          places={items}
          entities={visibleEntities}
          ownedMarkers={renderedOwnedMap.markers}
          ownedMarkerLayout={ownedMarkers}
          ownedConnections={renderedOwnedMap.connections}
          focus={mapFocus}
          initialFitPoints={renderedOwnedMap.markers}
          showModernBorders={showModernBorders}
          selectedEntityKey={selectedEntityKey}
          selectedPlaceId={selectedPlaceId}
          onEntitySelect={setSelectedEntityKey}
          onPlaceSelect={(place) => {
            setSelectedPlaceId(place.id);
            setQuery(place.matchedName || place.canonicalName);
          }}
          onOwnedMarkerSelect={(marker) => navigate(marker.path)}
          onMapError={setMapError}
        />
        {mapError && (
          <p className="text-muted small mt-2 mb-0">
            The interactive map is unavailable; the accessible result lists
            below remain available.
          </p>
        )}
      </section>
      <section className="club-panel mt-3" aria-label="Matching places">
        <h2 className="h5">Places</h2>
        {!loading && !error && items.length === 0 && (
          <p className="text-muted mb-0">Search for a place to begin.</p>
        )}
        <ul className="list-unstyled mb-0">
          {items.map((place) => (
            <li key={place.id} className="border-top py-2">
              <button
                type="button"
                className="map-place-result-name"
                onClick={() => void selectPlace(place)}
              >
                {place.matchedName || place.canonicalName}
              </button>
              {place.matchedName &&
                place.matchedName !== place.canonicalName && (
                  <span className="text-muted ms-1">
                    ({place.canonicalName})
                  </span>
                )}
              <span className="text-muted ms-2">
                {place.featureType} · {place.latitude.toFixed(4)},{" "}
                {place.longitude.toFixed(4)}
              </span>
              <Link className="ms-2" to={mapPlacePath(place)}>
                Place details
              </Link>
              <Link
                className="ms-2"
                to={nearPlacePath(
                  place,
                  radius,
                  showModernBorders,
                  sourceRoles,
                  sourceFilters,
                  eventFilters,
                  profileFilters,
                  clubFilters,
                  types,
                )}
              >
                Show nearby
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {(latitude || longitude) && (
        <section className="club-panel mt-3" aria-label="Nearby content">
          <h2 className="h5">Nearby content</h2>
          {!loading && !error && visibleEntities.length === 0 && (
            <p className="text-muted mb-0">
              No matching public content in this radius.
            </p>
          )}
          <ul className="list-unstyled mb-0">
            {visibleEntities.map((entity) => (
              <li
                key={`${entity.entityType}:${entity.entityId}:${entity.locationRole}`}
                className={`border-top py-2 ${
                  selectedEntityKey === entityKey(entity)
                    ? "map-result-selected"
                    : ""
                }`}
                onClick={() => setSelectedEntityKey(entityKey(entity))}
              >
                <Link to={entityPath(entity)}>{entity.label}</Link>
                <span className="text-muted ms-2">
                  {locationRoleLabel(entity)} · {entity.placeName}
                  {Number.isFinite(Number(latitude)) &&
                    Number.isFinite(Number(longitude)) &&
                    ` · ${formatDistance(
                      distanceKilometres(
                        Number(latitude),
                        Number(longitude),
                        entity.latitude,
                        entity.longitude,
                      ),
                    )}`}
                </span>
              </li>
            ))}
          </ul>
          {entityNextCursor && (
            <Button
              type="button"
              variant="outline-dark"
              size="sm"
              className="mt-2"
              disabled={
                loadingMoreEntities ||
                loading ||
                resultQueryKey !== currentResultQueryKey
              }
              onClick={() => void loadMoreEntities()}
            >
              {loadingMoreEntities ? "Loading…" : "Show more"}
            </Button>
          )}
        </section>
      )}
      <PlaceProposalModal
        show={showProposalModal}
        initialLatitude={latitude}
        initialLongitude={longitude}
        proposal={editingProposal}
        onSubmitted={(proposal) => {
          setOwnProposals((current) => {
            const existing = current.findIndex(
              (item) => item.id === proposal.id,
            );
            if (existing < 0) return [proposal, ...current];
            return current.map((item) =>
              item.id === proposal.id ? proposal : item,
            );
          });
          setShowProposalModal(false);
          setEditingProposal(null);
          navigate(`/map/proposals/${encodeURIComponent(proposal.id)}`);
        }}
        onHide={() => {
          setShowProposalModal(false);
          setEditingProposal(null);
        }}
      />
    </PageLayout>
  );
}

function entityPath(entity: MapEntityLocation): string {
  switch (entity.entityType) {
    case "PROFILE":
      return `/profile/${entity.entityId}`;
    case "CLUB":
      return `/clubs/${entity.entityId}`;
    case "EVENT":
      return `/events/${entity.entityId}`;
    case "SOURCE":
      return `/library/source/${entity.entityId}`;
  }
}

function locationRoleLabel(entity: MapEntityLocation): string {
  return {
    CURRENT_RESIDENCE: "Residence",
    CLUB_ASSOCIATION: "Associated place",
    VENUE: "Venue",
    HISTORICAL_SITE: "Historical site",
    DISCOVERED_AT: "Discovered at",
    HELD_AT: "Held at",
  }[entity.locationRole];
}

function nearPlacePath(
  place: MapPlace,
  radius: string,
  showModernBorders: boolean,
  sourceRoles: SourceLocationRole[],
  sourceFilters: MapSourceFilters,
  eventFilters: MapEventFilters,
  profileFilters: MapProfileFilters,
  clubFilters: MapClubFilters,
  types: MapEntityLocation["entityType"][],
): string {
  const parameters = new URLSearchParams({
    placeId: mapPlaceReference(place),
    q: place.canonicalName,
    lat: String(place.latitude),
    lng: String(place.longitude),
    radiusKm: radius || "25",
  });
  appendEntityTypes(parameters, types);
  appendSourceRoles(parameters, sourceRoles);
  appendHistoricalContextFromFilters(parameters, sourceFilters);
  appendSourceFilters(parameters, sourceFilters);
  appendEventFilters(parameters, eventFilters);
  appendProfileFilters(parameters, profileFilters);
  appendClubFilters(parameters, clubFilters);
  if (showModernBorders) parameters.set("borders", "modern");
  return `/map?${parameters.toString()}`;
}

function parseEntityTypes(
  value: string | null,
): MapEntityLocation["entityType"][] {
  if (value === "none") return [];
  if (value === null || value === "all") return entityTypes;
  return value
    .split(",")
    .filter((type): type is MapEntityLocation["entityType"] =>
      entityTypes.includes(type as MapEntityLocation["entityType"]),
    )
    .filter((type, index, all) => all.indexOf(type) === index);
}

function parseHiddenProfileIds(value: string | null): string[] {
  if (!value) return [];
  const ids = value
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id && id.length <= 256);
  return ids.length <= 40 && new Set(ids).size === ids.length ? ids : [];
}

function appendEntityTypes(
  parameters: URLSearchParams,
  types: MapEntityLocation["entityType"][],
): void {
  parameters.set(
    "types",
    types.length === 0
      ? "none"
      : types.length === entityTypes.length
      ? "all"
      : types.join(","),
  );
}

function parseSourceRoles(value: string | null): SourceLocationRole[] {
  // A source is primarily native to its find/discovery place. Deliberately
  // keep an explicit empty query value meaningful: clearing both toggles is
  // the inclusive mode that shows both find and holding locations.
  if (value === null) return ["DISCOVERED_AT"];
  if (value === "all") return [];
  return (value ?? "")
    .split(",")
    .filter(
      (role): role is SourceLocationRole =>
        role === "DISCOVERED_AT" || role === "HELD_AT",
    )
    .filter((role, index, all) => all.indexOf(role) === index);
}

function appendSourceRoles(
  parameters: URLSearchParams,
  sourceRoles: SourceLocationRole[],
): void {
  parameters.set(
    "sourceRoles",
    sourceRoles.length ? sourceRoles.join(",") : "all",
  );
}

function appendSourceFilters(
  parameters: URLSearchParams,
  filters: MapSourceFilters,
): void {
  if (filters.periods?.length)
    parameters.set("sourcePeriods", filters.periods.join(","));
  if (filters.types?.length) parameters.set("sourceType", filters.types[0]);
}

function appendEventFilters(
  parameters: URLSearchParams,
  filters: MapEventFilters,
): void {
  if (filters.locationRoles?.length)
    parameters.set("eventRoles", filters.locationRoles.join(","));
  if (filters.periods?.length)
    parameters.set("eventPeriods", filters.periods.join(","));
}

function appendProfileFilters(
  parameters: URLSearchParams,
  filters: MapProfileFilters,
): void {
  if (filters.periods?.length)
    parameters.set("profilePeriods", filters.periods.join(","));
  if (filters.types !== undefined)
    parameters.set(
      "profileTypes",
      filters.types.length ? filters.types.join(",") : "none",
    );
}

function appendClubFilters(
  parameters: URLSearchParams,
  filters: MapClubFilters,
): void {
  if (filters.periods?.length)
    parameters.set("clubPeriods", filters.periods.join(","));
}

function parseEventRoles(
  value: string | null,
): Array<"VENUE" | "HISTORICAL_SITE"> {
  if (value === null || value === "all") return [];
  return value
    .split(",")
    .filter(
      (role): role is "VENUE" | "HISTORICAL_SITE" =>
        role === "VENUE" || role === "HISTORICAL_SITE",
    )
    .filter((role, index, all) => all.indexOf(role) === index);
}

function parseMapPeriods(params: URLSearchParams): string[] {
  const raw =
    params.get("periods") ||
    params.get("period") ||
    ["source", "event", "club", "profile"]
      .flatMap((entityType) => [
        params.get(`${entityType}Periods`),
        params.get(`${entityType}Period`),
      ])
      .filter(Boolean)
      .join(",");
  return raw
    .split(",")
    .filter(Boolean)
    .filter((period, index, all) => all.indexOf(period) === index);
}

function matchesMapEntityPeriods(
  entity: MapEntityLocation,
  periods: readonly string[],
): boolean {
  if (periods.length === 0) return true;

  const entityPeriods =
    entity.entityType === "EVENT"
      ? entity.eventPeriods || []
      : entity.entityType === "SOURCE"
      ? entity.sourcePeriod
        ? [entity.sourcePeriod]
        : []
      : entity.entityType === "CLUB"
      ? entity.clubPeriod
        ? [entity.clubPeriod]
        : []
      : entity.profilePeriod
      ? [entity.profilePeriod]
      : [];

  return entityPeriods.some((period) => periods.includes(period));
}

function matchesMapEntityYears(
  entity: MapEntityLocation,
  from: number | undefined,
  to: number | undefined,
): boolean {
  const range =
    entity.entityType === "SOURCE"
      ? [entity.sourceFrom, entity.sourceTo]
      : entity.entityType === "EVENT"
      ? [entity.eventFrom, entity.eventTo]
      : entity.entityType === "PROFILE"
      ? [entity.profileFrom, entity.profileTo]
      : [];
  return matchesYearRange(range[0], range[1], from, to);
}

/** Undated and open-ended content remains discoverable, matching Map API
 * filtering. This runs before the refreshed request resolves so stale markers
 * that definitively miss the entered range disappear immediately. */
function matchesYearRange(
  itemFrom: number | undefined,
  itemTo: number | undefined,
  filterFrom: number | undefined,
  filterTo: number | undefined,
): boolean {
  if (filterFrom === undefined && filterTo === undefined) return true;
  if (itemFrom === undefined && itemTo === undefined) return true;
  return (
    (itemTo === undefined ||
      filterFrom === undefined ||
      itemTo >= filterFrom) &&
    (filterTo === undefined || itemFrom === undefined || itemFrom <= filterTo)
  );
}

function eventHasEnded(endsAt: string | undefined): boolean {
  if (!endsAt) return false;
  const endedAt = Date.parse(endsAt);
  return Number.isFinite(endedAt) && endedAt < Date.now();
}

function parseProfileTypes(params: URLSearchParams): Array<"USER" | "CLUB"> {
  const raw = params.get("profileTypes") || params.get("profileType");
  if (raw === "none") return [];
  if (!raw) return ["USER", "CLUB"];
  return raw
    .split(",")
    .filter(
      (type): type is "USER" | "CLUB" => type === "USER" || type === "CLUB",
    )
    .filter((type, index, all) => all.indexOf(type) === index);
}

function parseHistoricalYear(value: string | null): HistoricalYearInput {
  const parsed = value === null ? Number.NaN : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed === 0)
    return { year: "", era: "AD" };
  return parsed < 0
    ? { year: String(1 - parsed), era: "BC" }
    : { year: String(parsed), era: "AD" };
}

function toAstronomicalYear(value: HistoricalYearInput): number | undefined {
  if (!value.year || !/^[1-9][0-9]*$/.test(value.year)) return undefined;
  const year = Number(value.year);
  return value.era === "BC" ? 1 - year : year;
}

function appendHistoricalContext(
  parameters: URLSearchParams,
  from: HistoricalYearInput,
  to: HistoricalYearInput,
): void {
  const start = toAstronomicalYear(from);
  const end = toAstronomicalYear(to);
  if (start !== undefined) parameters.set("from", String(start));
  if (end !== undefined) parameters.set("to", String(end));
}

function appendHistoricalContextFromFilters(
  parameters: URLSearchParams,
  filters: MapSourceFilters,
): void {
  if (filters.from !== undefined) parameters.set("from", String(filters.from));
  if (filters.to !== undefined) parameters.set("to", String(filters.to));
}

function searchPlacesWithNameRange(
  query: string,
  signal: AbortSignal | undefined,
  from: HistoricalYearInput,
  to: HistoricalYearInput,
): ReturnType<typeof searchMapPlaces> {
  const start = toAstronomicalYear(from);
  const end = toAstronomicalYear(to);
  return start === undefined && end === undefined
    ? searchMapPlaces(query, signal)
    : searchMapPlaces(query, signal, {
        ...(start !== undefined ? { from: start } : {}),
        ...(end !== undefined ? { to: end } : {}),
      });
}

function distanceKilometres(
  fromLatitude: number,
  fromLongitude: number,
  toLatitude: number,
  toLongitude: number,
): number {
  const radians = (value: number) => (value * Math.PI) / 180;
  const latitudeDelta = radians(toLatitude - fromLatitude);
  const longitudeDelta = radians(toLongitude - fromLongitude);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(fromLatitude)) *
      Math.cos(radians(toLatitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistance(distance: number): string {
  return distance < 1
    ? `${Math.round(distance * 1000)} m away`
    : `${distance.toFixed(distance < 10 ? 1 : 0)} km away`;
}
