import React from 'react';
import { Badge } from 'react-bootstrap';
import { IntlShape, useIntl } from 'react-intl';
import ValueTooltip from '../component/ValueTooltip';

export const PERIODS = [
  'ANCIENT',
  'ANTIQUITY',
  'EARLY_MIDDLE_AGES',
  'HIGH_MIDDLE_AGES',
  'LATE_MIDDLE_AGES',
  // Keep the persisted identifier and Library URLs for the Early modern category.
  'RENAISSANCE',
  'MODERN',
  'WWI',
  'INTERWAR',
  'WWII',
  'CONTEMPORARY',
  'OTHER',
] as const;

export type Period = typeof PERIODS[number];

type PeriodValue = string | null | undefined;

type PeriodBadgeProps = {
  period?: PeriodValue;
};

export function getPeriodMessageId(period: PeriodValue): string | null {
  const periodKey = period?.toLowerCase?.();
  return periodKey ? `period.${periodKey}.heading` : null;
}

export function getPeriodLabel(intl: IntlShape, period: PeriodValue): string {
  const messageId = getPeriodMessageId(period);
  if (!messageId) {
    return '';
  }

  return intl.formatMessage({ id: messageId, defaultMessage: period || '' });
}

export function getPeriodRangeLabel(intl: IntlShape, period: PeriodValue): string {
  if (!period || !PERIODS.includes(period.toUpperCase() as Period)) {
    return '';
  }
  return intl.formatMessage({
    id: `period.${period.toLowerCase()}.range`,
    defaultMessage: '',
  });
}

/** Open choices include the range alongside the period name. */
export function getPeriodOptionLabel(intl: IntlShape, period: PeriodValue): string {
  const label = getPeriodLabel(intl, period);
  const range = getPeriodRangeLabel(intl, period);
  return range ? `${label} (${range})` : label;
}

export function PeriodBadge({ period }: PeriodBadgeProps) {
  const intl = useIntl();
  const label = getPeriodLabel(intl, period);

  if (!label) {
    return null;
  }

  const range = getPeriodRangeLabel(intl, period);
  return (
    <ValueTooltip text={range}>
      <Badge bg="light" text="dark" className="border" tabIndex={range ? 0 : undefined}>
        {label}
      </Badge>
    </ValueTooltip>
  );
}

export function PeriodLabel({ period, className, showRange = true }: PeriodBadgeProps & { className?: string; showRange?: boolean }) {
  const intl = useIntl();
  const range = showRange ? getPeriodRangeLabel(intl, period) : '';

  return (
    <ValueTooltip text={range}>
      <span className={className} tabIndex={range ? 0 : undefined}>{getPeriodLabel(intl, period)}</span>
    </ValueTooltip>
  );
}
