import { Period } from "../util/periods";
import type { ListPage } from "../util/usePagedList";

export type RecurrenceFrequency = "DAILY" | "WEEKLY" | "MONTHLY";

export type EventSchedule = {
  kind: "ONE_TIME" | "RECURRING";
  startsAt?: string;
  endsAt?: string;
  timeZone: string;
  recurrence?: {
    frequency: RecurrenceFrequency;
    interval: number;
    count?: number;
    until?: string;
  };
};

export type EventOccurrence = {
  id: string;
  eventId: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  status: "SCHEDULED" | "CANCELLED" | "COMPLETED";
};

export type EventApplication = {
  id: string;
  eventId: string;
  occurrenceId: string;
  profileId?: string;
  clubId?: string;
  applicantType: "PROFILE" | "CLUB";
  status:
    | "CLUB_PENDING"
    | "PENDING"
    | "APPROVED"
    | "REJECTED"
    | "WITHDRAWN"
    | "COMPLETED";
  attendees: Array<{
    profileId: string;
    response: "ATTENDING" | "TENTATIVE" | "NOT_ATTENDING";
  }>;
};

export type EventImage = {
  id: string;
  url?: string;
  thumbnailUrl?: string;
  description?: string | null;
  status?: string;
};

export type TempvsEvent = {
  id: string;
  alias?: string | null;
  ownerProfileId: string;
  adminProfileIds: string[];
  adminRoles?: Record<string, string>;
  name: string;
  description: string | null;
  periods: Period[];
  autoApproveParticipation: boolean;
  from?: { year: number; era: "BC" | "AD" } | null;
  to?: { year: number; era: "BC" | "AD" } | null;
  venuePlaceId?: string | null;
  venuePlaceName?: string | null;
  venueVisibility?: "PUBLIC" | "PARTICIPANTS";
  historicalSitePlaceId?: string | null;
  historicalSitePlaceName?: string | null;
  schedule: EventSchedule;
  image: null | {
    id: string;
    url: string;
    thumbnailUrl?: string;
    description: string | null;
  };
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  version: number;
  upcomingOccurrences?: EventOccurrence[];
  cancelledOccurrences?: EventOccurrence[];
  applicationOccurrenceId?: string;
};

export type EventDraft = Pick<
  TempvsEvent,
  | "ownerProfileId"
  | "name"
  | "alias"
  | "description"
  | "periods"
  | "autoApproveParticipation"
  | "from"
  | "to"
  | "venuePlaceId"
  | "venuePlaceName"
  | "venueVisibility"
  | "historicalSitePlaceId"
  | "historicalSitePlaceName"
  | "schedule"
>;

type EventList = { content: TempvsEvent[]; nextToken?: string };

function newIdempotencyKey() {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `event-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/events${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  const body = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(
      body?.message || `Event request failed (${response.status})`,
    );
  }
  return body as T;
}

export function listEvents(signal?: AbortSignal) {
  return request<EventList>("", { signal });
}

export function searchEvents({
  query,
  periods,
  from,
  to,
  venuePlaceId,
  historicalSitePlaceId,
  nextToken,
  signal,
}: {
  query: string;
  periods?: string[];
  from?: { year: number; era: "BC" | "AD" } | null;
  to?: { year: number; era: "BC" | "AD" } | null;
  venuePlaceId?: string;
  historicalSitePlaceId?: string;
  nextToken?: string;
  signal?: AbortSignal;
}) {
  const params = new URLSearchParams({ q: query, limit: "20" });
  if (periods?.length) params.set("periods", periods.join(","));
  if (venuePlaceId) params.set("venuePlaceId", venuePlaceId);
  if (historicalSitePlaceId) params.set("historicalSitePlaceId", historicalSitePlaceId);
  if (from) {
    params.set("fromYear", String(from.year));
    params.set("fromEra", from.era);
  }
  if (to) {
    params.set("toYear", String(to.year));
    params.set("toEra", to.era);
  }
  if (nextToken) params.set("nextToken", nextToken);
  return request<EventList>(`?${params}`, { signal });
}

export function getEvent(eventId: string, signal?: AbortSignal) {
  return request<TempvsEvent>(`/${encodeURIComponent(eventId)}`, { signal });
}

export function getRestrictedEventVenue(eventId: string) {
  return request<{
    venuePlaceId: string | null;
    venuePlaceName: string | null;
  }>(`/${encodeURIComponent(eventId)}/venue`);
}

export type PrivateEventPin = {
  latitude: number;
  longitude: number;
  label?: string | null;
};
export function getEventPrivatePin(eventId: string) {
  return request<PrivateEventPin | null>(
    `/${encodeURIComponent(eventId)}/private-pin`,
  );
}
export function saveEventPrivatePin(eventId: string, pin: PrivateEventPin) {
  return request<PrivateEventPin>(
    `/${encodeURIComponent(eventId)}/private-pin`,
    {
      method: "PUT",
      body: JSON.stringify(pin),
    },
  );
}
export function deleteEventPrivatePin(eventId: string) {
  return request<void>(`/${encodeURIComponent(eventId)}/private-pin`, {
    method: "DELETE",
  });
}

export function createEvent(draft: EventDraft) {
  return request<TempvsEvent>("", {
    method: "POST",
    headers: { "Idempotency-Key": newIdempotencyKey() },
    body: JSON.stringify(draft),
  });
}

export function updateEvent(
  eventId: string,
  draft: EventDraft,
  version: number,
) {
  return request<TempvsEvent>(`/${encodeURIComponent(eventId)}`, {
    method: "PUT",
    body: JSON.stringify({ ...draft, version }),
  });
}

export function deleteEvent(eventId: string) {
  return request<void>(`/${encodeURIComponent(eventId)}`, { method: "DELETE" });
}

export function addEventAdmin(
  eventId: string,
  profileId: string,
  role?: string,
) {
  return request<TempvsEvent>(`/${encodeURIComponent(eventId)}/admins`, {
    method: "POST",
    body: JSON.stringify({
      profileId,
      ...(role?.trim() ? { role: role.trim() } : {}),
    }),
  });
}

export function removeEventAdmin(eventId: string, profileId: string) {
  return request<TempvsEvent>(
    `/${encodeURIComponent(eventId)}/admins/${encodeURIComponent(profileId)}`,
    {
      method: "DELETE",
    },
  );
}

export function transferEventOwnership(eventId: string, profileId: string) {
  return request<TempvsEvent>(
    `/${encodeURIComponent(eventId)}/owner/${encodeURIComponent(profileId)}`,
    { method: "PUT" },
  );
}

export async function getEventFollowState(eventId: string, profileId: string) {
  const value = await request<{ following?: boolean }>(
    `/${encodeURIComponent(eventId)}/follow-state?asProfileId=${encodeURIComponent(profileId)}`,
  );
  return value.following === true;
}

export function followEvent(eventId: string, profileId: string) {
  return request<void>(
    `/${encodeURIComponent(eventId)}/followers/${encodeURIComponent(profileId)}`,
    { method: "PUT" },
  );
}

export function unfollowEvent(eventId: string, profileId: string) {
  return request<void>(
    `/${encodeURIComponent(eventId)}/followers/${encodeURIComponent(profileId)}`,
    { method: "DELETE" },
  );
}

export function getFollowedEvents(profileId: string, nextToken?: string) {
  return request<EventList>(
    `/profiles/${encodeURIComponent(profileId)}/followed-events${nextToken ? `?nextToken=${encodeURIComponent(nextToken)}` : ""}`,
  );
}

export function getParticipatingEvents(profileId: string, nextToken?: string) {
  return request<EventList>(
    `/profiles/${encodeURIComponent(profileId)}/participating-events${nextToken ? `?nextToken=${encodeURIComponent(nextToken)}` : ""}`,
  );
}

export async function getEventApplication(
  eventId: string,
  occurrenceId: string,
  profileId: string,
) {
  const value = await request<{ application: EventApplication | null }>(
    `/${encodeURIComponent(eventId)}/application-state?occurrenceId=${encodeURIComponent(occurrenceId)}&asProfileId=${encodeURIComponent(profileId)}`,
  );
  return value.application;
}

export function applyForEvent(
  eventId: string,
  occurrenceId: string,
  profileId: string,
  response: "ATTENDING" | "TENTATIVE" = "TENTATIVE",
  participationType: "INDIVIDUAL" | "CLUB" = "INDIVIDUAL",
  clubId?: string,
) {
  return request<EventApplication>(
    `/${encodeURIComponent(eventId)}/occurrences/${encodeURIComponent(occurrenceId)}/profile-applications`,
    {
      method: "POST",
      body: JSON.stringify({
        profileId,
        response,
        participationType,
        ...(clubId ? { clubId } : {}),
      }),
    },
  );
}

export function cancelEventApplication(
  eventId: string,
  occurrenceId: string,
  profileId: string,
) {
  return request<void>(
    `/${encodeURIComponent(eventId)}/occurrences/${encodeURIComponent(occurrenceId)}/profile-applications/${encodeURIComponent(profileId)}`,
    { method: "DELETE" },
  );
}

function eventPage<T>(path: string, nextToken?: string, signal?: AbortSignal) {
  const query = nextToken ? `?${new URLSearchParams({ nextToken })}` : "";
  return request<ListPage<T>>(`${path}${query}`, { signal });
}

export function getEventFollowers(eventId: string, nextToken?: string, signal?: AbortSignal) {
  return eventPage<string>(`/${encodeURIComponent(eventId)}/followers`, nextToken, signal);
}

export function getEventParticipants(eventId: string, nextToken?: string, signal?: AbortSignal) {
  return eventPage<EventApplication>(`/${encodeURIComponent(eventId)}/participants`, nextToken, signal);
}

export function getEventApplications(eventId: string, nextToken?: string, signal?: AbortSignal) {
  return eventPage<EventApplication>(`/${encodeURIComponent(eventId)}/applications`, nextToken, signal);
}

export function getClubEventParticipationRequests(clubId: string | number, nextToken?: string, signal?: AbortSignal) {
  return eventPage<EventApplication>(`/clubs/${encodeURIComponent(clubId)}/event-participation-requests`, nextToken, signal);
}

export function decideEventApplication(
  eventId: string,
  applicationId: string,
  decision: "approve" | "reject" | "complete",
) {
  return request<EventApplication>(
    `/${encodeURIComponent(eventId)}/applications/${encodeURIComponent(applicationId)}/${decision}`,
    { method: "POST", body: "{}" },
  );
}

export function removeEventClubParticipation(
  eventId: string,
  clubId: string | number,
  mode: "REMOVE_ALL" | "KEEP_PARTICIPANTS",
) {
  return request<{ removed: number }>(
    `/${encodeURIComponent(eventId)}/clubs/${encodeURIComponent(clubId)}/participation-removal`,
    {
      method: "POST",
      body: JSON.stringify({ mode }),
    },
  );
}

export function decideClubApplication(
  eventId: string,
  applicationId: string,
  decision: "approve" | "reject",
  reviewerProfileId: string,
) {
  return request<EventApplication>(
    `/${encodeURIComponent(eventId)}/club-applications/${encodeURIComponent(applicationId)}/${decision}`,
    { method: "POST", body: JSON.stringify({ reviewerProfileId }) },
  );
}

async function imageRequest<T>(path: string, options: RequestInit = {}) {
  const response = await fetch(`/api/images/event/${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const text = await response.text();
  const body = text ? JSON.parse(text) : null;
  if (!response.ok)
    throw new Error(
      body?.message || `Image request failed (${response.status})`,
    );
  return body as T;
}

export async function getEventImages(eventId: string): Promise<EventImage[]> {
  const value = await imageRequest<{ content?: EventImage[] }>(
    `${encodeURIComponent(eventId)}?limit=1`,
  );
  return value.content || [];
}

export async function uploadEventImage(
  eventId: string,
  file: File,
  imageId?: string,
): Promise<EventImage> {
  const intent = await request<{
    image: EventImage;
    upload: { method: string; url: string; headers: Record<string, string> };
  }>(
    `/${encodeURIComponent(eventId)}/image${imageId ? `/${encodeURIComponent(imageId)}` : ""}`,
    {
      method: imageId ? "PATCH" : "POST",
      body: JSON.stringify({
        fileName: file.name,
        contentType: file.type,
        byteSize: file.size,
      }),
    },
  );
  const uploaded = await fetch(intent.upload.url, {
    method: intent.upload.method,
    headers: intent.upload.headers,
    body: file,
  });
  if (!uploaded.ok) throw new Error("The event picture could not be uploaded.");
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const images = await getEventImages(eventId);
    const ready = images.find(
      (image) => image.id === intent.image.id && image.status === "READY",
    );
    if (ready) return ready;
    await new Promise((resolve) => window.setTimeout(resolve, 250));
  }
  throw new Error(
    "The event picture is still processing. Try refreshing shortly.",
  );
}

export function deleteEventImage(eventId: string, imageId: string) {
  return request<void>(`/${encodeURIComponent(eventId)}/image`, {
    method: "DELETE",
    body: JSON.stringify({ imageId }),
  });
}

export function updateEventImageDescription(
  eventId: string,
  imageId: string,
  description: string,
) {
  return request<EventImage>(
    `/${encodeURIComponent(eventId)}/image/description`,
    { method: "PUT", body: JSON.stringify({ imageId, description }) },
  );
}
