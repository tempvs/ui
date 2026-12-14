import React from "react";

import EditableDescriptionField from "../component/EditableDescriptionField";
import EditablePeriodSelectorField from "../component/EditablePeriodSelectorField";
import { SaveStatus } from "../component/EditableFieldRow";
import EditableSelectFieldRow from "../component/EditableSelectFieldRow";
import EditableFieldRow from "../component/EditableFieldRow";
import EditableTextFieldRow from "../component/EditableTextFieldRow";
import AliasHelp from "../component/AliasHelp";
import AliasInput from "../component/AliasInput";
import InlineEditableText from "../component/InlineEditableText";
import { HistoricalYearInput } from "../component/HistoricalRangeFilter";
import EditableHistoricalRangeField from "../component/EditableHistoricalRangeField";
import PlacePickerField, {
  type PrivateLocationPin,
} from "../component/PlacePickerField";
import type { MapPlace } from "../map/mapApi";
import { loadEventRelatedMapContent } from "../map/ownedMapContent";
import { TempvsEvent } from "./eventApi";
import TimeZonePicker from "./TimeZonePicker";
import { formatAppDateTime } from "../i18n/appLocale";
import { formatAlias } from "../util/formatAlias";

export type EventField =
  | "name"
  | "alias"
  | "description"
  | "periods"
  | "kind"
  | "startsAt"
  | "endsAt"
  | "timeZone"
  | "frequency"
  | "interval"
  | "count"
  | "venue"
  | "venueVisibility"
  | "historicalSite";

type Props = {
  event: TempvsEvent;
  editable: boolean;
  statuses: Partial<Record<EventField, SaveStatus>>;
  onChange: (field: EventField, value: string | string[]) => void;
  onBlur: (field: EventField) => void;
  onRangeChange?: (from: HistoricalYearInput, to: HistoricalYearInput) => void;
  onRangeBlur?: () => void;
  onVenueChange?: (place: MapPlace | null) => void;
  privatePin?: PrivateLocationPin | null;
  onPrivatePinChange?: (
    pin: PrivateLocationPin | null,
  ) => void | Promise<boolean>;
  onHistoricalSiteChange?: (place: MapPlace | null) => void;
};

function localDateTimeInput(iso?: string) {
  if (!iso) return "";
  const date = new Date(iso);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function displayDateTime(iso?: string) {
  if (!iso) return "To be announced";
  return formatAppDateTime(iso);
}

/** Event metadata uses the same inline-on-click, save-on-blur fields as clubs. */
export default function EventFieldsPanel({
  event,
  editable,
  statuses,
  onChange,
  onBlur,
  onRangeChange,
  onRangeBlur,
  onVenueChange,
  privatePin,
  onPrivatePinChange,
  onHistoricalSiteChange,
}: Props) {
  const recurrence = event.schedule.recurrence;
  return (
    <section className="club-panel event-info-panel">
      <InlineEditableText
        editable={editable}
        value={event.name}
        readOnlyValue={event.name}
        onChange={(input) => onChange("name", input.target.value)}
        onBlur={() => onBlur("name")}
        status={statuses.name}
        textClassName="event-info-title"
        className="event-info-title-field mb-3"
      />
      {(editable || event.alias) && (
        <EditableTextFieldRow
          label={
            <span className="d-inline-flex align-items-center gap-1">
              Alias <AliasHelp kind="event" />
            </span>
          }
          editable={editable}
          inputAs={AliasInput}
          value={event.alias || ""}
          readOnlyValue={formatAlias(event.alias) || "-"}
          onChange={(input) => onChange("alias", input.target.value)}
          onBlur={() => onBlur("alias")}
          status={statuses.alias}
        />
      )}
      <EditableDescriptionField
        label="Description"
        editable={editable}
        value={event.description || ""}
        readOnlyValue={event.description || "No description."}
        onValueChange={(value) => onChange("description", value)}
        onBlur={() => onBlur("description")}
        status={statuses.description}
        className="mb-2"
        textClassName="event-description"
      />
      <EditablePeriodSelectorField
        label="Periods"
        editable={editable}
        value={event.periods}
        onChange={(periods) => onChange("periods", periods)}
        onBlur={() => onBlur("periods")}
        status={statuses.periods}
      />
      <EditableHistoricalRangeField
        label="Years"
        editable={editable}
        from={{
          year: event.from ? String(event.from.year) : "",
          era: event.from?.era || "AD",
        }}
        to={{
          year: event.to ? String(event.to.year) : "",
          era: event.to?.era || "AD",
        }}
        onFromChange={(from) =>
          onRangeChange?.(from, {
            year: event.to ? String(event.to.year) : "",
            era: event.to?.era || "AD",
          })
        }
        onToChange={(to) =>
          onRangeChange?.(
            {
              year: event.from ? String(event.from.year) : "",
              era: event.from?.era || "AD",
            },
            to,
          )
        }
        onBlur={() => onRangeBlur?.()}
        fieldMaxWidth="13rem"
      />
      <PlacePickerField
        label="Venue"
        editable={editable}
        value={
          event.venuePlaceId
            ? {
                id: event.venuePlaceId,
                canonicalName: event.venuePlaceName || "",
              }
            : null
        }
        readOnlyLabel={event.venuePlaceName}
        onChange={(place) => onVenueChange?.(place)}
        privatePin={privatePin}
        onPrivatePinChange={onPrivatePinChange}
        historicalRange={toMapRange(event.from, event.to)}
        status={statuses.venue}
        loadRelatedMapContent={() => loadEventRelatedMapContent(event)}
        relatedMapScope={{ type: "EVENT", id: event.id }}
      />
      <EditableSelectFieldRow
        label="Venue visibility"
        editable={editable}
        value={event.venueVisibility || "PUBLIC"}
        readOnlyValue={
          event.venueVisibility === "PARTICIPANTS"
            ? "Participants only"
            : "Public"
        }
        options={[
          { value: "PUBLIC", label: "Public" },
          { value: "PARTICIPANTS", label: "Participants only" },
        ]}
        onChange={(input) => onChange("venueVisibility", input.target.value)}
        onBlur={() => onBlur("venueVisibility")}
        status={statuses.venueVisibility}
      />
      <PlacePickerField
        label="Historical site"
        editable={editable}
        value={
          event.historicalSitePlaceId
            ? {
                id: event.historicalSitePlaceId,
                canonicalName: event.historicalSitePlaceName || "",
              }
            : null
        }
        readOnlyLabel={event.historicalSitePlaceName}
        onChange={(place) => onHistoricalSiteChange?.(place)}
        historicalRange={toMapRange(event.from, event.to)}
        status={statuses.historicalSite}
        loadRelatedMapContent={() => loadEventRelatedMapContent(event)}
        relatedMapScope={{ type: "EVENT", id: event.id }}
      />
      <EditableTextFieldRow
        label="Status"
        editable={false}
        readOnlyValue={event.isActive ? "Active" : "Inactive"}
      />
      <EditableSelectFieldRow
        label="Schedule"
        editable={editable}
        value={event.schedule.kind}
        readOnlyValue={
          event.schedule.kind === "RECURRING" ? "Recurring" : "One-time"
        }
        options={[
          { value: "ONE_TIME", label: "One-time" },
          { value: "RECURRING", label: "Recurring" },
        ]}
        onChange={(input) => onChange("kind", input.target.value)}
        onBlur={() => onBlur("kind")}
        status={statuses.kind}
      />
      <EditableTextFieldRow
        label="Starts"
        editable={editable}
        type="datetime-local"
        value={localDateTimeInput(event.schedule.startsAt)}
        readOnlyValue={displayDateTime(event.schedule.startsAt)}
        placeholder="To be announced"
        onChange={(input) => onChange("startsAt", input.target.value)}
        onBlur={() => onBlur("startsAt")}
        status={statuses.startsAt}
      />
      <EditableTextFieldRow
        label="Ends"
        editable={editable}
        type="datetime-local"
        value={localDateTimeInput(event.schedule.endsAt)}
        readOnlyValue={displayDateTime(event.schedule.endsAt)}
        placeholder="To be announced"
        onChange={(input) => onChange("endsAt", input.target.value)}
        onBlur={() => onBlur("endsAt")}
        status={statuses.endsAt}
        errorTitle="Can't be before Starts"
      />
      <EditableFieldRow
        label="Time zone"
        editable={editable}
        readOnlyValue={event.schedule.timeZone}
        status={statuses.timeZone}
        control={
          <TimeZonePicker
            value={event.schedule.timeZone}
            onChange={(value) => onChange("timeZone", value)}
            onCommit={() => onBlur("timeZone")}
          />
        }
      />
      {event.schedule.kind === "RECURRING" && (
        <>
          <EditableSelectFieldRow
            label="Repeats"
            editable={editable}
            value={recurrence?.frequency || "WEEKLY"}
            readOnlyValue={`Every ${recurrence?.interval || 1} ${(recurrence?.frequency || "WEEKLY").toLowerCase()}.`}
            options={["DAILY", "WEEKLY", "MONTHLY"].map((value) => ({
              value,
              label: value[0] + value.slice(1).toLowerCase(),
            }))}
            onChange={(input) => onChange("frequency", input.target.value)}
            onBlur={() => onBlur("frequency")}
            status={statuses.frequency}
          />
          <EditableTextFieldRow
            label="Every"
            editable={editable}
            type="number"
            value={recurrence?.interval || 1}
            readOnlyValue={String(recurrence?.interval || 1)}
            onChange={(input) => onChange("interval", input.target.value)}
            onBlur={() => onBlur("interval")}
            status={statuses.interval}
          />
          <EditableTextFieldRow
            label="Number of dates"
            editable={editable}
            type="number"
            value={recurrence?.count || 1}
            readOnlyValue={String(recurrence?.count || 1)}
            onChange={(input) => onChange("count", input.target.value)}
            onBlur={() => onBlur("count")}
            status={statuses.count}
          />
        </>
      )}
      {event.schedule.kind === "RECURRING" && (
        <p className="text-muted small">
          Repeats at the same local start time. Short months use their last valid day.
        </p>
      )}
      {event.schedule.kind === "RECURRING" &&
        (event.upcomingOccurrences || []).length > 0 && (
          <>
            <h2 className="event-occurrences-heading">Upcoming dates</h2>
            <ul className="event-occurrences">
              {(event.upcomingOccurrences || []).map((occurrence) => (
                <li key={occurrence.id}>
                  <time>{displayDateTime(occurrence.startsAt)}</time>
                </li>
              ))}
            </ul>
          </>
        )}
      {(event.cancelledOccurrences || []).length > 0 && (
        <>
          <h2 className="event-occurrences-heading">Cancelled dates</h2>
          <p className="text-muted small">Attendance history stays linked to these cancelled dates.</p>
          <ul className="event-occurrences">
            {event.cancelledOccurrences?.map(occurrence => (
              <li key={occurrence.id}>
                <time>{displayDateTime(occurrence.startsAt)}</time>
                <span>Cancelled</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function toMapRange(
  from?: { year: number; era: "BC" | "AD" } | null,
  to?: { year: number; era: "BC" | "AD" } | null,
) {
  const astronomical = (value: typeof from) =>
    !value ? undefined : value.era === "BC" ? 1 - value.year : value.year;
  return {
    ...(astronomical(from) !== undefined ? { from: astronomical(from) } : {}),
    ...(astronomical(to) !== undefined ? { to: astronomical(to) } : {}),
  };
}
