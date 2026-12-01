import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getLibraryViewer, type LibraryViewer } from "../libraryApi";
import {
  canAccessLibraryAdministration,
  canEditSource,
  getRoles,
} from "../libraryRoles";
import DismissibleCoachmark from "../../component/DismissibleCoachmark";
import Spinner from "../../component/Spinner";
import OnboardingProgress from "../../onboarding/OnboardingProgress";
import GuideWorkspace from "../../onboarding/GuideWorkspace";
import LibrarySectionHeader from "../components/LibrarySectionHeader";
import {
  libraryLearningSnapshot,
  loadLibraryLearning,
  setLibraryLearningUser,
  subscribeLibraryLearning,
  updateLibraryLearning,
  learnFromChangeset,
  receiveLibraryLearningStorage,
  type LibraryAudience,
  type LibraryTopic,
} from "./libraryLearning";
import type { SourceChangeset } from "../libraryApi";
import "./libraryJourney.css";

type Step = {
  id: LibraryTopic;
  title: string;
  copy: string;
  to?: string;
  action?: string;
};
export function libraryAudience(viewer: LibraryViewer): LibraryAudience {
  const roles = getRoles(viewer);
  if (roles.has("LIBRARY_ADMIN")) return "admin";
  if (roles.has("LIBRARY_ARCHIVARIUS")) return "archivarius";
  return canEditSource(viewer) ? "contributor" : "reader";
}

const libraryPeriodsPath = "/library#library-periods";

export function librarySteps(viewer: LibraryViewer): Step[] {
  const steps: Step[] = [
    {
      id: "browse",
      title: "Browse a period",
      copy: "Choose a historical period to see its sources. Narrow the catalogue by name, type, date, or place.",
      to: libraryPeriodsPath,
      action: "Browse periods",
    },
    {
      id: "source",
      title: "Open a source",
      copy: "Open a source to see its description, dates, locations, and images. To use it as evidence for your kit, choose Add source on an item in Owned items.",
      to: libraryPeriodsPath,
      action: "Find a source to open",
    },
    {
      id: "workflow",
      title: "Understand the workflow",
      copy: "Published sources are public. Scribes propose changes; a reviewer who did not author or amend the proposal approves it; the author then publishes. Editing an approved proposal requires fresh approval.",
    },
  ];
  if (canEditSource(viewer))
    steps.push(
      {
        id: "proposal",
        title: "Propose or amend a source",
        copy: "Use + in a period to propose a new source, or Edit source on an existing one. To revise a proposal, select it in the queue and choose Edit proposal.",
        to: libraryPeriodsPath,
        action: "Choose a period",
      },
      {
        id: "status",
        title: "Check proposal status",
        copy: "Pending proposals opens the review queue. Open a source's Changesets to find its proposals, including published, rejected, or withdrawn changes. Each proposal shows its status and revision history.",
        to: "/library/proposals",
        action: "Open pending proposals",
      },
      {
        id: "review",
        title: "Review independently",
        copy: "Select another member's proposal in the queue. Compare the changes and images, add comments or action items, then approve when ready. More actions includes Reject. Authors and contributors need another reviewer.",
        to: "/library/proposals",
        action: "Find a proposal",
      },
      {
        id: "tasks",
        title: "Discuss and resolve action items",
        copy: "Use comments to discuss changes and Action items for concrete tasks. Blocking tasks prevent approval and publication. The author amends the proposal and replies; the task creator verifies the fix and resolves it.",
        to: "/library/proposals",
        action: "Open the proposal queue",
      },
      {
        id: "publish",
        title: "Publish after approval",
        copy: "On your approved proposal, use Publish to update the public source. Approval alone does not publish. A changed source or a new blocking task may require another review.",
        to: "/library/proposals",
        action: "Open the proposal queue",
      },
    );
  if (canAccessLibraryAdministration(viewer))
    steps.push({
      id: "members",
      title: "Manage Library membership",
      copy: "Library administration contains role requests, members, and proposal review. Archivarius members may assign Scribe access; Library Admins may also assign Archivarius. Only Tempvs Admin can assign Library Admin.",
      to: "/library/admin",
      action: "Open administration",
    });
  if (libraryAudience(viewer) === "admin")
    steps.push({
      id: "overrides",
      title: "Know when to use an admin override",
      copy: "Only Library Admin and Tempvs Admin see yellow override actions. They require a recorded reason. Resolve blocking tasks first, then approve if needed and publish. You do not need to use an override to finish this guide.",
    });
  return steps;
}

type Hint = { topic: LibraryTopic; priority: number };
type JourneyContext = {
  viewer: LibraryViewer;
  viewerReady: boolean;
  refreshViewer: (viewer: LibraryViewer) => void;
  ready: boolean;
  failed: boolean;
  hidden: boolean;
  learned: LibraryTopic[];
  dismissed: LibraryTopic[];
  active: string | null;
  register: (id: string, hint: Hint | null) => void;
};
const Context = createContext<JourneyContext | null>(null);

export function useLibraryJourneyViewer(viewer: LibraryViewer) {
  const journey = useContext(Context);
  const refreshViewer = journey?.refreshViewer;
  useEffect(() => {
    if (viewer) refreshViewer?.(viewer);
  }, [viewer, refreshViewer]);
}

export function useLibraryTopic(topic: LibraryTopic, demonstrated: boolean) {
  const journey = useContext(Context);
  const id = journey?.viewer?.userId;
  useEffect(() => {
    if (id && demonstrated) updateLibraryLearning(id, { learned: [topic] });
  }, [id, topic, demonstrated]);
}
export function useLibraryProposalEvidence(changeset: SourceChangeset | null) {
  const journey = useContext(Context);
  const id = journey?.viewer?.userId;
  useEffect(() => {
    if (id && changeset) learnFromChangeset(id, changeset);
  }, [id, changeset]);
}

export function LibraryJourneyProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [viewer, setViewer] = useState<LibraryViewer | undefined>();
  const [, render] = useState(0);
  const [hints, setHints] = useState<Record<string, Hint>>({});
  const refreshViewer = useCallback((value: LibraryViewer) => {
    setViewer((current) =>
      current !== undefined &&
      current?.userId === value?.userId &&
      JSON.stringify(current?.roles) === JSON.stringify(value?.roles)
        ? current
        : value,
    );
    setLibraryLearningUser(value?.userId || null);
    if (value) void loadLibraryLearning(value.userId);
  }, []);
  useEffect(
    () => subscribeLibraryLearning(() => render((value) => value + 1)),
    [],
  );
  useEffect(() => {
    window.addEventListener("storage", receiveLibraryLearningStorage);
    return () =>
      window.removeEventListener("storage", receiveLibraryLearningStorage);
  }, []);
  useEffect(() => {
    let live = true;
    void getLibraryViewer()
      .then((value) => {
        if (!live) return;
        refreshViewer(value);
      })
      .catch(() => {
        if (live) setViewer((current) => current ?? null);
      });
    return () => {
      live = false;
      setLibraryLearningUser(null);
    };
  }, [refreshViewer]);
  const register = useCallback((id: string, hint: Hint | null) => {
    setHints((current) => {
      const next = { ...current };
      if (hint) next[id] = hint;
      else delete next[id];
      return next;
    });
  }, []);
  const audience = libraryAudience(viewer ?? null);
  const snapshot = viewer ? libraryLearningSnapshot(viewer.userId) : null;
  const learned = snapshot?.progress.learned || [];
  const dismissed = snapshot?.progress.dismissedHints || [];
  const hidden = Boolean(snapshot?.progress.hiddenAudiences.includes(audience));
  const active =
    Object.entries(hints)
      .filter(
        ([, hint]) =>
          !learned.includes(hint.topic) && !dismissed.includes(hint.topic),
      )
      .sort(
        (a, b) => a[1].priority - b[1].priority || a[0].localeCompare(b[0]),
      )[0]?.[0] || null;
  return (
    <Context.Provider
      value={{
        viewer: viewer ?? null,
        viewerReady: viewer !== undefined,
        refreshViewer,
        ready: Boolean(snapshot?.ready),
        failed: Boolean(snapshot?.failed),
        hidden,
        learned,
        dismissed,
        active,
        register,
      }}
    >
      {children}
    </Context.Provider>
  );
}

/** Register only actionable targets; the provider permits one Library hint at a time. */
export function LibraryHint({
  topic,
  message,
  priority = 10,
  enabled = true,
  children,
  className,
}: {
  topic: LibraryTopic;
  message: string;
  priority?: number;
  enabled?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const journey = useContext(Context);
  const id = useId();
  const anchor = useRef<HTMLSpanElement>(null);
  const [inView, setInView] = useState(
    typeof IntersectionObserver === "undefined",
  );
  useEffect(() => {
    if (
      !enabled ||
      !anchor.current ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    const observer = new IntersectionObserver(
      ([target]) =>
        setInView(target.isIntersecting && target.intersectionRatio >= 0.2),
      { threshold: [0, 0.2] },
    );
    observer.observe(anchor.current);
    return () => observer.disconnect();
  }, [enabled]);
  const register = journey?.register;
  const eligible = Boolean(
    journey?.ready &&
    !journey.hidden &&
    enabled &&
    inView &&
    !journey.learned.includes(topic) &&
    !journey.dismissed.includes(topic),
  );
  useEffect(() => {
    if (!register || !eligible) return;
    register(id, { topic, priority });
    return () => register(id, null);
  }, [register, eligible, id, topic, priority]);
  return (
    <span ref={anchor} className={className || "library-hint"}>
      <DismissibleCoachmark
        id={`library:${journey?.viewer?.userId || "anonymous"}:${topic}`}
        visible={eligible && journey?.active === id}
        message={message}
        placement="below"
        tooltipClassName="library-coachmark"
        className={className}
        onDismiss={() => {
          if (journey?.viewer)
            updateLibraryLearning(journey.viewer.userId, {
              dismissedHints: [topic],
            });
        }}
      >
        {children}
      </DismissibleCoachmark>
    </span>
  );
}

function libraryProgress(steps: Step[], learned: LibraryTopic[]) {
  const completed = new Set(learned);
  return {
    completed,
    completeCount: steps.filter((step) => completed.has(step.id)).length,
    nextTopic: steps.find((step) => !completed.has(step.id)),
  };
}

export function LibraryJourneySummary() {
  const journey = useContext(Context);
  if (!journey?.viewer || !journey.ready) return null;
  return (
    <LibraryJourneySummaryContent
      key={journey.viewer.userId}
      viewer={journey.viewer}
      learned={journey.learned}
    />
  );
}

function LibraryJourneySummaryContent({
  viewer,
  learned,
}: {
  viewer: NonNullable<LibraryViewer>;
  learned: LibraryTopic[];
}) {
  const [roleNotice, setRoleNotice] = useState("");
  const previousTopics = useRef<LibraryTopic[] | null>(null);
  const steps = useMemo(() => librarySteps(viewer), [viewer]);
  useEffect(() => {
    const previous = previousTopics.current;
    const topics = steps.map((step) => step.id);
    if (previous) {
      const added = topics.filter((topic) => !previous.includes(topic)).length;
      if (added) setRoleNotice(`You have ${added} new contributor ${added === 1 ? "topic" : "topics"}. Your previous progress is saved.`);
      else if (previous.length !== topics.length) setRoleNotice("");
    }
    previousTopics.current = topics;
  }, [steps]);
  const { completeCount, nextTopic } = libraryProgress(steps, learned);
  if (!nextTopic) return null;

  return (
    <aside className="workspace-surface library-journey-summary" aria-label="Library setup progress">
      <div className="workspace-toolbar workspace-heading library-journey-next">
        <span><span className="workspace-status" data-tone="pending">Next topic</span> <strong>{nextTopic.title}</strong></span>
        <Link className="btn btn-dark workspace-primary btn-sm" to={`/library/guide?topic=${nextTopic.id}`}>
          Continue Library guide
        </Link>
      </div>
      <div className="library-journey-progress">
        <OnboardingProgress completed={completeCount} total={steps.length} label="Library guide" countLabel="topics learned" compact showPercentage={false} />
        {roleNotice && <p className="library-journey-notice" role="status">{roleNotice}</p>}
      </div>
    </aside>
  );
}

export default function LibraryJourney() {
  const journey = useContext(Context);
  const [searchParams] = useSearchParams();
  const viewer = journey?.viewer ?? null;
  const userId = viewer?.userId;
  const audience = libraryAudience(viewer);
  const roleLabel = { reader: "Reader", contributor: "Scribe", archivarius: "Archivarius", admin: "Admin" }[audience];
  const steps = librarySteps(viewer);
  const { completed, completeCount, nextTopic } = libraryProgress(steps, journey?.learned ?? []);
  const initialDetailId = steps.find((step) => step.id === searchParams.get("topic"))?.id;

  return (
    <div className="page-layout-content library-guide px-4 px-xl-5 pb-4">
      <LibrarySectionHeader title="Library guide" variant="guide" />
      <section className="workspace-surface library-guide-summary" aria-labelledby="library-guide-title">
        <header className="workspace-toolbar workspace-heading library-guide-heading">
          <h1 id="library-guide-title" className="h4 mb-0">Library guide</h1>
          {journey?.viewerReady && <span className="workspace-status">{roleLabel}</span>}
        </header>
        {userId && (
          <div className="library-journey-progress">
            <OnboardingProgress completed={completeCount} total={steps.length} label="Library guide" countLabel="topics learned" compact showPercentage={false} status={journey?.ready ? "ready" : journey?.failed ? "unavailable" : "loading"} />
            {journey?.failed && <button className="btn btn-link btn-sm px-0" type="button" onClick={() => void loadLibraryLearning(userId)}>Retry progress</button>}
            {journey?.ready && !nextTopic && <p className="library-journey-notice" role="status">Library guide complete.</p>}
          </div>
        )}
      </section>

      {journey?.viewerReady ? (
        <GuideWorkspace
          key={`${userId ?? "reader"}:${initialDetailId ?? ""}`}
          listLabel="Library topics"
          detailLabel="Library topic details"
          backLabel="Back to Library topics"
          recommendedId={nextTopic?.id}
          initialDetailId={initialDetailId}
          entries={steps.map((step) => ({
            ...step,
            status: completed.has(step.id) ? { label: "Learned", tone: "positive" as const }
              : userId && step === nextTopic ? { label: "Next topic", tone: "pending" as const }
              : undefined,
          }))}
          toolbar={(
            <div className="workspace-heading align-items-center">
              <strong>Topics</strong>
              {userId && (
                <button
                  type="button"
                  className="btn btn-outline-dark btn-sm"
                  onClick={() => updateLibraryLearning(userId, { audience, hidden: !journey.hidden })}
                >{journey.hidden ? "Show hints" : "Hide hints"}</button>
              )}
            </div>
          )}
          renderDetail={(step, select) => {
            const canAcknowledge = userId && !completed.has(step.id);
            return (
              <>
                <header className="workspace-heading">
                  <h2>{step.title}</h2>
                  {step.status && <span className="workspace-status" data-tone={step.status.tone}>{step.status.label}</span>}
                </header>
                <p className="guide-detail-copy">{step.copy}</p>
                {(canAcknowledge || step.to) && (
                  <footer className="workspace-actions">
                    {canAcknowledge && (
                      <button type="button" className={`btn btn-sm ${step.to ? "btn-outline-dark" : "btn-dark"}`} onClick={() => {
                        const next = steps.find((candidate) => candidate.id !== step.id && !completed.has(candidate.id));
                        updateLibraryLearning(userId, { learned: [step.id] });
                        select(next?.id ?? step.id);
                      }}>
                        {step.id === "workflow" || step.id === "overrides" ? "Got it" : "I already know this"}
                      </button>
                    )}
                    {step.to && <Link className="btn btn-dark btn-sm" to={step.to}>{step.action}</Link>}
                  </footer>
                )}
              </>
            );
          }}
        />
      ) : <Spinner size="sm" />}
    </div>
  );
}
