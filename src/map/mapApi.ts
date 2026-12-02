export type MapPlaceName = {
  value: string;
  language?: string;
  preferred: boolean;
  validFrom?: number;
  validTo?: number;
  confidence?:
    "IMPORTED" | "CURATED" | "USER_CONTRIBUTED" | "UNVERIFIED" | "DISPUTED";
  provenance?: Array<{ dataset: string; externalId: string; license: string }>;
};

export type MapPlaceHistoricalEvent = {
  description: string;
  validFrom?: number;
  validTo?: number;
};

export type MapHistoricalNameRange = {
  /** Astronomical years used by the Map API. An omitted end stays open. */
  from?: number;
  to?: number;
};

export type MapPlace = {
  id: string;
  /** Stable UUID added lazily when a place is reviewed or edited. */
  publicId?: string;
  /** Optional human-readable URL alias. */
  alias?: string;
  canonicalName: string;
  /** Names are returned by the public Map API so choosing a result does not
   * require a second request before its historical context can be displayed. */
  names?: MapPlaceName[];
  historicalEvents?: MapPlaceHistoricalEvent[];
  latitude: number;
  longitude: number;
  featureType: string;
  confidence?:
    "IMPORTED" | "CURATED" | "USER_CONTRIBUTED" | "UNVERIFIED" | "DISPUTED";
  description?: string;
  proposalNote?: string;
  citationUrl?: string;
  parentPlaceId?: string;
  parentRelation?: {
    parentPlaceId: string;
    relationship: "CONTAINED_IN";
    validFrom?: number;
    validTo?: number;
    confidence?:
      "IMPORTED" | "CURATED" | "USER_CONTRIBUTED" | "UNVERIFIED" | "DISPUTED";
    provenance?: Array<{
      dataset: string;
      externalId: string;
      license: string;
    }>;
  };
  /** Supplemental historical or contested containment evidence. It is kept
   * separate from the single primary hierarchy parent used for navigation. */
  containmentRelations?: Array<{
    parentPlaceId: string;
    relationship: "CONTAINED_IN";
    validFrom?: number;
    validTo?: number;
    confidence?:
      "IMPORTED" | "CURATED" | "USER_CONTRIBUTED" | "UNVERIFIED" | "DISPUTED";
    provenance?: Array<{
      dataset: string;
      externalId: string;
      license: string;
    }>;
  }>;
  periods?: string[];
  selectionReasons?: string[];
  provenance?: Array<{
    dataset: string;
    externalId: string;
    license: string;
  }>;
  /** UI-only label for the particular canonical or historical name that
   * matched the user's current search. */
  matchedName?: string;
};

export type MapEntityLocation = {
  entityType: "PROFILE" | "CLUB" | "EVENT" | "SOURCE";
  entityId: string;
  locationRole:
    | "CURRENT_RESIDENCE"
    | "CLUB_ASSOCIATION"
    | "VENUE"
    | "HISTORICAL_SITE"
    | "DISCOVERED_AT"
    | "HELD_AT";
  label: string;
  placeId: string;
  placeName: string;
  latitude: number;
  longitude: number;
  sourcePeriod?: string;
  sourceType?: string;
  sourceFrom?: number;
  sourceTo?: number;
  eventPeriods?: string[];
  eventFrom?: number;
  eventTo?: number;
  /** ISO instant after which a one-time or bounded recurring event is past. */
  eventEndsAt?: string;
  clubPeriod?: string;
  profilePeriod?: string;
  profileType?: "USER" | "CLUB";
  profileFrom?: number;
  profileTo?: number;
};

export type MapEntityLocationPage = {
  truncated?: boolean;
  items: MapEntityLocation[];
  nextCursor?: string;
  counts?: Partial<Record<MapEntityLocation["entityType"], number>>;
};

export type MapProjection = {
  truncated?: boolean;
  scope: "PROFILE" | "CLUB" | "SOURCE" | "EVENT";
  id: string;
  markers: MapEntityLocation[];
  connections: Array<{
    key: string;
    fromKey: string;
    toKey: string;
    kind:
      | "PROFILE_SOURCE"
      | "PROFILE_CLUB"
      | "SOURCE_LOCATIONS"
      | "EVENT_LOCATIONS";
  }>;
  updatedAt?: string;
};

/** A source's two distinct map meanings. These deliberately do not filter
 * profile, club, or event markers when used in a mixed nearby search. */
export type SourceLocationRole = "DISCOVERED_AT" | "HELD_AT";
export type MapSourceFilters = {
  periods?: string[];
  types?: string[];
  from?: number;
  to?: number;
};
export type MapEventFilters = {
  locationRoles?: Array<"VENUE" | "HISTORICAL_SITE">;
  periods?: string[];
  includePast?: boolean;
  from?: number;
  to?: number;
};
export type MapProfileFilters = {
  periods?: string[];
  types?: Array<"USER" | "CLUB">;
  from?: number;
  to?: number;
};
export type MapClubFilters = {
  periods?: string[];
};

export type MapPlaceProposal = {
  canonicalName: string;
  latitude: number;
  longitude: number;
  featureType: string;
  note: string;
  description?: string;
  citationUrl?: string;
  alias?: string;
  aliases?: string[];
  names?: MapPlaceName[];
  historicalEvents?: MapPlaceHistoricalEvent[];
};

/** Prefer the human URL alias, then the stable UUID. The legacy storage ID
 * remains a safe fallback while the catalogue migrates lazily. */
export function mapPlaceReference(
  place: Pick<MapPlace, "id" | "publicId" | "alias">,
): string {
  return place.alias || place.publicId || place.id;
}

export function mapPlacePath(
  place: Pick<MapPlace, "id" | "publicId" | "alias">,
): string {
  return `/map/place/${encodeURIComponent(mapPlaceReference(place))}`;
}

export type MapPlaceChangeset =
  | ({ kind: "UPDATE" } & MapPlaceProposal)
  | { kind: "DELETE"; note: string }
  | { kind: "MERGE"; note: string; mergeTargetPlaceId: string };

export type MapProposalStatus = "PENDING" | "CHANGES_REQUESTED";
export type MapPlaceProposalRecord = MapPlace & {
  status: MapProposalStatus;
  createdAt?: string;
  updatedAt?: string;
  createdByUserId?: string;
  review?: { reviewerUserId: string; reviewedAt: string; note?: string };
  changeKind?: "CREATE" | "UPDATE" | "DELETE" | "MERGE";
  targetPlaceId?: string;
  baseTargetVersion?: number;
  mergeTargetPlaceId?: string;
};
export type MapPlaceProposalActivity = {
  id: string;
  placeId: string;
  subjectPlaceId?: string;
  kind:
    | "SUBMITTED"
    | "AMENDED"
    | "CHANGES_REQUESTED"
    | "APPROVED"
    | "REJECTED"
    | "MERGED"
    | "COMMENTED";
  actorUserId: string;
  occurredAt: string;
  note?: string;
  globalAdminOverride?: boolean;
  revision?: {
    version: number;
    canonicalName: string;
    names: Array<{ value: string; preferred: boolean }>;
    historicalEvents?: MapPlaceHistoricalEvent[];
    latitude: number;
    longitude: number;
    featureType: string;
    description?: string;
    proposalNote?: string;
    citationUrl?: string;
    parentPlaceId?: string;
    changeKind?: "CREATE" | "UPDATE" | "DELETE" | "MERGE";
    periods?: string[];
    provenance?: Array<{
      dataset: string;
      externalId: string;
      license: string;
    }>;
  };
};

export type MapRole = "MAP_REVIEWER" | "MAP_EDITOR" | "MAP_ADMIN";
export type MapSnapshot = {
  id: string;
  profileId?: string;
  scope?: {
    type: "PERSONAL" | "PROFILE" | "CLUB" | "EVENT" | "SOURCE";
    id?: string;
  };
  title: string;
  reference: {
    placeId?: string;
    placeName?: string;
    latitude: number;
    longitude: number;
    radiusKm: number;
    entityTypes: MapEntityLocation["entityType"][];
    hiddenProfileIds?: string[];
    scope?: {
      type: "USER" | "PROFILE" | "CLUB" | "EVENT" | "SOURCE";
      id: string;
    };
  };
  createdAt: string;
  updatedAt: string;
};

export async function saveMapSnapshot(
  input: Omit<MapSnapshot, "id" | "createdAt" | "updatedAt">,
): Promise<MapSnapshot> {
  const response = await mapFetch("/api/map/snapshots", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error("Unable to save this map view");
  return (await responseJson(response)) as MapSnapshot;
}

async function readMapPage<T>(response: Response) {
  const body = (await responseJson(response)) as { items?: unknown; nextCursor?: unknown } | null;
  return {
    content: Array.isArray(body) ? (body as T[]) : Array.isArray(body?.items) ? (body.items as T[]) : [],
    nextToken: typeof body?.nextCursor === "string" ? body.nextCursor : undefined,
  };
}

export async function listMyMapSnapshots(cursor?: string, signal?: AbortSignal) {
  const query = cursor ? `?${new URLSearchParams({ cursor })}` : "";
  const response = await mapFetch(`/api/map/snapshots/mine${query}`, { signal });
  if (!response.ok) throw new Error("Unable to load saved maps");
  return readMapPage<MapSnapshot>(response);
}

export async function deleteMapSnapshot(id: string): Promise<void> {
  const response = await mapFetch(
    `/api/map/snapshots/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
    },
  );
  if (!response.ok) throw new Error("Unable to delete saved map");
}

export async function renameMapSnapshot(
  id: string,
  title: string,
): Promise<MapSnapshot> {
  const response = await mapFetch(
    `/api/map/snapshots/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    },
  );
  if (!response.ok) throw new Error("Unable to rename saved map");
  return (await responseJson(response)) as MapSnapshot;
}
export type MapRoleRequest = {
  id: string;
  userId: string;
  role: Exclude<MapRole, "MAP_ADMIN">;
  status: "PENDING" | "APPROVED" | "REJECTED" | "WITHDRAWN";
  createdAt: string;
  updatedAt: string;
  note?: string;
  decidedByUserId?: string;
  decisionNote?: string;
};
export type MapRoleRequestPage = {
  items: MapRoleRequest[];
  nextCursor?: string;
};
export type MapRoleMember = {
  userId: string;
  email: string | null;
  name: string | null;
  roles: MapRole[];
};

/** A non-public point awaiting an editor's approval.  Keeping it separate
 * from MapPlace prevents a pending proposal from accidentally being rendered
 * in a public picker or on the map. */
export type PendingMapPlace = MapPlaceProposalRecord & {
  status: "PENDING";
  description?: string;
  names?: Array<{ value: string; preferred: boolean }>;
  createdAt?: string;
  createdByUserId?: string;
};

async function responseJson(response: Response): Promise<unknown> {
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

/** Reads Map's materialized graph; it never fans out to Profile, Club, Stash,
 * or Library in the browser. Empty is valid while a newly-created resource is
 * waiting for its asynchronous projection event. */
export async function getMapProjection(
  scope: MapProjection["scope"],
  id: string,
  signal?: AbortSignal,
): Promise<MapProjection> {
  const response = await mapFetch(
    `/api/map/projections/${scope.toLowerCase()}/${encodeURIComponent(id)}`,
    { signal },
  );
  if (!response.ok) throw new Error("Unable to load map projection");
  return (await responseJson(response)) as MapProjection;
}

export async function getMapProjections(
  scope: MapProjection["scope"],
  ids: string[],
  signal?: AbortSignal,
): Promise<MapProjection[]> {
  const uniqueIds = Array.from(new Set(ids));
  const items: MapProjection[] = [];
  for (let offset = 0; offset < uniqueIds.length; offset += 40) {
    signal?.throwIfAborted();
    const params = new URLSearchParams({
      scope,
      ids: uniqueIds.slice(offset, offset + 40).join(","),
    });
    const response = await mapFetch(`/api/map/projections?${params}`, {
      signal,
    });
    if (!response.ok) throw new Error("Unable to load map projections");
    const body = (await responseJson(response)) as { items?: unknown } | null;
    if (Array.isArray(body?.items))
      items.push(...(body.items as MapProjection[]));
  }
  return items;
}

/** Public approved-place lookup through the same-origin Map API. */
export async function searchMapPlaces(
  query: string,
  signal?: AbortSignal,
  nameRange: MapHistoricalNameRange = {},
): Promise<MapPlace[]> {
  const normalized = query.trim();
  if (normalized.length < 2) return [];
  const response = await mapFetch(
    `/api/map/places/search?${new URLSearchParams({
      q: normalized,
      limit: "20",
      ...(nameRange.from !== undefined ? { from: String(nameRange.from) } : {}),
      ...(nameRange.to !== undefined ? { to: String(nameRange.to) } : {}),
    })}`,
    { signal },
  );
  if (!response.ok) throw new Error("Unable to search places");
  const body = (await responseJson(response)) as {
    items?: unknown;
    nextCursor?: unknown;
  } | null;
  const items = body?.items;
  return Array.isArray(items) ? (items as MapPlace[]) : [];
}

/** Load one canonical place for a stable, shareable map deep link. */
export async function getMapPlace(
  id: string,
  signal?: AbortSignal,
): Promise<MapPlace | null> {
  const response = await mapFetch(`/api/map/places/${encodeURIComponent(id)}`, {
    signal,
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Unable to load this place");
  return (await responseJson(response)) as MapPlace;
}

/**
 * Place coordinates are immutable enough for a short-lived client cache. More
 * importantly, embedded map cards often mount together on a wall: sharing the
 * queue turns their many per-scope lookups into a small number of bounded
 * `/places?ids=…` requests instead of a request burst that can trigger API
 * throttling.
 */
const mapPlaceCache = new Map<string, { place: MapPlace; expiresAt: number }>();
const queuedMapPlaceReads = new Map<string, MapPlaceRead>();
const inFlightMapPlaceReads = new Map<string, MapPlaceRead>();
const mapPlaceCacheTtlMs = 2 * 60 * 1000;
const mapPlaceBatchSize = 100;
let mapPlaceFlushScheduled = false;
let activeMapPlaceBatches = 0;

type MapPlaceRead = {
  batch?: { controller: AbortController; reads: MapPlaceRead[] };
  waiters: Array<{
    resolve: (place: MapPlace | null) => void;
    reject: (reason: unknown) => void;
  }>;
};

export async function getMapPlaces(
  ids: string[],
  signal?: AbortSignal,
): Promise<MapPlace[]> {
  signal?.throwIfAborted();
  const unique = Array.from(new Set(ids));
  if (!unique.length) return [];
  const places = await Promise.all(
    unique.map((id) => readMapPlaceBatched(id, signal)),
  );
  return places.filter((place): place is MapPlace => Boolean(place));
}

/** Batched lookup that preserves each caller-supplied UUID/alias as the key,
 * even when Map returns the legacy storage ID in the place payload. */
export async function getMapPlacesByReference(
  ids: string[],
  signal?: AbortSignal,
): Promise<Map<string, MapPlace>> {
  signal?.throwIfAborted();
  const unique = Array.from(new Set(ids));
  const resolved = await Promise.all(
    unique.map(
      async (id) => [id, await readMapPlaceBatched(id, signal)] as const,
    ),
  );
  signal?.throwIfAborted();
  return new Map(
    resolved.filter((entry): entry is readonly [string, MapPlace] =>
      Boolean(entry[1]),
    ),
  );
}

function readMapPlaceBatched(
  id: string,
  signal?: AbortSignal,
): Promise<MapPlace | null> {
  const cached = mapPlaceCache.get(id);
  if (cached && cached.expiresAt > Date.now()) {
    mapPlaceCache.delete(id);
    mapPlaceCache.set(id, cached);
    return Promise.resolve(cached.place);
  }
  if (cached) mapPlaceCache.delete(id);
  return new Promise<MapPlace | null>((resolve, reject) => {
    let read = queuedMapPlaceReads.get(id) || inFlightMapPlaceReads.get(id);
    if (!read) {
      read = { waiters: [] };
      queuedMapPlaceReads.set(id, read);
      scheduleMapPlaceFlush();
    }
    const current = read;
    const cleanup = () => signal?.removeEventListener("abort", abort);
    const waiter = {
      resolve: (value: MapPlace | null) => {
        cleanup();
        resolve(value);
      },
      reject: (error: unknown) => {
        cleanup();
        reject(error);
      },
    };
    const abort = () => {
      current.waiters = current.waiters.filter((value) => value !== waiter);
      waiter.reject(signal?.reason);
      if (!current.waiters.length) {
        if (queuedMapPlaceReads.get(id) === current)
          queuedMapPlaceReads.delete(id);
        if (inFlightMapPlaceReads.get(id) === current)
          inFlightMapPlaceReads.delete(id);
        if (current.batch?.reads.every((value) => !value.waiters.length))
          current.batch.controller.abort();
      }
    };
    current.waiters.push(waiter);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

function scheduleMapPlaceFlush() {
  if (mapPlaceFlushScheduled) return;
  mapPlaceFlushScheduled = true;
  queueMicrotask(() => void flushMapPlaceReads());
}

async function flushMapPlaceReads() {
  mapPlaceFlushScheduled = false;
  if (activeMapPlaceBatches >= 2) return;
  const entries = Array.from(queuedMapPlaceReads.entries()).slice(
    0,
    mapPlaceBatchSize,
  );
  if (!entries.length) return;
  activeMapPlaceBatches++;
  const batch = {
    controller: new AbortController(),
    reads: entries.map(([, read]) => read),
  };
  entries.forEach(([id, read]) => {
    read.batch = batch;
    queuedMapPlaceReads.delete(id);
    inFlightMapPlaceReads.set(id, read);
  });
  if (queuedMapPlaceReads.size) scheduleMapPlaceFlush();
  try {
    const ids = entries.map(([id]) => id);
    const response = await mapFetch(
      `/api/map/places?ids=${encodeURIComponent(ids.join(","))}`,
      { signal: batch.controller.signal },
    );
    if (!response.ok) throw new Error("Unable to load places");
    const body = (await responseJson(response)) as { items?: unknown } | null;
    const places =
      body && Array.isArray(body.items) ? (body.items as MapPlace[]) : [];
    const byId = new Map(places.map((place) => [place.id, place]));
    // A merged legacy ID resolves to its canonical place through the single
    // place route. Keep the normal path as one batched request, and use this
    // bounded fallback only for IDs absent from that response so old linked
    // sources keep rendering without a catalogue-wide migration.
    const missingIds = ids.filter((id) => !byId.has(id));
    for (let start = 0; start < missingIds.length; start += 10) {
      const resolved = await Promise.all(
        missingIds
          .slice(start, start + 10)
          .map((id) => getMapPlace(id, batch.controller.signal)),
      );
      resolved.forEach((place, index) => {
        const requestedId = missingIds[start + index];
        if (place && requestedId) byId.set(requestedId, place);
      });
    }
    entries.forEach(([id, read]) => {
      const place = byId.get(id) || null;
      if (place && !batch.controller.signal.aborted) {
        for (const [key, value] of mapPlaceCache)
          if (value.expiresAt <= Date.now()) mapPlaceCache.delete(key);
        mapPlaceCache.delete(id);
        mapPlaceCache.set(id, {
          place,
          expiresAt: Date.now() + mapPlaceCacheTtlMs,
        });
        while (mapPlaceCache.size > 500)
          mapPlaceCache.delete(mapPlaceCache.keys().next().value!);
      }
      if (inFlightMapPlaceReads.get(id) === read)
        inFlightMapPlaceReads.delete(id);
      read.waiters.forEach(({ resolve }) => resolve(place));
    });
  } catch (error) {
    entries.forEach(([id, read]) => {
      if (inFlightMapPlaceReads.get(id) === read)
        inFlightMapPlaceReads.delete(id);
      read.waiters.forEach(({ reject }) => reject(error));
    });
  } finally {
    activeMapPlaceBatches--;
    if (queuedMapPlaceReads.size) scheduleMapPlaceFlush();
  }
}

/** Public, append-only record of proposed and approved place changes. */
export async function listMapPlaceHistory(
  id: string,
  cursor?: string,
): Promise<{ items: MapPlaceProposalActivity[]; nextCursor?: string }> {
  const response = await mapFetch(
    `/api/map/places/${encodeURIComponent(id)}/history?${new URLSearchParams({
      limit: "30",
      ...(cursor ? { cursor } : {}),
    })}`,
  );
  if (!response.ok) throw new Error("Unable to load this place's edit history");
  const body = (await responseJson(response)) as {
    items?: unknown;
    nextCursor?: unknown;
  } | null;
  return {
    items: Array.isArray(body?.items)
      ? (body?.items as MapPlaceProposalActivity[])
      : [],
    ...(typeof body?.nextCursor === "string"
      ? { nextCursor: body.nextCursor }
      : {}),
  };
}

/** Direct children are deliberately separate from radius discovery: hierarchy
 * navigation never pretends a point has a geographic boundary. */
export async function listMapPlaceChildren(
  placeId: string,
  signal?: AbortSignal,
  cursor?: string,
): Promise<{ items: MapPlace[]; nextCursor?: string }> {
  const response = await mapFetch(
    `/api/map/places/${encodeURIComponent(placeId)}/children?${new URLSearchParams(
      {
        limit: "50",
        ...(cursor ? { cursor } : {}),
      },
    )}`,
    { signal },
  );
  if (response.status === 404) return { items: [] };
  if (!response.ok) throw new Error("Unable to load child places");
  const body = (await responseJson(response)) as {
    items?: unknown;
    nextCursor?: unknown;
  } | null;
  const nextCursor =
    body && typeof body.nextCursor === "string" ? body.nextCursor : undefined;
  return {
    items: Array.isArray(body?.items) ? (body?.items as MapPlace[]) : [],
    ...(nextCursor ? { nextCursor } : {}),
  };
}

/** Public assignments at an exact canonical place. This is intentionally
 * separate from radius discovery so a place page never includes neighbours. */
export async function listMapPlaceEntities(
  placeId: string,
  types: MapEntityLocation["entityType"][] = [],
  roles: MapEntityLocation["locationRole"][] = [],
  signal?: AbortSignal,
  cursor?: string,
  includeCounts = !cursor,
): Promise<MapEntityLocationPage> {
  const response = await mapFetch(
    `/api/map/places/${encodeURIComponent(placeId)}/entities?${new URLSearchParams(
      {
        limit: "100",
        includeCounts: String(includeCounts),
        ...(types.length ? { types: types.join(",") } : {}),
        ...(roles.length ? { roles: roles.join(",") } : {}),
        ...(cursor ? { cursor } : {}),
      },
    )}`,
    { signal },
  );
  if (response.status === 404) return { items: [] };
  if (!response.ok) throw new Error("Unable to load content at this place");
  const body = (await responseJson(response)) as {
    items?: unknown;
    nextCursor?: unknown;
    counts?: unknown;
  } | null;
  const items = body?.items;
  return {
    items: Array.isArray(items) ? (items as MapEntityLocation[]) : [],
    ...(typeof body?.nextCursor === "string"
      ? { nextCursor: body.nextCursor }
      : {}),
    ...(body?.counts && typeof body.counts === "object"
      ? {
          counts: body.counts as Partial<
            Record<MapEntityLocation["entityType"], number>
          >,
        }
      : {}),
  };
}

export async function getMapPlaceEntityCounts(
  placeId: string,
  types: MapEntityLocation["entityType"][] = [],
  roles: MapEntityLocation["locationRole"][] = [],
  signal?: AbortSignal,
): Promise<NonNullable<MapEntityLocationPage["counts"]>> {
  const params = new URLSearchParams({
    countsOnly: "true",
    ...(types.length ? { types: types.join(",") } : {}),
    ...(roles.length ? { roles: roles.join(",") } : {}),
  });
  const response = await mapFetch(
    `/api/map/places/${encodeURIComponent(placeId)}/entities?${params}`,
    { signal },
  );
  if (!response.ok) throw new Error("Unable to load content counts");
  const body = (await responseJson(response)) as {
    counts?: MapEntityLocationPage["counts"];
  } | null;
  if (!body?.counts || typeof body.counts !== "object")
    throw new Error("Content counts are unavailable");
  return body.counts;
}

/** Public duplicate check for a prospective point. It never exposes pending
 * proposals: only approved canonical places are returned. */
export async function findLikelyDuplicateMapPlaces(
  canonicalName: string,
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<MapPlace[]> {
  const response = await mapFetch(
    `/api/map/places/duplicates?${new URLSearchParams({
      name: canonicalName,
      latitude: String(latitude),
      longitude: String(longitude),
    })}`,
    { signal },
  );
  if (!response.ok) throw new Error("Unable to check for similar places");
  const body = (await responseJson(response)) as {
    items?: unknown;
    nextCursor?: unknown;
  } | null;
  const items = body?.items;
  return Array.isArray(items) ? (items as MapPlace[]) : [];
}

/** Submit a point proposal. The Map API deliberately keeps it pending until
 * an editor reviews it, so it never leaks into public place search. */
export async function proposeMapPlace(
  proposal: MapPlaceProposal,
): Promise<MapPlaceProposalRecord> {
  const response = await mapFetch("/api/map/places/proposals", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(proposal),
  });
  if (response.status === 401) throw new Error("Sign in to propose a place");
  if (!response.ok) throw new Error("Unable to submit this place proposal");
  return (await responseJson(response)) as MapPlaceProposalRecord;
}

/** Every approved-place mutation is submitted as a private Map changeset and
 * cannot affect public geography until a Map editor reviews it. */
export async function proposeMapPlaceChangeset(
  placeId: string,
  changeset: MapPlaceChangeset,
): Promise<MapPlaceProposalRecord> {
  const response = await mapFetch(
    `/api/map/places/${encodeURIComponent(placeId)}/changesets`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changeset),
    },
  );
  if (response.status === 401)
    throw new Error("Sign in with a Map reviewer role to submit changes");
  if (response.status === 403)
    throw new Error("A Map reviewer role is required to submit changes");
  if (!response.ok) throw new Error("Unable to submit this place changeset");
  return (await responseJson(response)) as MapPlaceProposalRecord;
}

export async function requestMapRole(
  role: MapRoleRequest["role"],
  note?: string,
): Promise<MapRoleRequest> {
  const response = await mapFetch("/api/map/roles/requests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      role,
      ...(note?.trim() ? { note: note.trim() } : {}),
    }),
  });
  if (response.status === 401) throw new Error("Sign in to request a Map role");
  if (response.status === 409)
    throw new Error("You already have an active request for this Map role.");
  if (!response.ok) throw new Error("Unable to request this Map role");
  return (await responseJson(response)) as MapRoleRequest;
}

export async function listMyMapRoleRequests(cursor?: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ limit: "20" });
  if (cursor) query.set("cursor", cursor);
  const response = await mapFetch(`/api/map/roles/requests/mine?${query}`, { signal });
  if (response.status === 401) throw new Error("Sign in to view Map role requests");
  if (!response.ok) throw new Error("Unable to load Map role requests");
  return readMapPage<MapRoleRequest>(response);
}

export async function withdrawMapRoleRequest(
  id: string,
): Promise<MapRoleRequest> {
  const response = await mapFetch(
    `/api/map/roles/requests/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
  if (response.status === 409)
    throw new Error("This Map role request is already closed.");
  if (!response.ok) throw new Error("Unable to withdraw this Map role request");
  return (await responseJson(response)) as MapRoleRequest;
}

export async function listPendingMapRoleRequests(
  cursor?: string,
): Promise<MapRoleRequestPage> {
  const response = await mapFetch(
    `/api/map/admin/roles/requests?${new URLSearchParams({
      limit: "20",
      ...(cursor ? { cursor } : {}),
    })}`,
  );
  if (response.status === 401 || response.status === 403)
    throw new Error("Map admin access is required");
  if (!response.ok) throw new Error("Unable to load Map role requests");
  const body = (await responseJson(response)) as {
    items?: unknown;
    nextCursor?: unknown;
  } | null;
  return {
    items: Array.isArray(body?.items) ? (body?.items as MapRoleRequest[]) : [],
    ...(typeof body?.nextCursor === "string"
      ? { nextCursor: body.nextCursor }
      : {}),
  };
}

async function decideMapRoleRequest(
  id: string,
  decision: "approve" | "reject",
  note?: string,
): Promise<MapRoleRequest> {
  const response = await mapFetch(
    `/api/map/admin/roles/requests/${encodeURIComponent(id)}/${decision}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(note?.trim() ? { note: note.trim() } : {}),
    },
  );
  if (!response.ok)
    throw new Error(`Unable to ${decision} this Map role request`);
  return (await responseJson(response)) as MapRoleRequest;
}

export function approveMapRoleRequest(id: string, note?: string) {
  return decideMapRoleRequest(id, "approve", note);
}

export function rejectMapRoleRequest(id: string, note?: string) {
  return decideMapRoleRequest(id, "reject", note);
}

export async function listMapRoleMembers(cursor?: string) {
  const query = new URLSearchParams({ limit: "20" });
  if (cursor) query.set("cursor", cursor);
  const response = await mapFetch(`/api/map/admin/roles/members?${query}`);
  if (!response.ok) throw new Error("Unable to load Map members");
  return readMapPage<MapRoleMember>(response);
}

export async function addMapMemberRole(
  userId: string,
  role: MapRole,
): Promise<void> {
  const response = await mapFetch(
    `/api/map/admin/roles/members/${encodeURIComponent(userId)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    },
  );
  if (!response.ok) throw new Error("Unable to assign this Map role");
}

/** MAP_ADMIN remains provisioned outside the Map application. */
export async function removeMapMemberRole(
  userId: string,
  role: MapRole,
): Promise<void> {
  const response = await mapFetch(
    `/api/map/admin/roles/members/${encodeURIComponent(userId)}/roles/${encodeURIComponent(role)}`,
    { method: "DELETE" },
  );
  if (!response.ok) throw new Error("Unable to remove this Map role");
}

/** Private, author-scoped active proposals. Pending names and coordinates are
 * never returned from public place endpoints. */
export async function listMyMapPlaceProposals(cursor?: string, signal?: AbortSignal, id?: string) {
  const query = new URLSearchParams({ limit: "20" });
  if (cursor) query.set("cursor", cursor);
  if (id) query.set("id", id);
  const response = await mapFetch(`/api/map/proposals/mine?${query}`, { signal });
  if (response.status === 401) throw new Error("Sign in to view proposals");
  if (!response.ok) throw new Error("Unable to load your place proposals");
  return readMapPage<MapPlaceProposalRecord>(response);
}

export async function amendMapPlaceProposal(
  id: string,
  proposal: MapPlaceProposal,
): Promise<MapPlaceProposalRecord> {
  const response = await mapFetch(
    `/api/map/proposals/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(proposal),
    },
  );
  if (response.status === 409)
    throw new Error(
      "This proposal was already reviewed; refresh and try again.",
    );
  if (!response.ok) throw new Error("Unable to amend this place proposal");
  return (await responseJson(response)) as MapPlaceProposalRecord;
}

export async function listMapPlaceProposalActivity(id: string, cursor?: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ limit: "50" });
  if (cursor) query.set("cursor", cursor);
  const response = await mapFetch(`/api/map/proposals/${encodeURIComponent(id)}/activity?${query}`, { signal });
  if (!response.ok) throw new Error("Unable to load proposal discussion");
  return readMapPage<MapPlaceProposalActivity>(response);
}

export async function commentOnMapPlaceProposal(
  id: string,
  comment: string,
): Promise<MapPlaceProposalActivity> {
  const response = await mapFetch(
    `/api/map/proposals/${encodeURIComponent(id)}/comments`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ comment }),
    },
  );
  if (!response.ok) throw new Error("Unable to add this proposal comment");
  return (await responseJson(response)) as MapPlaceProposalActivity;
}

export type PendingMapPlacePage = {
  items: PendingMapPlace[];
  nextCursor?: string;
};

export async function listPendingMapPlaces(
  cursor?: string,
  targetPlaceId?: string,
): Promise<PendingMapPlacePage> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  if (targetPlaceId) params.set("targetPlaceId", targetPlaceId);
  const query = params.size ? `?${params}` : "";
  const response = await mapFetch(`/api/map/admin/places/proposals${query}`);
  if (response.status === 401 || response.status === 403)
    throw new Error("Map editor access is required");
  if (!response.ok) throw new Error("Unable to load pending place proposals");
  const body = (await responseJson(response)) as {
    items?: unknown;
    nextCursor?: unknown;
  } | null;
  const items = body?.items;
  return {
    items: Array.isArray(items) ? (items as PendingMapPlace[]) : [],
    ...(typeof body?.nextCursor === "string"
      ? { nextCursor: body.nextCursor }
      : {}),
  };
}

export async function approveMapPlace(
  id: string,
  note?: string,
): Promise<void> {
  const response = await mapFetch(
    `/api/map/admin/places/${encodeURIComponent(id)}/approve`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(note?.trim() ? { note: note.trim() } : {}),
    },
  );
  if (!response.ok) throw new Error("Unable to approve this place proposal");
}

export async function rejectMapPlace(id: string, note?: string): Promise<void> {
  const response = await mapFetch(
    `/api/map/admin/places/${encodeURIComponent(id)}/reject`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(note?.trim() ? { note: note.trim() } : {}),
    },
  );
  if (!response.ok) throw new Error("Unable to reject this place proposal");
}

/** Return a pending proposal to its author. This removes it from the reviewer
 * queue until the author explicitly amends and resubmits it. */
export async function requestMapPlaceChanges(
  id: string,
  note?: string,
): Promise<void> {
  const response = await mapFetch(
    `/api/map/admin/places/${encodeURIComponent(id)}/request-changes`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(note?.trim() ? { note: note.trim() } : {}),
    },
  );
  if (!response.ok) throw new Error("Unable to request changes to this place");
}

/** Retain a duplicate proposal for audit, linked to the approved canonical
 * place selected by the editor. The pending point is never made public. */
export async function mergeMapPlace(
  id: string,
  targetPlaceId: string,
  note?: string,
): Promise<void> {
  const response = await mapFetch(
    `/api/map/admin/places/${encodeURIComponent(id)}/merge`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetPlaceId,
        ...(note?.trim() ? { note: note.trim() } : {}),
      }),
    },
  );
  if (!response.ok) throw new Error("Unable to merge this place proposal");
}

/** Public bounded-radius lookup through the same-origin Map API. */
export async function nearbyMapPlaces(
  latitude: number,
  longitude: number,
  radiusKm: number,
  signal?: AbortSignal,
): Promise<MapPlace[]> {
  const response = await mapFetch(
    `/api/map/places/search?${new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      radiusKm: String(radiusKm),
      limit: "50",
    })}`,
    { signal },
  );
  if (!response.ok) throw new Error("Unable to find nearby places");
  const body = (await responseJson(response)) as { items?: unknown } | null;
  return Array.isArray(body?.items) ? (body?.items as MapPlace[]) : [];
}

/** Public, denormalized entity markers near a point. Map owns this read model
 * so discovery never fans out to four service APIs. */
export async function nearbyMapEntities(
  latitude: number,
  longitude: number,
  radiusKm: number,
  types: MapEntityLocation["entityType"][] = [],
  query?: string,
  signal?: AbortSignal,
  sourceRoles: SourceLocationRole[] = [],
  sourceFilters: MapSourceFilters = {},
  eventFilters: MapEventFilters = {},
  parentPlaceId?: string,
  profileFilters: MapProfileFilters = {},
  clubFilters: MapClubFilters = {},
): Promise<MapEntityLocation[]> {
  return (
    await nearbyMapEntitiesPage(
      latitude,
      longitude,
      radiusKm,
      types,
      query,
      signal,
      sourceRoles,
      sourceFilters,
      eventFilters,
      parentPlaceId,
      undefined,
      profileFilters,
      clubFilters,
    )
  ).items;
}

/** A bounded continuation over the compact map-marker projection. */
export async function nearbyMapEntitiesPage(
  latitude: number,
  longitude: number,
  radiusKm: number,
  types: MapEntityLocation["entityType"][] = [],
  query?: string,
  signal?: AbortSignal,
  sourceRoles: SourceLocationRole[] = [],
  sourceFilters: MapSourceFilters = {},
  eventFilters: MapEventFilters = {},
  parentPlaceId?: string,
  cursor?: string,
  profileFilters: MapProfileFilters = {},
  clubFilters: MapClubFilters = {},
): Promise<MapEntityLocationPage> {
  const response = await mapFetch(
    `/api/map/entities?${new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      radiusKm: String(radiusKm),
      limit: "100",
      ...(types.length ? { types: types.join(",") } : {}),
      ...(query?.trim() ? { search: query.trim() } : {}),
      ...(sourceRoles.length ? { sourceRoles: sourceRoles.join(",") } : {}),
      ...(sourceFilters.periods?.length
        ? { sourcePeriods: sourceFilters.periods.join(",") }
        : {}),
      ...(sourceFilters.types?.length
        ? { sourceTypes: sourceFilters.types.join(",") }
        : {}),
      ...(sourceFilters.from !== undefined
        ? { sourceFrom: String(sourceFilters.from) }
        : {}),
      ...(sourceFilters.to !== undefined
        ? { sourceTo: String(sourceFilters.to) }
        : {}),
      ...(eventFilters.periods?.length
        ? { eventPeriods: eventFilters.periods.join(",") }
        : {}),
      ...(eventFilters.locationRoles?.length
        ? { eventRoles: eventFilters.locationRoles.join(",") }
        : {}),
      ...(eventFilters.includePast ? { includePastEvents: "true" } : {}),
      ...(eventFilters.from !== undefined
        ? { eventFrom: String(eventFilters.from) }
        : {}),
      ...(eventFilters.to !== undefined
        ? { eventTo: String(eventFilters.to) }
        : {}),
      ...(profileFilters.periods?.length
        ? { profilePeriods: profileFilters.periods.join(",") }
        : {}),
      ...(profileFilters.types !== undefined
        ? {
            profileTypes: profileFilters.types.length
              ? profileFilters.types.join(",")
              : "none",
          }
        : {}),
      ...(profileFilters.from !== undefined
        ? { profileFrom: String(profileFilters.from) }
        : {}),
      ...(profileFilters.to !== undefined
        ? { profileTo: String(profileFilters.to) }
        : {}),
      ...(clubFilters.periods?.length
        ? { clubPeriods: clubFilters.periods.join(",") }
        : {}),
      ...(parentPlaceId ? { parentPlaceId } : {}),
      ...(cursor ? { cursor } : {}),
    })}`,
    { signal },
  );
  if (!response.ok) throw new Error("Unable to find nearby content");
  const body = (await responseJson(response)) as {
    items?: unknown;
    nextCursor?: unknown;
    truncated?: unknown;
  } | null;
  const nextCursor =
    body && typeof body.nextCursor === "string" ? body.nextCursor : undefined;
  return {
    items: Array.isArray(body?.items)
      ? (body?.items as MapEntityLocation[])
      : [],
    ...(nextCursor ? { nextCursor } : {}),
    ...(body?.truncated === true ? { truncated: true } : {}),
  };
}

function mapFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const path = input.split("?", 1)[0];
  const publicRead =
    (init.method ?? "GET") === "GET" &&
    /^\/api\/map(?:\/places(?:\/[^/]+(?:\/(?:children|history|entities))?)?|\/entities)$/.test(
      path,
    );
  if (!publicRead || init.cache === "no-store") return fetch(input, init);
  const headers = new Headers(init.headers);
  headers.delete("Authorization");
  headers.delete("Cookie");
  return fetch(input.replace("/api/map", "/api/public/map"), {
    ...init,
    headers,
    credentials: "omit",
  });
}
