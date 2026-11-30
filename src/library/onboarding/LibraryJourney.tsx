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
import { Link, useLocation } from "react-router-dom";
import { getLibraryViewer, type LibraryViewer } from "../libraryApi";
import {
  canAccessLibraryAdministration,
  canEditSource,
  getRoles,
} from "../libraryRoles";
import DismissibleCoachmark from "../../component/DismissibleCoachmark";
import OnboardingProgress from "../../onboarding/OnboardingProgress";
import GuideWorkspace from "../../onboarding/GuideWorkspace";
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

export const libraryPeriodsPath = "/library#library-periods";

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
  const [viewer, setViewer] = useState<LibraryViewer>(null);
  const [, render] = useState(0);
  const [hints, setHints] = useState<Record<string, Hint>>({});
  const refreshViewer = useCallback((value: LibraryViewer) => {
    setViewer((current) =>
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
      .catch(() => undefined);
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
  const audience = libraryAudience(viewer);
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
        viewer,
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

export default function LibraryJourney({
  recommendTopic = false,
}: {
  recommendTopic?: boolean;
}) {
  const journey = useContext(Context);
  if (!journey?.viewer) return null;
  const { viewer, ready, failed, hidden, learned } = journey;

  return (
    <LibraryJourneyContent
      key={viewer.userId}
      viewer={viewer}
      ready={ready}
      failed={failed}
      hidden={hidden}
      learned={learned}
      recommendTopic={recommendTopic}
    />
  );
}

function LibraryJourneyContent({
  viewer,
  ready,
  failed,
  hidden,
  learned,
  recommendTopic,
}: Pick<JourneyContext, "ready" | "failed" | "hidden" | "learned"> & {
  viewer: NonNullable<LibraryViewer>;
  recommendTopic: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [initialTopic, setInitialTopic] = useState<LibraryTopic>();
  const [roleNotice, setRoleNotice] = useState("");
  const detailsId = useId();
  const previousTopics = useRef<LibraryTopic[] | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const libraryLanding = useLocation().pathname.replace(/\/+$/, "") === "/library";
  const steps = useMemo(() => librarySteps(viewer), [viewer]);
  useEffect(() => {
    if (!ready) return;
    const previous = previousTopics.current;
    const topics = steps.map((step) => step.id);
    if (previous) {
      const added = topics.filter((topic) => !previous.includes(topic)).length;
      if (added) setRoleNotice(`You have ${added} new contributor ${added === 1 ? "topic" : "topics"}. Your previous progress is saved.`);
      else if (previous.length !== topics.length) setRoleNotice("");
    }
    previousTopics.current = topics;
  }, [ready, steps]);
  const completed = new Set(learned);
  const audience = libraryAudience(viewer);
  const complete = ready && steps.every((step) => completed.has(step.id));
  const completeCount = steps.filter((step) => completed.has(step.id)).length;
  const nextTopic = steps.find((step) => !completed.has(step.id));
  const recommended = recommendTopic && ready && !hidden && !expanded ? nextTopic : undefined;
  const actionLink = (step: Step) => step.to && (
    <Link
      className="btn btn-dark workspace-primary btn-sm"
      to={step.to}
      onClick={step.to === libraryPeriodsPath && libraryLanding ? () => setExpanded(false) : undefined}
    >
      {step.action}
    </Link>
  );
  return (
    <aside className={`library-journey${recommendTopic ? " library-journey--landing" : " mx-4 mx-xl-5"}`} aria-label="Library guide">
      <div className="workspace-surface library-journey-summary">
        <header className="workspace-toolbar workspace-heading library-journey-heading">
          <div>
            <h2>Library guide</h2>
            <span className="workspace-status">
              {{ reader: "Reader", contributor: "Scribe", archivarius: "Archivarius", admin: "Admin" }[audience]}
            </span>
          </div>
          <button
            ref={toggle}
            type="button"
            className="btn btn-outline-dark btn-sm"
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() => {
              setInitialTopic(undefined);
              setExpanded(!expanded);
            }}
          >
            {expanded ? "Close Library guide" : "Open Library guide"}
          </button>
        </header>
        <div className="library-journey-progress">
          <OnboardingProgress completed={completeCount} total={steps.length} label="Library guide" countLabel="topics learned" compact showPercentage={false} status={ready ? "ready" : failed ? "unavailable" : "loading"} />
          {failed && <button className="btn btn-link btn-sm px-0" type="button" onClick={() => void loadLibraryLearning(viewer.userId)}>Retry progress</button>}
          {roleNotice && <p className="library-journey-notice" role="status">{roleNotice}</p>}
          {complete && !expanded && <p className="library-journey-notice">Library guide complete.</p>}
        </div>
        {recommended && (
          <div className="library-journey-next">
            <span><span className="workspace-status" data-tone="pending">Next topic</span> <strong>{recommended.title}</strong></span>
            {recommended.id !== "browse" && (recommended.to ? actionLink(recommended) : (
              <button className="btn btn-dark workspace-primary btn-sm" type="button" onClick={() => {
                setInitialTopic(recommended.id);
                setExpanded(true);
              }}>Read topic</button>
            ))}
          </div>
        )}
      </div>
      <div id={detailsId} hidden={!expanded}>
        {expanded && (
          <GuideWorkspace
            listLabel="Library topics"
            detailLabel="Library topic details"
            backLabel="Back to Library topics"
            recommendedId={nextTopic?.id}
            initialDetailId={initialTopic}
            entries={steps.map((step) => ({
              ...step,
              status: completed.has(step.id) ? { label: "Learned", tone: "positive" as const }
                : step === nextTopic ? { label: "Next topic", tone: "pending" as const }
                : undefined,
            }))}
            toolbar={(
              <div className="workspace-heading align-items-center">
                <strong>Topics</strong>
                <button
                  type="button"
                  className="btn btn-outline-dark btn-sm"
                  onClick={() => updateLibraryLearning(viewer.userId, { audience, hidden: !hidden })}
                >{hidden ? "Show hints" : "Hide hints"}</button>
              </div>
            )}
            renderDetail={(step, select) => (
              <>
                <header className="workspace-heading">
                  <h3>{step.title}</h3>
                  {step.status && <span className="workspace-status" data-tone={step.status.tone}>{step.status.label}</span>}
                </header>
                <p className="guide-detail-copy">{step.copy}</p>
                {(!completed.has(step.id) || step.to) && (
                  <footer className="workspace-actions">
                    {!completed.has(step.id) && (
                      <button type="button" className={`btn btn-sm ${step.to ? "btn-outline-dark" : "btn-dark"}`} onClick={() => {
                        const next = steps.find((candidate) => candidate.id !== step.id && !completed.has(candidate.id));
                        updateLibraryLearning(viewer.userId, { learned: [step.id] });
                        if (next) select(next.id);
                        else {
                          setExpanded(false);
                          toggle.current?.focus();
                        }
                      }}>
                        {step.id === "workflow" || step.id === "overrides" ? "Got it" : "I already know this"}
                      </button>
                    )}
                    {actionLink(step)}
                  </footer>
                )}
              </>
            )}
          />
        )}
      </div>
    </aside>
  );
}
