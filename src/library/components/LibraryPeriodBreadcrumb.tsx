import React from "react";
import { useIntl } from "react-intl";

import SectionBreadcrumb, {
  SectionBreadcrumbItem,
} from "../../component/SectionBreadcrumb";
import { getPeriodLabel, PERIODS } from "../libraryShared";

type LibraryPeriodBreadcrumbProps = {
  period?: string | null;
  variant?: string;
  trailingItem?: SectionBreadcrumbItem | null;
  trailingItems?: SectionBreadcrumbItem[];
};

export default function LibraryPeriodBreadcrumb({
  period,
  variant = "period",
  trailingItem = null,
  trailingItems = [],
}: LibraryPeriodBreadcrumbProps) {
  const intl = useIntl();

  if (!period) {
    return null;
  }

  return (
    <SectionBreadcrumb
      className="ms-auto"
      items={[
        { label: "All periods", to: "/library" },
        {
          label: getPeriodLabel(intl, period),
          to: `/library/period/${period.toLowerCase()}`,
          switcher: {
            id: `library-period-switcher-${variant}`,
            label: intl.formatMessage({ id: "library.breadcrumb.switchPeriod", defaultMessage: "Switch period" }),
            items: PERIODS.map((entry) => ({
              key: entry,
              label: getPeriodLabel(intl, entry),
              to: `/library/period/${entry.toLowerCase()}`,
              active: entry === period,
            })),
          },
        },
        trailingItem,
        ...trailingItems,
      ]}
    />
  );
}
