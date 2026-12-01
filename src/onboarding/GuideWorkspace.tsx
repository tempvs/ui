import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import "../component/workspace.css";
import "./guideWorkspace.css";

type GuideEntry = {
  id: string;
  title: string;
  summary?: string;
  status?: { label: string; tone?: "positive" | "pending" };
};

type Selection = { id: string; detailOpen: boolean };

type GuideWorkspaceProps<Entry extends GuideEntry> = {
  entries: Entry[];
  listLabel: string;
  detailLabel: string;
  backLabel: string;
  recommendedId?: string;
  initialDetailId?: string;
  toolbar?: ReactNode;
  listFooter?: ReactNode;
  listEmpty?: ReactNode;
  renderDetail: (entry: Entry, select: (id: string) => void) => ReactNode;
};

export default function GuideWorkspace<Entry extends GuideEntry>({
  entries,
  listLabel,
  detailLabel,
  backLabel,
  recommendedId,
  initialDetailId,
  toolbar,
  listFooter,
  listEmpty,
  renderDetail,
}: GuideWorkspaceProps<Entry>) {
  const panelId = useId();
  const list = useRef<HTMLElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [selection, setSelection] = useState<Selection | null>(
    initialDetailId ? { id: initialDetailId, detailOpen: true } : null,
  );
  const selected = entries.find((entry) => entry.id === selection?.id)
    ?? entries.find((entry) => entry.id === recommendedId)
    ?? entries[0];

  useEffect(() => {
    if (!selection) return;
    if (selection.detailOpen && panel.current) {
      panel.current.focus({ preventScroll: true });
      const position = panel.current.getBoundingClientRect();
      if (position.top < 0 || position.top >= window.innerHeight) {
        panel.current.scrollIntoView({ block: "start" });
      }
    } else {
      (list.current?.querySelector<HTMLButtonElement>('[aria-current="true"]') || list.current)?.focus();
    }
  }, [selection]);

  if (!selected && !listEmpty && !toolbar && !listFooter) return null;

  const select = (id: string) => setSelection({ id, detailOpen: true });

  return (
    <div className={`workspace-split guide-workspace${selected ? "" : " workspace-split--empty"}`} data-detail-open={Boolean(selected && selection?.detailOpen)}>
      <section className="workspace-surface workspace-index" aria-label={listLabel} ref={list} tabIndex={-1}>
        {toolbar && <div className="workspace-toolbar">{toolbar}</div>}
        {selected ? <ul className="workspace-list list-unstyled mb-0">
          {entries.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                className="workspace-row"
                aria-current={entry.id === selected.id || undefined}
                aria-controls={panelId}
                onClick={() => select(entry.id)}
              >
                <strong>{entry.title}</strong>
                {entry.summary && <span className="text-muted small">{entry.summary}</span>}
                {entry.status && <span className="workspace-status" data-tone={entry.status.tone}>{entry.status.label}</span>}
              </button>
            </li>
          ))}
        </ul> : listEmpty && <div className="p-3">{listEmpty}</div>}
        {listFooter && <div className="workspace-list-footer">{listFooter}</div>}
      </section>
      {selected && <section className="workspace-surface workspace-detail guide-workspace-detail" id={panelId} aria-label={detailLabel} ref={panel} tabIndex={-1}>
        <div className="workspace-back">
          <button type="button" className="btn btn-outline-dark btn-sm" onClick={() => setSelection({ id: selected.id, detailOpen: false })}>
            <span aria-hidden="true">← </span>{backLabel}
          </button>
        </div>
        {renderDetail(selected, select)}
      </section>}
    </div>
  );
}
