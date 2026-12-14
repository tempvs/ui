import { useId } from "react";
import { OverlayTrigger, Tooltip } from "react-bootstrap";
import { BsInfoCircle } from "react-icons/bs";
import { defineMessages, useIntl } from "react-intl";

const descriptions = defineMessages({
  profile: {
    id: "alias.help.profile",
    defaultMessage:
      "An alias is the short name at the end of the profile’s web address in your browser.",
  },
  club: {
    id: "alias.help.club",
    defaultMessage:
      "An alias is the short name at the end of the club’s web address in your browser.",
  },
  event: {
    id: "alias.help.event",
    defaultMessage:
      "An alias is the short name at the end of the event’s web address in your browser.",
  },
  place: {
    id: "alias.help.place",
    defaultMessage:
      "An alias is the short name at the end of the place’s web address in your browser.",
  },
});

export default function AliasHelp({ kind }: { kind: keyof typeof descriptions }) {
  const intl = useIntl();
  const tooltipId = useId();

  return (
    <OverlayTrigger
      trigger={["hover", "focus"]}
      placement="top"
      flip
      overlay={
        <Tooltip id={tooltipId}>{intl.formatMessage(descriptions[kind])}</Tooltip>
      }
    >
      <button
        type="button"
        className="d-inline-flex align-items-center border-0 bg-transparent p-0 text-secondary"
        aria-label={intl.formatMessage({
          id: "alias.help.label",
          defaultMessage: "About the alias",
        })}
      >
        <BsInfoCircle aria-hidden="true" />
      </button>
    </OverlayTrigger>
  );
}
