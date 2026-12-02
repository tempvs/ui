import {
  EntityImage,
  Id,
  LibrarySourceSummary,
  Stash,
  StashGroup,
  StashItem,
  StashItemMarker,
  StashItemImage,
} from './profileTypes';
import { withUploadPreview } from '../image/uploadPreview';

type JsonRecord = Record<string, unknown>;

type RequestOptions = RequestInit & {
  headers?: HeadersInit;
};

type PageRequest = {
  page?: number;
  size?: number;
};

type CursorPage<T> = {
  content?: T[];
  hasMore?: boolean;
  nextToken?: string;
};

type ImageUploadIntent<T> = {
  image: T;
  upload: {
    url: string;
    method: 'PUT';
    headers: Record<string, string>;
  };
};

type SourceSearchParams = {
  query?: string;
  period?: string | null;
  classifications?: string[];
  types?: string[];
  discoveredAtPlaceId?: string;
  page?: number;
  size?: number;
  nextToken?: string;
};

const stashReadTtlMs = 10_000;
const profileStashReads = new Map<string, { expiresAt: number; request: Promise<Stash> }>();
const groupItemReads = new Map<string, { expiresAt: number; request: Promise<StashItem[]> }>();

function cachedStashRead<T>(
  cache: Map<string, { expiresAt: number; request: Promise<T> }>,
  key: string,
  load: () => Promise<T>,
): Promise<T> {
  const now = Date.now();
  const existing = cache.get(key);
  if (existing && existing.expiresAt > now) return existing.request;
  const request = load();
  const entry = { request, expiresAt: now + stashReadTtlMs };
  cache.set(key, entry);
  request.catch(() => {
    if (cache.get(key) === entry) cache.delete(key);
  });
  return request;
}

function encodeLibraryQuery(payload: JsonRecord) {
  return window.btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
}

async function requestJson<TData = unknown>(url: string, options: RequestOptions = {}): Promise<TData> {
  const headers = options.body instanceof FormData
    ? options.headers
    : { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const response = await fetch(url, {
    ...options,
    headers,
  });

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const error = new Error(`Request failed with status ${response.status}`) as Error & {
      status?: number;
      data?: unknown;
    };
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export async function getProfileStash(profileId: Id) {
  return cachedStashRead(profileStashReads, String(profileId), () => loadProfileStash(profileId));
}

export function getStashGroup(groupId: Id) {
  return requestJson<StashGroup & { profile?: { id?: Id } }>(`/api/stash/group/${groupId}`);
}

export async function getProfileStashPage(profileId: Id, nextToken?: string) {
  const query = new URLSearchParams({ limit: '40' });
  if (nextToken) query.set('nextToken', nextToken);
  return requestJson<Stash & CursorPage<StashGroup>>(
    `/api/stash/group/profile/${profileId}?${query}`,
  );
}

async function loadProfileStash(profileId: Id) {
  let nextToken: string | undefined;
  let result: (Stash & CursorPage<StashGroup>) | undefined;
  const groups: StashGroup[] = [];
  do {
    const page = await getProfileStashPage(profileId, nextToken);
    result ||= page;
    groups.push(...(page.groups || page.content || []));
    nextToken = page.nextToken;
  } while (nextToken);
  return { ...(result || {}), groups } as Stash;
}

export async function getGroupItems(groupId: Id, { page = 0, size = 40 }: PageRequest = {}) {
  if (page > 0) throw new Error('Offset Stash pages are no longer supported');
  return cachedStashRead(groupItemReads, `${groupId}:${size}`, () => loadGroupItems(groupId, size));
}

/** One cursor page for compact lists; full collection views keep getGroupItems. */
export async function getGroupItemsPage(groupId: Id, nextToken?: string): Promise<{ content: StashItem[]; nextToken?: string }> {
  const query = new URLSearchParams({ limit: '9' });
  if (nextToken) query.set('nextToken', nextToken);
  const result = await requestJson<StashItem[] | CursorPage<StashItem>>(`/api/stash/group/${groupId}/item?${query}`);
  return Array.isArray(result) ? { content: result, nextToken: undefined }
    : { content: result.content || [], nextToken: result.nextToken };
}

export async function getGroupItemsByIds(groupIds: readonly Id[]): Promise<Map<string, StashItem[]>> {
  const ids = Array.from(new Set(groupIds.map(String).filter(Boolean)));
  const pages = await Promise.all(ids.slice(0, 40).length ? [requestJson<{ content?: Array<{ groupId: string; items: StashItem[] }> }>(`/api/stash/groups/items?groupIds=${encodeURIComponent(ids.slice(0, 40).join(","))}`)] : []);
  return new Map((pages[0]?.content || []).map((page) => [page.groupId, page.items]));
}

async function loadGroupItems(groupId: Id, size: number) {
  const items: StashItem[] = [];
  let nextToken: string | undefined;
  do {
    const query = new URLSearchParams({ limit: String(size) });
    if (nextToken) query.set('nextToken', nextToken);
    const result = await requestJson<StashItem[] | CursorPage<StashItem>>(
      `/api/stash/group/${groupId}/item?${query}`,
    );
    if (Array.isArray(result)) {
      items.push(...result);
      nextToken = undefined;
    } else {
      items.push(...(result.content || []));
      nextToken = result.nextToken;
    }
  } while (nextToken);
  return items;
}

export function createStashGroup(profileId: Id, payload: JsonRecord) {
  return requestJson<StashGroup>(`/api/stash/group/profile/${profileId}`, {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify(payload),
  }).then((group) => {
    // Navigating away immediately after creation must never reuse the empty
    // profile-stash response that was cached before this collection existed.
    profileStashReads.delete(String(profileId));
    return group;
  });
}

export function updateStashGroupName(groupId: Id, name: string) {
  return requestJson<StashGroup>(`/api/stash/group/${groupId}/name`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export function updateStashGroupDescription(groupId: Id, description: string) {
  return requestJson<StashGroup>(`/api/stash/group/${groupId}/description`, {
    method: 'PATCH',
    body: JSON.stringify({ description }),
  });
}

export function deleteStashGroup(groupId: Id) {
  return requestJson<unknown>(`/api/stash/group/${groupId}`, { method: 'DELETE' });
}

export function createStashItem(groupId: Id, payload: JsonRecord) {
  return requestJson<StashItem>(`/api/stash/group/${groupId}/item`, {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify(payload),
  }).then((item) => {
    // Item lists are cached per group and page size. Clear every cached page
    // so an immediate return to Owned items includes the new item.
    const prefix = `${groupId}:`;
    for (const key of Array.from(groupItemReads.keys())) {
      if (key.startsWith(prefix)) groupItemReads.delete(key);
    }
    return item;
  });
}

export function updateStashItemName(itemId: Id, name: string) {
  return requestJson<StashItem>(`/api/stash/item/${itemId}/name`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export function updateStashItemDescription(itemId: Id, description: string) {
  return requestJson<StashItem>(`/api/stash/item/${itemId}/description`, {
    method: 'PATCH',
    body: JSON.stringify({ description }),
  });
}

export function updateStashItemPeriod(itemId: Id, period: string) {
  return requestJson<StashItem>(`/api/stash/item/${itemId}/period`, {
    method: 'PATCH',
    body: JSON.stringify({ period }),
  });
}

export async function getStashItemImagesPage(itemId: Id, nextToken?: string) {
  const query = new URLSearchParams({ limit: '20' });
  if (nextToken) query.set('nextToken', nextToken);
  const page = await requestJson<{ content?: EntityImage[]; nextToken?: string }>(`/api/images/item/${itemId}?${query}`);
  return { ...page, content: (page.content || []).map((image) => ({
    ...image,
    entityId: image.resourceId || image.entityId || String(itemId),
    belongsTo: image.resourceType || image.belongsTo || 'item',
  })) };
}

export function getStashEntityImages(belongsTo: string, entityIds: Id[], limit = 100) {
  if (!entityIds.length) {
    return Promise.resolve([] as EntityImage[]);
  }

  return Promise.all(entityIds.map(entityId =>
    requestJson<{ content: EntityImage[] }>(
      `/api/images/${encodeURIComponent(belongsTo)}/${entityId}?limit=${limit}`,
    ).then(page => (page.content || []).map(image => ({
      ...image,
      entityId: image.resourceId || image.entityId || String(entityId),
      belongsTo: image.resourceType || image.belongsTo || belongsTo,
    }))),
  )).then(pages => pages.flat());
}

export function uploadStashItemImage(itemId: Id, file: File, description?: string | null) {
  return requestImageUpload<StashItemImage>(`/api/stash/item/${itemId}/images`, 'POST', file, description);
}

export function replaceStashItemImage(itemId: Id, imageId: Id, file: File, description?: string | null) {
  return requestImageUpload<StashItemImage>(`/api/stash/item/${itemId}/images/${imageId}`, 'PATCH', file, description);
}

async function requestImageUpload<T>(url: string, method: 'POST' | 'PATCH', file: File, description?: string | null) {
  const intent = await requestJson<ImageUploadIntent<T>>(url, {
    method,
    body: JSON.stringify({
      fileName: file.name,
      contentType: file.type,
      byteSize: file.size,
      ...(description !== undefined ? { description } : {}),
    }),
  });
  if (
    !intent?.upload
    || intent.upload.method !== 'PUT'
    || typeof intent.upload.url !== 'string'
    || !intent.upload.headers
    || typeof intent.upload.headers !== 'object'
  ) {
    throw new Error('Image API returned an invalid upload intent');
  }
  const response = await fetch(intent.upload.url, {
    method: 'PUT',
    headers: intent.upload.headers,
    body: file,
  });
  if (!response.ok) {
    throw new Error(`Image upload failed with status ${response.status}`);
  }
  return withUploadPreview(intent.image, file);
}

/*
 * Image bytes deliberately bypass API Gateway. The Stash Lambda authorizes the
 * mutation and returns Image API metadata plus a short-lived S3 PUT URL.
 */
export function uploadStashGroupImage(groupId: Id, file: File, description?: string | null) {
  return requestImageUpload<EntityImage>(`/api/stash/group/${groupId}/images`, 'POST', file, description);
}

export function deleteStashItemImage(itemId: Id, imageId: Id) {
  return requestJson<unknown>(`/api/stash/item/${itemId}/images/${imageId}`, {
    method: 'DELETE',
  });
}

export function updateStashItemImageDescription(itemId: Id, imageId: Id, description: string) {
  return requestJson<StashItemImage>(`/api/stash/item/${itemId}/images/${imageId}/description`, {
    method: 'PATCH',
    body: JSON.stringify({ description }),
  });
}

export function deleteStashItem(itemId: Id) {
  return requestJson<unknown>(`/api/stash/item/${itemId}`, { method: 'DELETE' });
}

export function deleteStashGroupImage(groupId: Id) {
  return requestJson<unknown>(`/api/stash/group/${groupId}/images`, {
    method: 'DELETE',
  });
}

export function updateStashGroupImageDescription(groupId: Id, imageId: Id, description: string) {
  return requestJson<EntityImage>(`/api/stash/group/${groupId}/images/${imageId}/description`, {
    method: 'PATCH',
    body: JSON.stringify({ description }),
  });
}

export function searchLibrarySources({ query, period, classifications, types, discoveredAtPlaceId, page = 0, size = 20, nextToken }: SourceSearchParams) {
  if (page !== 0) throw new Error('Offset Library pages are no longer supported');
  const encodedQuery = encodeLibraryQuery({
    query,
    period,
    classifications,
    types,
    discoveredAtPlaceId,
  });
  const params = new URLSearchParams({ limit: String(size), q: encodedQuery });
  if (nextToken) params.set('nextToken', nextToken);
  return requestJson<{ content: LibrarySourceSummary[]; nextToken: string | null }>(`/api/library/source/find?${params}`)
    .then(result => ({ content: result.content || [], nextToken: result.nextToken || null }));
}

export function getLibrarySourcesByIds(ids: Id[]) {
  if (!ids.length) {
    return Promise.resolve([] as LibrarySourceSummary[]);
  }

  const query = encodeURIComponent(encodeLibraryQuery({ ids }));
  return requestJson<LibrarySourceSummary[]>(`/api/library/source?q=${query}`);
}

export function getStashItem(itemId: Id) {
  return requestJson<StashItem>(`/api/stash/item/${itemId}`);
}

export function getStashItemMarkers(groupId: Id, itemIds: Id[]) {
  return requestJson<StashItemMarker[]>(`/api/stash/group/${groupId}/marker?${new URLSearchParams({ itemIds: itemIds.join(",") })}`);
}

export function createStashItemMarker(groupId: Id, payload: StashItemMarker) {
  return requestJson<StashItemMarker>(`/api/stash/group/${groupId}/marker`, {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify(payload),
  });
}

export function updateStashItemMarker(groupId: Id, markerId: Id, payload: StashItemMarker) {
  return requestJson<StashItemMarker>(`/api/stash/group/${groupId}/marker/${markerId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteStashItemMarker(groupId: Id, markerId: Id) {
  return requestJson<unknown>(`/api/stash/group/${groupId}/marker/${markerId}`, {
    method: 'DELETE',
  });
}

export function linkStashItemSource(itemId: Id, sourceId: string) {
  return requestJson<StashItem>(`/api/stash/item/${itemId}/source/${sourceId}`, { method: 'POST' });
}

export function unlinkStashItemSource(itemId: Id, sourceId: string) {
  return requestJson<StashItem>(`/api/stash/item/${itemId}/source/${sourceId}`, { method: 'DELETE' });
}
