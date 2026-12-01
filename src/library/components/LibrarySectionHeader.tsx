import React from 'react';
import { Link } from 'react-router-dom';

import PageHeader from '../../component/PageHeader';
import SectionBreadcrumb from '../../component/SectionBreadcrumb';
import LibraryPeriodBreadcrumb from './LibraryPeriodBreadcrumb';

type LibrarySectionHeaderProps = {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  period?: string | null;
  variant?: string;
  middleContent?: React.ReactNode;
  rightContent?: React.ReactNode;
};

export default function LibrarySectionHeader({
  title: _title,
  subtitle,
  period,
  variant = 'period',
  middleContent = null,
  rightContent = null,
}: LibrarySectionHeaderProps) {
  const guide = variant === 'guide';
  const breadcrumb = rightContent || (period
    ? <LibraryPeriodBreadcrumb period={period} variant={variant} />
    : <SectionBreadcrumb items={guide
        ? [{ label: 'All periods', to: '/library' }, { label: 'Guide' }]
        : [{ label: 'Library', to: '/library' }]} />);

  return (
    <PageHeader
      title={breadcrumb}
      subtitle={subtitle}
      rightContent={guide ? middleContent : (
        <div className="d-flex flex-wrap align-items-center justify-content-end gap-2">
          {middleContent}
          <Link className="btn btn-outline-dark btn-sm" to="/library/guide">Library guide</Link>
        </div>
      )}
      backgroundColor="#f3efe4"
      borderColor="#d9ccb0"
    />
  );
}
