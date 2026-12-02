import { getViewer, type Viewer } from "../auth/viewerApi";
import {
  libraryLearningUser,
  observeLibraryResponse,
} from "./onboarding/libraryLearning";

export type ApiResponse<TData = unknown> = {
  ok: boolean;
  status: number;
  data: TData | null;
};

export type LibraryViewer = Viewer | null;

export type LibraryWelcome = {
  adminPanelAvailable?: boolean | null;
  roleRequests?: Array<{
    role: string;
    label: string;
    description: string;
    pending: boolean;
  }> | null;
};

export type LibrarySource = {
  id: string;
  version: number;
  name?: string | null;
  description?: string | null;
  period?: string | null;
  type?: string | null;
  from?: HistoricalYear | null;
  to?: HistoricalYear | null;
  discoveredAtPlaceId?: string | null;
  discoveredAtPlaceName?: string | null;
  heldAtPlaceId?: string | null;
  heldAtPlaceName?: string | null;
  coverImageId?: string | null;
};

export type HistoricalEra = "BC" | "AD";
export type HistoricalYear = { year: number; era: HistoricalEra };

export type LibrarySourceProfile = {
  id: string;
  name?: string | null;
  alias?: string | null;
  period?: string | null;
  avatarUrl?: string | null;
};

export type LibrarySourceImage = {
  id: string;
  url?: string | null;
  thumbnailUrl?: string | null;
  resourceType?: string | null;
  resourceId?: string | null;
  fileName?: string | null;
  description?: string | null;
};

export type LibraryRoleRequest = {
  userId: string;
  profileId: string | null;
  userName?: string | null;
  role: string;
  roleLabel?: string | null;
};

export type LibraryRoleAuditEntry = {
  id: string;
  userId: string;
  actorUserId: string;
  role: string | null;
  previousRole: string | null;
  action: "APPROVED" | "REJECTED" | "ASSIGNED" | "REMOVED";
  occurredAt: string;
};

export type LibraryMember = {
  userId: string;
  email: string | null;
  name: string | null;
  role: "LIBRARY_SCRIBE" | "LIBRARY_ARCHIVARIUS" | "LIBRARY_ADMIN";
};

export type SourceChangeProposal = {
  id: string;
  sourceId: string;
  proposerId: string;
  changes: Partial<Pick<LibrarySource, "name" | "description" | "from" | "to">>;
  previous: Partial<
    Pick<LibrarySource, "name" | "description" | "from" | "to">
  >;
  baseVersion: number;
  status: "PENDING" | "APPLIED" | "REJECTED" | "SUPERSEDED";
  createdAt: string;
};

export type SourceChangesetStatus =
  "PENDING" | "APPROVED" | "APPLIED" | "REJECTED" | "WITHDRAWN" | "SUPERSEDED";

export type SourceChangesetSnapshot = Required<
  Pick<LibrarySource, "name" | "description" | "period" | "type">
> & {
  from: HistoricalYear | null;
  to: HistoricalYear | null;
  discoveredAtPlaceId?: string | null;
  discoveredAtPlaceName?: string | null;
  heldAtPlaceId?: string | null;
  heldAtPlaceName?: string | null;
};

export type SourceProposalTask = {
  id: string;
  text: string;
  blocking: boolean;
  status: "OPEN" | "RESOLVED";
  createdBy: string;
  createdAt: string;
  resolvedBy?: string;
  resolvedAt?: string;
  resolutionOverrideReason?: string;
  reopenedBy?: string;
  reopenedAt?: string;
  reopenOverrideReason?: string;
};

export type SourceChangeset = {
  id: string;
  sourceId: string;
  proposerId: string;
  baseVersion: number;
  kind?: "CREATE" | "UPDATE" | "DELETE";
  status: SourceChangesetStatus;
  base: SourceChangesetSnapshot;
  proposed: SourceChangesetSnapshot;
  imageOperations: SourceImageOperation[];
  version: number;
  createdAt: string;
  updatedAt: string;
  reviewerId?: string | null;
  reviewedAt?: string | null;
  reviewComment?: string | null;
  revision?: number;
  approvals?: Array<{
    userId: string;
    revision: number;
    approvedAt: string;
    comment?: string;
    adminOverride?: boolean;
  }>;
  amendments?: Array<{ userId: string; revision: number; amendedAt: string }>;
  publishedBy?: string;
  publishedAt?: string;
  publicationReason?: string;
  publicationAdminOverride?: boolean;
  tasks?: SourceProposalTask[];
};

export type SourceChangesetDraft = {
  proposed: SourceChangesetSnapshot;
  imageOperations?: SourceImageOperation[];
};

export type SourceImageOperation =
  | { kind: "ADD"; stagedImageId: string; description: string | null }
  | { kind: "REMOVE"; imageId: string }
  | {
      kind: "REPLACE";
      imageId: string;
      stagedImageId: string;
      description: string | null;
    }
  | { kind: "UPDATE_DESCRIPTION"; imageId: string; description: string | null };

/**
 * Image promotion is asynchronous. Build the source's post-approval image
 * list from the review data so navigation can show the approved result before
 * the image worker has copied staged metadata into the public source scope.
 */
export function projectApprovedSourceImages(
  publishedImages: LibrarySourceImage[],
  changeset: Pick<SourceChangeset, "sourceId" | "imageOperations">,
  stagedImages: LibrarySourceImage[],
): LibrarySourceImage[] {
  const images = new Map(
    publishedImages.map((image) => [image.id, { ...image }]),
  );
  const stagedById = new Map(stagedImages.map((image) => [image.id, image]));
  for (const operation of changeset.imageOperations) {
    if (operation.kind === "REMOVE") {
      images.delete(operation.imageId);
      continue;
    }
    if (operation.kind === "UPDATE_DESCRIPTION") {
      const current = images.get(operation.imageId);
      if (current)
        images.set(operation.imageId, {
          ...current,
          description: operation.description,
        });
      continue;
    }
    const staged = stagedById.get(operation.stagedImageId);
    const id =
      operation.kind === "REPLACE"
        ? operation.imageId
        : operation.stagedImageId;
    images.set(id, {
      ...(staged || { id }),
      id,
      description: operation.description,
      // The public source scope is where RefreshingImage polls until the
      // asynchronous promotion makes this record available.
      resourceType: "source",
      resourceId: changeset.sourceId,
    });
  }
  return Array.from(images.values());
}

export type PendingSourceChangeset = {
  source: LibrarySource;
  changeset: SourceChangeset;
};

export type SourceChangeLogEntry = {
  id: string;
  sourceId: string;
  action:
    | "CREATED"
    | "PROPOSAL_APPLIED"
    | "PROPOSAL_REJECTED"
    | "PROPOSAL_SUPERSEDED"
    | "CHANGESET_APPLIED"
    | "CHANGESET_REJECTED"
    | "CHANGESET_WITHDRAWN"
    | "CHANGESET_SUPERSEDED";
  actorId: string;
  proposerId?: string;
  proposalId?: string;
  changesetId?: string;
  addedImageIds?: string[];
  changes: Record<string, { before: unknown; after: unknown }>;
  createdAt: string;
};

type LibraryAdminRoleRequests = {
  roleRequests?: LibraryRoleRequest[] | null;
  nextToken?: string | null;
};

type LibraryRoleAuditPage = {
  entries?: LibraryRoleAuditEntry[] | null;
  nextToken?: string | null;
};

type LibraryAdminMembers = {
  members?: LibraryMember[] | null;
  memberUserIds?: string[] | null;
  nextToken?: string;
};

type LibrarySourcePage = {
  content: LibrarySource[];
  nextToken: string | null;
};

type ImageUploadIntent = {
  image: LibrarySourceImage;
  upload: { method: "PUT"; url: string; headers: Record<string, string> };
};

type ApiErrorPayload = {
  message?: string | null;
};

type FetchJsonOptions = RequestInit;

type SourceSearchParams = {
  periods?: string[];
  signal?: AbortSignal;
  query?: string;
  period?: string | null;
  types?: string[];
  from?: HistoricalYear | null;
  to?: HistoricalYear | null;
  discoveredAtPlaceId?: string;
  discoveredAtPlaceNames?: string[];
  heldAtPlaceId?: string;
  page?: number;
  size?: number;
  nextToken?: string;
};

type SourcePayload = Record<string, unknown>;

async function parseResponse<TData = unknown>(
  response: Response,
): Promise<ApiResponse<TData>> {
  const text = await response.text();
  let data: TData | null = null;

  if (text) {
    try {
      data = JSON.parse(text) as TData;
    } catch (error) {
      data = text as TData;
    }
  }

  return {
    ok: response.ok,
    status: response.status,
    data,
  };
}

async function fetchJson<TData = unknown>(
  url: string,
  options: FetchJsonOptions = {},
): Promise<ApiResponse<TData>> {
  const learningUser = libraryLearningUser();
  const response = await fetch(url, options);
  const result = await parseResponse<TData>(response);
  if (result.ok)
    observeLibraryResponse(
      learningUser,
      url,
      options.method || "GET",
      result.data,
    );
  return result;
}

export function getLibraryViewer(options?: {
  refreshRoles?: boolean;
}): Promise<LibraryViewer> {
  // A source view must never force a Cognito refresh. A forced refresh can
  // fail independently of an otherwise valid opaque session and used to make
  // simply opening a public source appear to log the visitor out.
  return getViewer(options);
}

export function buildSearchQuery(
  query?: string,
  period?: string | null,
  types?: string[],
  from?: HistoricalYear | null,
  to?: HistoricalYear | null,
  discoveredAtPlaceId?: string,
  discoveredAtPlaceNames?: string[],
  heldAtPlaceId?: string,
): string {
  return window.btoa(
    encodeURIComponent(
      JSON.stringify({
        query,
        period,
        types,
        from,
        to,
        discoveredAtPlaceId,
        discoveredAtPlaceNames,
        heldAtPlaceId,
      }),
    ),
  );
}

export function getWelcome() {
  return fetchJson<LibraryWelcome>("/api/library/library");
}

export function updateRoleRequest(role: string, method: string) {
  return fetchJson<LibraryWelcome>(`/api/library/library/role/${role}`, {
    method,
  });
}

export async function findSources({
  query,
  periods,
  signal,
  period,
  types,
  from,
  to,
  discoveredAtPlaceId,
  discoveredAtPlaceNames,
  heldAtPlaceId,
  page = 0,
  size = 40,
  nextToken,
}: SourceSearchParams) {
  if (page !== 0)
    throw new Error("Offset Library pages are no longer supported");
  const encodedQuery = buildSearchQuery(
    query,
    period,
    types,
    from,
    to,
    discoveredAtPlaceId,
    discoveredAtPlaceNames,
    heldAtPlaceId,
  );
  const params = new URLSearchParams({ limit: String(size), q: encodedQuery });
  if (periods?.length) params.set("periods", periods.join(","));
  if (nextToken) params.set("nextToken", nextToken);
  const result = await fetchJson<LibrarySourcePage>(
    `/api/library/source/find?${params}`,
    { signal },
  );
  return {
    ...result,
    data: result.data?.content || [],
    nextToken: result.data?.nextToken || null,
  };
}

export async function createSource(payload: SourcePayload) {
  const learningUser = libraryLearningUser();
  const response = await fetch("/api/library/source", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": newIdempotencyKey(),
    },
    body: JSON.stringify(payload),
  });

  const result = await parseResponse<
    { source: LibrarySource; changeset: SourceChangeset } | ApiErrorPayload
  >(response);
  if (result.ok)
    observeLibraryResponse(
      learningUser,
      "/api/library/source",
      "POST",
      result.data,
    );
  return result;
}

export function getAdminRoleRequests({
  size = 40,
  nextToken,
}: {
  size?: number;
  nextToken?: string;
}) {
  const params = new URLSearchParams({ limit: String(size) });
  if (nextToken) params.set("nextToken", nextToken);
  return fetchJson<LibraryAdminRoleRequests>(
    `/api/library/library/admin?${params}`,
  );
}

export function getAdminRoleAudit({
  size = 40,
  nextToken,
}: {
  size?: number;
  nextToken?: string;
}) {
  const params = new URLSearchParams({ limit: String(size) });
  if (nextToken) params.set("nextToken", nextToken);
  return fetchJson<LibraryRoleAuditPage>(
    `/api/library/library/admin/role-history?${params}`,
  );
}

export function updateAdminRoleRequest(
  role: string,
  userId: string,
  method: string,
) {
  return fetchJson<
    LibraryAdminRoleRequests | { operationId: string; status: string }
  >(`/api/library/library/${role}/${userId}`, { method });
}

export function getAdminMembers(nextToken?: string) {
  const query = new URLSearchParams({ limit: "20" });
  if (nextToken) query.set("nextToken", nextToken);
  return fetchJson<LibraryAdminMembers>(`/api/library/library/admin/users?${query}`);
}

export function setAdminMemberRole(userId: string, role: string | null) {
  return fetchJson<LibraryAdminMembers>(
    `/api/library/library/admin/users/${userId}/role?limit=20`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    },
  );
}

export function getSource(sourceId: string | undefined, signal?: AbortSignal) {
  return fetchJson<LibrarySource>(`/api/library/source/${sourceId}`, {
    signal,
  });
}

/**
 * Shared source lookup broker for map cards and collection summaries. A club
 * wall can mount several embedded maps at once, so batching must happen
 * across callers—not merely within each map card.
 */
const sourceCache = new Map<
  string,
  { source: LibrarySource; expiresAt: number }
>();
const queuedSourceReads = new Map<string, SourceRead>();
const inFlightSourceReads = new Map<string, SourceRead>();
const sourceCacheTtlMs = 2 * 60 * 1000;
const sourceBatchSize = 20;
let sourceFlushScheduled = false;

type SourceRead = {
  waiters: Array<{
    resolve: (source: LibrarySource | null) => void;
    reject: (reason: unknown) => void;
  }>;
};

/** Bounded lookup used by map and collection summaries. The Library API
 * accepts at most 20 IDs per request. */
export async function getSourcesByIds(
  sourceIds: readonly string[],
): Promise<LibrarySource[]> {
  const ids = Array.from(new Set(sourceIds.filter(Boolean)));
  const sources = await Promise.all(ids.map(readSourceBatched));
  return sources.filter((source): source is LibrarySource => Boolean(source));
}

function readSourceBatched(sourceId: string): Promise<LibrarySource | null> {
  const cached = sourceCache.get(sourceId);
  if (cached && cached.expiresAt > Date.now())
    return Promise.resolve(cached.source);
  if (cached) sourceCache.delete(sourceId);
  return new Promise<LibrarySource | null>((resolve, reject) => {
    const existing =
      queuedSourceReads.get(sourceId) || inFlightSourceReads.get(sourceId);
    if (existing) {
      existing.waiters.push({ resolve, reject });
      return;
    }
    queuedSourceReads.set(sourceId, { waiters: [{ resolve, reject }] });
    scheduleSourceFlush();
  });
}

function scheduleSourceFlush() {
  if (sourceFlushScheduled) return;
  sourceFlushScheduled = true;
  queueMicrotask(() => void flushSourceReads());
}

async function flushSourceReads() {
  sourceFlushScheduled = false;
  const entries = Array.from(queuedSourceReads.entries()).slice(
    0,
    sourceBatchSize,
  );
  if (!entries.length) return;
  entries.forEach(([sourceId, read]) => {
    queuedSourceReads.delete(sourceId);
    inFlightSourceReads.set(sourceId, read);
  });
  try {
    const ids = entries.map(([sourceId]) => sourceId);
    const q = window.btoa(JSON.stringify({ ids }));
    const result = await fetchJson<LibrarySource[]>(
      `/api/library/source?q=${encodeURIComponent(q)}`,
    );
    if (!result.ok) throw new Error("Unable to load linked sources");
    const byId = new Map(
      (Array.isArray(result.data) ? result.data : []).map((source) => [
        source.id,
        source,
      ]),
    );
    entries.forEach(([sourceId, read]) => {
      const source = byId.get(sourceId) || null;
      if (source)
        sourceCache.set(sourceId, {
          source,
          expiresAt: Date.now() + sourceCacheTtlMs,
        });
      inFlightSourceReads.delete(sourceId);
      read.waiters.forEach(({ resolve }) => resolve(source));
    });
  } catch (error) {
    entries.forEach(([sourceId, read]) => {
      inFlightSourceReads.delete(sourceId);
      read.waiters.forEach(({ reject }) => reject(error));
    });
  } finally {
    if (queuedSourceReads.size) scheduleSourceFlush();
  }
}

export async function getSourceImages(
  sourceId: string | undefined,
  page?: { nextToken?: string },
): Promise<ApiResponse<LibrarySourceImage[]> & { nextToken?: string }> {
  const images: LibrarySourceImage[] = [];
  const path = `/api/images/source/${encodeURIComponent(String(sourceId))}?limit=${page ? 20 : 100}`;
  let nextToken = page?.nextToken;
  while (true) {
    const result = await fetchJson<{
      content: LibrarySourceImage[];
      nextToken?: string;
    }>(nextToken ? `${path}&nextToken=${encodeURIComponent(nextToken)}` : path);
    if (!result.ok) return { ...result, data: [] };
    images.push(...(result.data?.content || []));
    if (page || !result.data?.nextToken) return { ...result, data: images, nextToken: result.data?.nextToken };
    if (nextToken === result.data.nextToken) throw new Error("The image list did not advance.");
    nextToken = result.data.nextToken;
  }
}

export async function setSourceCover(
  sourceId: string,
  imageId: string,
): Promise<ApiResponse<LibrarySource>> {
  const response = await fetch(
    `/api/library/source/${encodeURIComponent(sourceId)}/cover/${encodeURIComponent(imageId)}`,
    { method: "PATCH" },
  );
  const result = await parseResponse<LibrarySource>(response);
  if (result.ok && result.data) {
    sourceCache.set(result.data.id, {
      source: result.data,
      expiresAt: Date.now() + sourceCacheTtlMs,
    });
  }
  return result;
}

export function getSourceProfiles(sourceId: string | undefined, nextToken?: string) {
  const query = new URLSearchParams({ limit: "20" });
  if (nextToken) query.set("nextToken", nextToken);
  return fetchJson<LibrarySourceProfile[] | { content: LibrarySourceProfile[]; nextToken?: string }>(
    `/api/stash/source/${sourceId}/profiles?${query}`,
  ).then((result) => ({
    ...result,
    data: Array.isArray(result.data) ? result.data : result.data?.content || [],
    nextToken: Array.isArray(result.data) ? undefined : result.data?.nextToken,
  }));
}

export async function patchSourceField(
  sourceId: string | undefined,
  field: string,
  value: unknown,
  version: number,
) {
  const response = await fetch(`/api/library/source/${sourceId}/${field}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      "If-Match": `"${version}"`,
    },
    body: JSON.stringify({ [field]: value }),
  });

  return parseResponse<
    | { source?: LibrarySource; proposal?: SourceChangeProposal }
    | ApiErrorPayload
  >(response);
}

export async function patchSourceRange(
  sourceId: string | undefined,
  range: { from: HistoricalYear | null; to: HistoricalYear | null },
  version: number,
) {
  const response = await fetch(`/api/library/source/${sourceId}/range`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      "If-Match": `"${version}"`,
    },
    body: JSON.stringify(range),
  });
  return parseResponse<
    | { source?: LibrarySource; proposal?: SourceChangeProposal }
    | ApiErrorPayload
  >(response);
}

export function getSourceProposals(sourceId: string | undefined) {
  return fetchJson<{ proposals?: SourceChangeProposal[] | null }>(
    `/api/library/source/${sourceId}/proposals`,
  ).then(
    (result) =>
      ({ ...result, data: result.data?.proposals || [] }) as ApiResponse<
        SourceChangeProposal[]
      >,
  );
}

export function getSourceChangesets(
  sourceId: string | undefined,
  nextToken?: string,
  limit = 40,
) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (nextToken) params.set("nextToken", nextToken);
  return fetchJson<{ content?: SourceChangeset[]; nextToken?: string | null }>(
    `/api/library/source/${sourceId}/changesets?${params}`,
  ).then(
    (result) =>
      ({
        ...result,
        data: {
          content: result.data?.content || [],
          nextToken: result.data?.nextToken || null,
        },
      }) as ApiResponse<{
        content: SourceChangeset[];
        nextToken: string | null;
      }>,
  );
}

export function getSourceChangeset(
  sourceId: string | undefined,
  changesetId: string | undefined,
) {
  return fetchJson<{ source: LibrarySource; changeset: SourceChangeset }>(
    `/api/library/source/${sourceId}/changesets/${changesetId}`,
  );
}

export function createSourceChangeset(
  sourceId: string | undefined,
  draft: SourceChangesetDraft,
  baseVersion: number,
) {
  return fetchJson<
    { source: LibrarySource; changeset: SourceChangeset } | ApiErrorPayload
  >(`/api/library/source/${sourceId}/changesets`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "If-Match": `"${baseVersion}"`,
      "Idempotency-Key": newIdempotencyKey(),
    },
    body: JSON.stringify(draft),
  });
}

export function amendSourceChangeset(
  sourceId: string | undefined,
  changesetId: string,
  draft: SourceChangesetDraft,
  version: number,
) {
  return fetchJson<SourceChangeset | ApiErrorPayload>(
    `/api/library/source/${sourceId}/changesets/${changesetId}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "If-Match": `"${version}"`,
      },
      body: JSON.stringify(draft),
    },
  );
}

export function withdrawSourceChangeset(
  sourceId: string | undefined,
  changesetId: string,
  version: number,
) {
  return fetchJson<SourceChangeset | ApiErrorPayload>(
    `/api/library/source/${sourceId}/changesets/${changesetId}/withdraw`,
    { method: "POST", headers: { "If-Match": `"${version}"` } },
  );
}

export function rebaseSourceChangeset(
  sourceId: string | undefined,
  changesetId: string,
  version: number,
) {
  return fetchJson<SourceChangeset | ApiErrorPayload>(
    `/api/library/source/${sourceId}/changesets/${changesetId}/rebase`,
    { method: "POST", headers: { "If-Match": `"${version}"` } },
  );
}

export function approveSourceChangeset(
  sourceId: string | undefined,
  changesetId: string,
  version: number,
  comment?: string,
) {
  return fetchJson<
    { source: LibrarySource; changeset: SourceChangeset } | ApiErrorPayload
  >(`/api/library/source/${sourceId}/changesets/${changesetId}/approve`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "If-Match": `"${version}"` },
    body: JSON.stringify(comment ? { comment } : {}),
  });
}

export function addSourceProposalTask(
  sourceId: string,
  changesetId: string,
  version: number,
  text: string,
  blocking: boolean,
) {
  return fetchJson<SourceChangeset | ApiErrorPayload>(
    `/api/library/source/${sourceId}/changesets/${changesetId}/tasks`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "If-Match": `"${version}"`,
      },
      body: JSON.stringify({ text, blocking }),
    },
  );
}

export function updateSourceProposalTask(
  sourceId: string,
  changesetId: string,
  taskId: string,
  version: number,
  status: SourceProposalTask["status"],
  adminOverride = false,
  comment?: string,
) {
  return fetchJson<SourceChangeset | ApiErrorPayload>(
    `/api/library/source/${sourceId}/changesets/${changesetId}/tasks/${taskId}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "If-Match": `"${version}"`,
      },
      body: JSON.stringify({
        status,
        ...(adminOverride ? { adminOverride: true, comment } : {}),
      }),
    },
  );
}

export function publishSourceChangeset(
  sourceId: string | undefined,
  changesetId: string,
  version: number,
  comment?: string,
) {
  return fetchJson<
    { source: LibrarySource; changeset: SourceChangeset } | ApiErrorPayload
  >(`/api/library/source/${sourceId}/changesets/${changesetId}/publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "If-Match": `"${version}"` },
    body: JSON.stringify(comment ? { comment } : {}),
  });
}

/** Explicit, audited administrator approval; does not publish the proposal. */
export function overrideApproveSourceChangeset(
  sourceId: string | undefined,
  changesetId: string,
  version: number,
  comment?: string,
) {
  return fetchJson<
    { source: LibrarySource; changeset: SourceChangeset } | ApiErrorPayload
  >(
    `/api/library/source/${sourceId}/changesets/${changesetId}/approve-override`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "If-Match": `"${version}"`,
      },
      body: JSON.stringify(comment ? { comment } : {}),
    },
  );
}

export function rejectSourceChangeset(
  sourceId: string | undefined,
  changesetId: string,
  version: number,
  comment: string,
) {
  return fetchJson<SourceChangeset | ApiErrorPayload>(
    `/api/library/source/${sourceId}/changesets/${changesetId}/reject`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "If-Match": `"${version}"`,
      },
      body: JSON.stringify({ comment }),
    },
  );
}

export function getPendingSourceChangesets({
  query,
  period,
  type,
  nextToken,
  limit = 40,
}: {
  query?: string;
  period?: string;
  type?: string;
  nextToken?: string;
  limit?: number;
}) {
  const params = new URLSearchParams({ limit: String(limit) });
  for (const [key, value] of Object.entries({
    query,
    period,
    type,
    nextToken,
  })) {
    if (value) params.set(key, value);
  }
  return fetchJson<{
    content?: PendingSourceChangeset[];
    nextToken?: string | null;
  }>(`/api/library/library/admin/changesets?${params}`);
}

export function getSourceChangesetImages(
  sourceId: string,
  changesetId: string,
) {
  return fetchJson<{ content?: LibrarySourceImage[] }>(
    `/api/images/source-changeset/${sourceId}/${changesetId}`,
  ).then(
    (result) =>
      ({ ...result, data: result.data?.content || [] }) as ApiResponse<
        LibrarySourceImage[]
      >,
  );
}

export async function uploadSourceChangesetImage(
  sourceId: string,
  changesetId: string,
  imageId: string,
  file: File,
  description: string | null,
): Promise<ApiResponse<LibrarySourceImage | ApiErrorPayload>> {
  const result = await fetchJson<ImageUploadIntent | ApiErrorPayload>(
    `/api/images/source-changeset/${sourceId}/${changesetId}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        imageId,
        fileName: file.name,
        contentType: file.type,
        byteSize: file.size,
        description,
      }),
    },
  );
  if (!result.ok)
    return { ...result, data: result.data as ApiErrorPayload | null };
  const intent = result.data as ImageUploadIntent | null;
  if (!intent?.upload || !intent.image) {
    return {
      ok: false,
      status: 500,
      data: { message: "Invalid staged image upload response" },
    };
  }
  const uploaded = await fetch(intent.upload.url, {
    method: intent.upload.method,
    headers: intent.upload.headers,
    body: file,
  });
  if (!uploaded.ok) {
    return {
      ok: false,
      status: uploaded.status,
      data: { message: "Unable to upload staged image" },
    };
  }
  return { ok: true, status: 201, data: intent.image };
}

export function applySourceProposal(
  sourceId: string | undefined,
  proposalId: string,
) {
  return fetchJson<LibrarySource | ApiErrorPayload>(
    `/api/library/source/${sourceId}/proposals/${proposalId}/apply`,
    { method: "POST" },
  );
}

export function rejectSourceProposal(
  sourceId: string | undefined,
  proposalId: string,
) {
  return fetchJson<SourceChangeProposal | ApiErrorPayload>(
    `/api/library/source/${sourceId}/proposals/${proposalId}/reject`,
    { method: "POST" },
  );
}

export function getSourceChangeLog(sourceId: string | undefined, nextToken?: string) {
  const query = nextToken ? `?${new URLSearchParams({ nextToken })}` : "";
  return fetchJson<{ changes?: SourceChangeLogEntry[] | null; nextToken?: string }>(
    `/api/library/source/${sourceId}/change-log${query}`,
  ).then((result) => ({
    ...result,
    data: result.data?.changes || [],
    nextToken: result.data?.nextToken,
  }));
}

export async function proposeSourceDeletion(
  sourceId: string | undefined,
  version: number,
) {
  const response = await fetch(`/api/library/source/${sourceId}`, {
    method: "DELETE",
    headers: { "If-Match": `"${version}"` },
  });
  return parseResponse<ApiErrorPayload | string>(response);
}

/** @deprecated Use proposeSourceDeletion to make review semantics explicit. */
export const removeSource = proposeSourceDeletion;

export async function uploadSourceImage(
  sourceId: string | undefined,
  file: File,
  description?: string | null,
) {
  return sourceImageIntent(
    `/api/library/source/${sourceId}/images`,
    "POST",
    file,
    description,
  );
}

export async function replaceSourceImage(
  sourceId: string | undefined,
  imageId: string,
  file: File,
  description?: string | null,
) {
  return sourceImageIntent(
    `/api/library/source/${sourceId}/images/${imageId}`,
    "PATCH",
    file,
    description,
  );
}

async function sourceImageIntent(
  url: string,
  method: "POST" | "PATCH",
  file: File,
  description?: string | null,
): Promise<ApiResponse<LibrarySourceImage | ApiErrorPayload>> {
  const result = await fetchJson<ImageUploadIntent | ApiErrorPayload>(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": newIdempotencyKey(),
    },
    body: JSON.stringify({
      fileName: file.name,
      contentType: file.type,
      byteSize: file.size,
      ...(description !== undefined ? { description } : {}),
    }),
  });
  if (!result.ok)
    return { ...result, data: result.data as ApiErrorPayload | null };
  const intent = result.data as ImageUploadIntent | null;
  if (
    !intent?.upload ||
    intent.upload.method !== "PUT" ||
    !intent.upload.url ||
    !intent.upload.headers ||
    !intent.image
  ) {
    throw new Error("Library returned an invalid image upload intent");
  }
  const upload = await fetch(intent.upload.url, {
    method: "PUT",
    headers: intent.upload.headers,
    body: file,
  });
  if (!upload.ok)
    throw new Error(`Image upload failed with status ${upload.status}`);
  return { ...result, data: intent.image };
}

function newIdempotencyKey(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `library-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

export async function deleteSourceImage(
  sourceId: string | undefined,
  imageId: string,
) {
  const response = await fetch(
    `/api/library/source/${sourceId}/images/${imageId}`,
    {
      method: "DELETE",
    },
  );

  return parseResponse<ApiErrorPayload>(response);
}

export async function updateSourceImageDescription(
  sourceId: string | undefined,
  imageId: string,
  description: string,
) {
  const response = await fetch(
    `/api/library/source/${sourceId}/images/${imageId}/description`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ description }),
    },
  );

  return parseResponse<LibrarySourceImage | ApiErrorPayload>(response);
}
