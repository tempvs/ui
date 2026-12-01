import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FaAngleDown, FaAngleRight } from "react-icons/fa";
import { Link } from "react-router-dom";
import "./sectionBreadcrumb.css";

export type SectionBreadcrumbSwitcherItem = {
  key?: React.Key;
  label?: React.ReactNode;
  to?: string;
  href?: string;
  active?: boolean;
  disabled?: boolean;
  onClick?: React.MouseEventHandler<HTMLElement>;
};

export type SectionBreadcrumbSwitcher = {
  id: string;
  label: string;
  items?: SectionBreadcrumbSwitcherItem[];
};

export type SectionBreadcrumbItem = {
  label?: React.ReactNode;
  to?: string;
  href?: string;
  switcher?: SectionBreadcrumbSwitcher | null;
};

type BreadcrumbSwitcherProps = {
  switcher?: SectionBreadcrumbSwitcher | null;
};

type SectionBreadcrumbProps = {
  items?: Array<SectionBreadcrumbItem | null | undefined>;
  className?: string;
};

function isInternalPath(value?: string): value is string {
  return Boolean(value?.startsWith("/") && !value.startsWith("//"));
}

function BreadcrumbSwitcher({ switcher }: BreadcrumbSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState<React.CSSProperties>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const focusOnOpen = useRef(false);
  const hasAlternatives = Boolean(switcher?.items?.some((entry) => !entry.active && !entry.disabled));
  const expanded = open && hasAlternatives;

  useLayoutEffect(() => {
    if (!expanded) return;

    const placeOptions = () => {
      const panel = menuRef.current;
      const toggle = toggleRef.current?.getBoundingClientRect();
      if (!panel?.offsetWidth || !toggle) return;
      const inset = 8;
      const gap = 4;
      const above = toggle.top - gap - inset;
      const below = window.innerHeight - toggle.bottom - gap - inset;
      const openAbove = below < panel.scrollHeight && above > below;
      setMenuPosition({
        position: "fixed",
        right: "auto",
        left: Math.max(inset, Math.min(toggle.right - panel.offsetWidth, window.innerWidth - panel.offsetWidth - inset)),
        top: openAbove ? "auto" : toggle.bottom + gap,
        bottom: openAbove ? window.innerHeight - toggle.top + gap : "auto",
        maxHeight: `min(24rem, ${Math.max(0, openAbove ? above : below)}px)`,
      });
    };

    placeOptions();
    if (focusOnOpen.current) {
      const firstOption = menuRef.current?.querySelector<HTMLElement>(
        '[data-switcher-option]:not([aria-disabled="true"])',
      );
      firstOption?.focus({ preventScroll: true });
      focusOnOpen.current = false;
    }

    window.addEventListener("resize", placeOptions);
    window.addEventListener("scroll", placeOptions);
    return () => {
      window.removeEventListener("resize", placeOptions);
      window.removeEventListener("scroll", placeOptions);
    };
  }, [expanded]);

  useEffect(() => {
    if (!expanded) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [expanded]);

  if (!switcher || !hasAlternatives) {
    return null;
  }

  const optionsId = `${switcher.id}-options`;
  return (
    <div
      ref={rootRef}
      className="dropdown position-relative breadcrumb-switcher"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={toggleRef}
        type="button"
        className="breadcrumb-switcher-toggle"
        id={switcher.id}
        aria-label={switcher.label}
        title={switcher.label}
        aria-expanded={expanded}
        aria-controls={expanded ? optionsId : undefined}
        onClick={(event) => {
          focusOnOpen.current = !expanded && event.detail === 0;
          setOpen(!expanded);
        }}
      >
        <FaAngleDown aria-hidden="true" />
      </button>
      {expanded && (
        <div
          ref={menuRef}
          className="dropdown-menu dropdown-menu-end show"
          style={menuPosition}
          id={optionsId}
          role="group"
          aria-labelledby={switcher.id}
        >
          {switcher.items?.map((entry) => {
            const props = {
              className: `dropdown-item${entry.active ? " active" : ""}${entry.disabled ? " disabled" : ""}`,
              "aria-current": entry.active || undefined,
              "aria-disabled": entry.disabled || undefined,
              "data-switcher-option": true,
              tabIndex: entry.disabled ? -1 : undefined,
              onClick: (event: React.MouseEvent<HTMLElement>) => {
                if (entry.disabled) {
                  event.preventDefault();
                  return;
                }
                setOpen(false);
                entry.onClick?.(event);
              },
            };
            const key = entry.key ?? String(entry.label);
            const destination = entry.to || (isInternalPath(entry.href) ? entry.href : undefined);
            if (destination) return <Link key={key} to={destination} {...props}>{entry.label}</Link>;
            if (entry.href) return <a key={key} href={entry.href} {...props}>{entry.label}</a>;
            return <button key={key} type="button" disabled={entry.disabled} {...props}>{entry.label}</button>;
          })}
        </div>
      )}
    </div>
  );
}

export default function SectionBreadcrumb({
  items = [],
  className = "",
}: SectionBreadcrumbProps) {
  const visibleItems = items.filter((item): item is SectionBreadcrumbItem =>
    Boolean(item?.label),
  );

  if (!visibleItems.length) {
    return null;
  }

  return (
    <nav
      aria-label="Breadcrumb"
      className={`section-breadcrumb fs-6 fw-normal ${className}`.trim()}
    >
      {visibleItems.map((item, index) => (
        <div className="section-breadcrumb-crumb" key={item.switcher?.id || index}>
          {index > 0 && <FaAngleRight aria-hidden="true" className="section-breadcrumb-separator" />}
          {item.to ? (
            <Link to={item.to} className="text-decoration-underline">
              {item.label}
            </Link>
          ) : isInternalPath(item.href) ? (
            <Link to={item.href} className="text-decoration-underline">
              {item.label}
            </Link>
          ) : item.href ? (
            <a href={item.href} className="text-decoration-underline">
              {item.label}
            </a>
          ) : (
            <span aria-current={index === visibleItems.length - 1 ? "page" : undefined}>{item.label}</span>
          )}
          <BreadcrumbSwitcher switcher={item.switcher} />
        </div>
      ))}
    </nav>
  );
}
