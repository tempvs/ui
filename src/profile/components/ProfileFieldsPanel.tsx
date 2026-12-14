import React, { useEffect, useRef, useState } from "react";
import { Overlay, Popover } from "react-bootstrap";
import { useIntl } from "react-intl";

import AliasHelp from "../../component/AliasHelp";
import AliasInput from "../../component/AliasInput";
import EditableSelectFieldRow from "../../component/EditableSelectFieldRow";
import EditableTextFieldRow from "../../component/EditableTextFieldRow";
import { formatHistoricalRange } from "../../component/HistoricalRangeFilter";
import PlacePickerField, {
  type PrivateLocationPin,
} from "../../component/PlacePickerField";
import { SaveStatus } from "../../component/EditableFieldRow";
import { MessageFormatter, Profile, ProfileField } from "../profileTypes";
import { loadProfileRelatedMapContent } from "../../map/ownedMapContent";
import { formatAlias } from "../../util/formatAlias";
import { getPeriodRangeLabel } from "../../util/periods";
import ClubLocationInheritanceButton from "./ClubLocationInheritanceButton";
import type { Club } from "../../club/clubApi";

type ProfileFieldsState = {
  firstName?: string | null;
  lastName?: string | null;
  nickName?: string | null;
  profileEmail?: string | null;
  locationPlaceId?: string | null;
  location?: string | null;
  alias?: string | null;
  period?: string | null;
  fieldStatuses?: Record<string, SaveStatus>;
};

type ProfileFieldsPanelProps = {
  type?: string | null;
  state: ProfileFieldsState;
  periods: string[];
  t: MessageFormatter;
  getPeriodLabel: (period?: string | null) => string;
  getPeriodOptionLabel: (period?: string | null) => string;
  editable: boolean;
  onInputChange: (event: { target: { name: string; value: string } }) => void;
  onFieldBlur: (field: ProfileField) => void;
  onLocationChange: (
    place: { id: string; canonicalName: string; matchedName?: string } | null,
  ) => void;
  privatePin?: PrivateLocationPin | null;
  onPrivatePinChange?: (
    pin: PrivateLocationPin | null,
  ) => void | Promise<boolean>;
  rangeControl?: React.ReactNode;
  relatedMapProfile?: Profile;
  onInheritClubLocation?: (club: Club) => void;
  onInheritClubYears?: (club: Club) => void;
};

export default function ProfileFieldsPanel({
  type,
  state,
  periods,
  t,
  getPeriodLabel,
  getPeriodOptionLabel,
  editable,
  onInputChange,
  onFieldBlur,
  onLocationChange,
  privatePin,
  onPrivatePinChange,
  rangeControl,
  relatedMapProfile,
  onInheritClubLocation,
  onInheritClubYears,
}: ProfileFieldsPanelProps) {
  const intl = useIntl();
  const isClubProfile = type === "CLUB";
  const aliasAnchorRef = useRef<HTMLDivElement>(null);
  const [showAliasRules, setShowAliasRules] = useState(false);
  const aliasIsMalformed = Boolean(
    state.alias &&
    (!/^[a-z][a-z0-9-]{2,39}$/.test(state.alias) ||
      /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(state.alias)),
  );

  useEffect(() => {
    if (state.fieldStatuses?.alias === "error" && aliasIsMalformed) {
      setShowAliasRules(true);
    }
  }, [aliasIsMalformed, state.fieldStatuses?.alias]);

  useEffect(() => {
    if (!showAliasRules) return undefined;
    const dismiss = () => setShowAliasRules(false);
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", dismiss, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", dismiss, true);
    };
  }, [showAliasRules]);

  return (
    <section className="profile-fields-panel">
      <EditableTextFieldRow
        label={
          isClubProfile
            ? t("profile.field.nameRequired", "Name *")
            : t("profile.field.firstNameRequired", "First name *")
        }
        editable={editable}
        value={state.firstName || ""}
        readOnlyValue={state.firstName}
        onChange={(event) =>
          onInputChange({
            target: { name: "firstName", value: event.target.value },
          })
        }
        onBlur={() => onFieldBlur("firstName")}
        status={state.fieldStatuses?.firstName}
        className="mb-2"
        savingTitle={t("profile.status.saving", "Saving")}
        errorTitle={t("profile.status.saveFailed", "Save failed")}
      />
      {!isClubProfile && (
        <>
          <EditableTextFieldRow
            label={t("profile.field.lastNameRequired", "Last name *")}
            editable={editable}
            value={state.lastName || ""}
            readOnlyValue={state.lastName}
            onChange={(event) =>
              onInputChange({
                target: { name: "lastName", value: event.target.value },
              })
            }
            onBlur={() => onFieldBlur("lastName")}
            status={state.fieldStatuses?.lastName}
            className="mb-2"
            savingTitle={t("profile.status.saving", "Saving")}
            errorTitle={t("profile.status.saveFailed", "Save failed")}
          />
          <EditableTextFieldRow
            label={t("profile.field.email", "Email")}
            editable={editable}
            value={state.profileEmail || ""}
            readOnlyValue={state.profileEmail || "-"}
            onChange={(event) =>
              onInputChange({
                target: { name: "profileEmail", value: event.target.value },
              })
            }
            onBlur={() => onFieldBlur("profileEmail")}
            status={state.fieldStatuses?.profileEmail}
            type="email"
            className="mb-2"
            savingTitle={t("profile.status.saving", "Saving")}
            errorTitle={t("profile.status.saveFailed", "Save failed")}
          />
        </>
      )}
      <PlacePickerField
        label={t("profile.field.location", "Location")}
        editable={editable}
        value={
          state.locationPlaceId
            ? { id: state.locationPlaceId, canonicalName: state.location || "" }
            : null
        }
        readOnlyLabel={state.location}
        onChange={onLocationChange}
        privatePin={privatePin}
        onPrivatePinChange={onPrivatePinChange}
        status={state.fieldStatuses?.location}
        className="mb-2"
        loadRelatedMapContent={
          relatedMapProfile
            ? () => loadProfileRelatedMapContent(relatedMapProfile)
            : undefined
        }
        relatedMapScope={
          relatedMapProfile
            ? relatedMapProfile.userId
              ? { type: "USER", id: String(relatedMapProfile.userId) }
              : { type: "PROFILE", id: String(relatedMapProfile.id) }
            : undefined
        }
        trailingAction={
          isClubProfile &&
          editable &&
          relatedMapProfile?.id &&
          onInheritClubLocation ? (
            <ClubLocationInheritanceButton
              profileId={String(relatedMapProfile.id)}
              onSelect={onInheritClubLocation}
            />
          ) : null
        }
      />
      <div ref={aliasAnchorRef}>
        <EditableTextFieldRow
          label={
            <span className="d-inline-flex align-items-center gap-1">
              {t("profile.field.alias", "Alias")}
              <AliasHelp kind="profile" />
            </span>
          }
          editable={editable}
          inputAs={AliasInput}
          value={state.alias || ""}
          readOnlyValue={formatAlias(state.alias) || "-"}
          onChange={(event) =>
            onInputChange({
              target: { name: "alias", value: event.target.value },
            })
          }
          onBlur={() => onFieldBlur("alias")}
          status={state.fieldStatuses?.alias}
          className="mb-2"
          savingTitle={t("profile.status.saving", "Saving")}
          errorTitle={t("profile.status.saveFailed", "Save failed")}
        />
      </div>
      <Overlay
        target={aliasAnchorRef.current}
        show={showAliasRules}
        placement="bottom-start"
      >
        {(overlayProps) => (
          <Popover {...overlayProps} id="profile-alias-rules">
            <Popover.Body role="alert">
              {t(
                "profile.alias.rules",
                "Use 3–40 lowercase characters. Start with a letter; then use only lowercase letters, numbers, or hyphens. A UUID cannot be an alias.",
              )}
            </Popover.Body>
          </Popover>
        )}
      </Overlay>
      {isClubProfile && (
        <div className="profile-period-years-row d-flex align-items-end gap-2 mb-2">
          <div>
            <EditableSelectFieldRow
              label={t("profile.field.periodRequired", "Period *")}
              editable={editable}
              value={state.period || ""}
              readOnlyValue={getPeriodLabel(state.period) || "-"}
              valueTooltip={getPeriodRangeLabel(intl, state.period)}
              onChange={(event) =>
                onInputChange({
                  target: { name: "period", value: event.target.value },
                })
              }
              onBlur={() => onFieldBlur("period")}
              status={state.fieldStatuses?.period}
              options={[
                {
                  value: "",
                  label: t("profile.period.choose", "Choose a period"),
                },
                ...periods.map((period) => ({
                  value: period,
                  label: getPeriodOptionLabel(period),
                  readOnlyLabel: getPeriodLabel(period),
                })),
              ]}
              className="mb-0"
              fieldMaxWidth="24rem"
              labelWidth="auto"
              savingTitle={t("profile.status.saving", "Saving")}
              errorTitle={t("profile.status.saveFailed", "Save failed")}
            />
          </div>
          <div className="profile-years-field d-flex align-items-center gap-1">
            {rangeControl}
            {editable && relatedMapProfile?.id && onInheritClubYears && (
              <ClubLocationInheritanceButton
                profileId={String(relatedMapProfile.id)}
                onSelect={onInheritClubYears}
                canInherit={(club) => Boolean(club.from || club.to)}
                actionLabel="Inherit club years"
                availableTitle="Use the year range of a club this profile belongs to"
                unavailableTitle="None of this profile's clubs has a year range yet"
                dialogTitle="Choose a club year range"
                dialogDescription="This reenactment profile belongs to more than one club with a year range. Choose the club whose years it should use."
                renderDetail={(club) =>
                  formatHistoricalRange(club.from || null, club.to || null)
                }
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
}
