import React from "react";
import { useIntl } from "react-intl";

import AliasHelp from "../component/AliasHelp";
import AliasInput from "../component/AliasInput";
import EditableDescriptionField from "../component/EditableDescriptionField";
import EditableSelectFieldRow from "../component/EditableSelectFieldRow";
import { SaveStatus } from "../component/EditableFieldRow";
import EditableTextFieldRow from "../component/EditableTextFieldRow";
import EditableHistoricalRangeField from "../component/EditableHistoricalRangeField";
import PlacePickerField, {
  type PrivateLocationPin,
} from "../component/PlacePickerField";
import type { MapPlace } from "../map/mapApi";
import { loadClubRelatedMapContent } from "../map/ownedMapContent";
import { PERIODS, getPeriodLabel, getPeriodOptionLabel, getPeriodRangeLabel } from "../util/periods";
import { formatAlias } from "../util/formatAlias";
import { Club, ClubDraft } from "./clubApi";

export type ClubField = keyof ClubDraft;

type ClubFieldsPanelProps = {
  club: Club;
  editable: boolean;
  statuses: Partial<Record<ClubField, SaveStatus>>;
  onChange: (field: ClubField, value: ClubDraft[ClubField]) => void;
  onLocationChange: (place: MapPlace | null) => void;
  privatePin?: PrivateLocationPin | null;
  onPrivatePinChange?: (
    pin: PrivateLocationPin | null,
  ) => void | Promise<boolean>;
  onBlur: (field: ClubField) => void;
};

/** Shared inline-edit presentation for Club metadata, using the Profile field controls. */
export default function ClubFieldsPanel({
  club,
  editable,
  statuses,
  onChange,
  onLocationChange,
  privatePin,
  onPrivatePinChange,
  onBlur,
}: ClubFieldsPanelProps) {
  const intl = useIntl();
  return (
    <section className="club-panel">
      <EditableTextFieldRow
        label="Club name"
        editable={editable}
        value={club.name}
        readOnlyValue={club.name}
        onChange={(event) => onChange("name", event.target.value)}
        onBlur={() => onBlur("name")}
        status={statuses.name}
        savingTitle="Saving"
        errorTitle="Save failed"
      />
      <EditableTextFieldRow
        label={
          <span className="d-inline-flex align-items-center gap-1">
            Alias <AliasHelp kind="club" />
          </span>
        }
        editable={editable}
        inputAs={AliasInput}
        value={club.alias || ""}
        readOnlyValue={formatAlias(club.alias) || "-"}
        onChange={(event) => onChange("alias", event.target.value)}
        onBlur={() => onBlur("alias")}
        status={statuses.alias}
        savingTitle="Saving"
        errorTitle="Save failed"
      />
      <EditableDescriptionField
        label="Description"
        editable={editable}
        value={club.description || ""}
        readOnlyValue={club.description || "No description yet."}
        onValueChange={(value) => onChange("description", value)}
        onBlur={() => onBlur("description")}
        status={statuses.description}
        className="mb-2"
        textClassName="club-description club-description-input"
        savingTitle="Saving"
        errorTitle="Save failed"
      />
      <PlacePickerField
        label="Location"
        editable={editable}
        value={
          club.locationPlaceId
            ? { id: club.locationPlaceId, canonicalName: club.location || "" }
            : null
        }
        readOnlyLabel={club.location}
        onChange={onLocationChange}
        privatePin={privatePin}
        onPrivatePinChange={onPrivatePinChange}
        historicalRange={toMapRange(club.from, club.to)}
        status={statuses.location}
        loadRelatedMapContent={() => loadClubRelatedMapContent(club)}
        relatedMapScope={{ type: "CLUB", id: String(club.id) }}
      />
      <EditableTextFieldRow
        label="Contact email"
        editable={editable}
        value={club.contactEmail || ""}
        readOnlyValue={club.contactEmail || "-"}
        type="email"
        onChange={(event) => onChange("contactEmail", event.target.value)}
        onBlur={() => onBlur("contactEmail")}
        status={statuses.contactEmail}
        savingTitle="Saving"
        errorTitle="Save failed"
      />
      <div className="d-flex align-items-end gap-3 flex-wrap mb-2">
        <div>
          <EditableSelectFieldRow
            label="Period"
            editable={editable}
            value={club.period}
            readOnlyValue={getPeriodLabel(intl, club.period)}
            valueTooltip={getPeriodRangeLabel(intl, club.period)}
            options={PERIODS.map((period) => ({
              value: period,
              label: getPeriodOptionLabel(intl, period),
              readOnlyLabel: getPeriodLabel(intl, period),
            }))}
            onChange={(event) => onChange("period", event.target.value)}
            onBlur={() => onBlur("period")}
            status={statuses.period}
            className="mb-0"
            fieldMaxWidth="24rem"
            labelWidth="auto"
            savingTitle="Saving"
            errorTitle="Save failed"
          />
        </div>
        <EditableHistoricalRangeField
          label="Years"
          editable={editable}
          from={{
            year: club.from ? String(club.from.year) : "",
            era: club.from?.era || "AD",
          }}
          to={{
            year: club.to ? String(club.to.year) : "",
            era: club.to?.era || "AD",
          }}
          onFromChange={(from) =>
            onChange(
              "from",
              from.year ? { year: Number(from.year), era: from.era } : null,
            )
          }
          onToChange={(to) =>
            onChange(
              "to",
              to.year ? { year: Number(to.year), era: to.era } : null,
            )
          }
          onBlur={() => onBlur("from")}
          status={statuses.from}
          className="mb-0"
          fieldMaxWidth="13rem"
          labelWidth="auto"
        />
      </div>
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
