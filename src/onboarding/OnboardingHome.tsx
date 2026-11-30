import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button } from "react-bootstrap";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { getFollowedClubs, getProfileClubs } from "../club/clubApi";
import { getFollowedEvents, getParticipatingEvents } from "../event/eventApi";
import {
  getClubProfiles,
  getFollowingProfiles,
  getOnboardingPreferences,
  getOnboardingStatus,
  markOnboardingCelebrated,
  getUserProfileByUserId,
  setOnboardingDismissed,
} from "../profile/profileApi";
import { getGroupItemsByIds, getGroupItemsPage, getProfileStash } from "../profile/stashApi";
import type { Profile } from "../profile/profileTypes";
import Spinner from "../component/Spinner";
import WallPage from "../wall/WallPage";
import OnboardingProgress from "./OnboardingProgress";
import GuideWorkspace from "./GuideWorkspace";

import "./onboarding.css";

type OnboardingStatus = {
  personaCount: number;
  itemCount: number;
  sourcedItemCount: number;
  connectionCount: number;
  partial?: boolean;
};

const emptyStatus: OnboardingStatus = {
  personaCount: 0,
  itemCount: 0,
  sourcedItemCount: 0,
  connectionCount: 0,
  partial: false,
};

function hiddenKey(userId: string) {
  return `tempvs:onboarding:wall:${userId}`;
}

const wallPreferenceWrites = new Map<string, Promise<void>>();

function readWallPreference(userId: string) {
  try {
    const value = window.localStorage.getItem(hiddenKey(userId));
    return { hidden: value === "true" || value === "pending:true", pending: value?.startsWith("pending:") };
  } catch {
    return { hidden: false, pending: false };
  }
}

function storeWallPreference(userId: string, value: string) {
  try {
    window.localStorage.setItem(hiddenKey(userId), value);
  } catch {
    // Account preferences still work with browser storage disabled.
  }
}

async function loadStatus(userId: string): Promise<OnboardingStatus> {
  const [personalProfile, clubProfiles] = await Promise.all([
    getUserProfileByUserId(userId),
    getClubProfiles(userId),
  ]);
  const personas = clubProfiles.filter((profile) => profile.type === "CLUB");
  const stashes = await Promise.all(personas.map((profile) => getProfileStash(profile.id)));
  const groups = stashes.flatMap((stash) => stash.groups || []);
  const itemsByGroup = await getGroupItemsByIds(groups.map((group) => group.id));
  const items = Array.from(itemsByGroup.values()).flat();
  const connectionProfiles = [...(personalProfile ? [personalProfile] : []), ...personas];
  const relationshipPages = await Promise.all(
    connectionProfiles.map(async (profile) => {
      const results = await Promise.allSettled([
        getFollowingProfiles(profile.id),
        getFollowedClubs(profile.id),
        getProfileClubs(profile.id),
        getFollowedEvents(String(profile.id)),
        getParticipatingEvents(String(profile.id)),
      ]);
      return results.reduce((count, result) => {
        if (result.status !== "fulfilled") return count;
        const value = result.value;
        return count + (Array.isArray(value) ? value.length : value.content?.length || 0);
      }, 0);
    }),
  );
  return {
    personaCount: personas.length,
    itemCount: items.length,
    sourcedItemCount: items.filter((item) => (item.sources || []).length > 0).length,
    connectionCount: relationshipPages.reduce((total, count) => total + count, 0),
  };
}

type Step = {
  id: string;
  title: string;
  description: string;
  action: string;
  to?: string;
  prerequisite?: string;
  complete: boolean;
};

function WallSuggestions() {
  return (
    <section className="onboarding-wall-suggestions workspace-surface" aria-labelledby="wall-suggestions-title">
      <h3 id="wall-suggestions-title">Find your community</h3>
      <p>Follow a club, profile, or event to bring relevant updates here.</p>
      <div className="onboarding-explore-actions">
        <Link className="btn btn-outline-secondary btn-sm" to="/clubs">Explore clubs</Link>
        <Link className="btn btn-outline-secondary btn-sm" to="/events">Find events</Link>
        <Link className="btn btn-outline-secondary btn-sm" to="/map">Explore the map</Link>
      </div>
    </section>
  );
}

function NextSuggestions({ persona }: { persona: Profile | null }) {
  const periodQuery = persona?.period ? `?period=${encodeURIComponent(persona.period)}` : "";
  return (
    <section className="onboarding-next-suggestions workspace-surface mx-4 mx-xl-5 mt-4" aria-labelledby="next-suggestions-title">
      <div>
        <h2 id="next-suggestions-title">Keep building your Tempvs home</h2>
        <p>These are optional ways to make your profile and Wall more useful.</p>
      </div>
      <div className="onboarding-explore-actions">
        {persona && <Link className="btn btn-outline-secondary btn-sm" to={`/profile/${persona.alias || persona.id}`}>Share an update</Link>}
        <Link className="btn btn-outline-secondary btn-sm" to={`/events${periodQuery}`}>{persona?.period ? "Events for this period" : "Explore events"}</Link>
        <Link className="btn btn-outline-secondary btn-sm" to={`/clubs${periodQuery}`}>{persona?.period ? "Clubs for this period" : "Discover clubs"}</Link>
      </div>
    </section>
  );
}

async function findItemToSource(profiles: Profile[]) {
  let incomplete = false;
  for (const profile of profiles) {
    try {
      const stash = await getProfileStash(profile.id);
      for (const group of stash.groups || []) {
        try {
          let nextToken: string | undefined;
          do {
            const page = await getGroupItemsPage(group.id, nextToken);
            const item = page.content.find((candidate) => !candidate.sources?.length);
            if (item) return { profile, item };
            nextToken = page.nextToken;
          } while (nextToken);
        } catch {
          incomplete = true;
        }
      }
    } catch {
      incomplete = true;
    }
  }
  if (incomplete) throw new Error("Unable to check owned items");
  return null;
}

export default function OnboardingHome({ userId }: { userId: string }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const requestedResume = searchParams.get("setup") === "1";
  const [status, setStatus] = useState<OnboardingStatus>(emptyStatus);
  const [personas, setPersonas] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savedVisibility] = useState(() => readWallPreference(userId));
  const [showWall, setShowWall] = useState(!requestedResume && savedVisibility.hidden);
  const [celebrated, setCelebrated] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const [findingItem, setFindingItem] = useState(false);
  const [evidenceError, setEvidenceError] = useState("");
  const visibilityChoice = useRef<boolean | null>(
    requestedResume ? false : savedVisibility.pending ? savedVisibility.hidden : null,
  );
  const statusRequest = useRef(0);
  const itemRequest = useRef(0);

  useEffect(() => () => {
    statusRequest.current += 1;
    itemRequest.current += 1;
  }, []);

  const refresh = useCallback(async () => {
    const request = ++statusRequest.current;
    setLoading(true);
    setError("");
    try {
      const [nextStatus, nextProfiles, preferences] = await Promise.all([
        getOnboardingStatus().catch(() => loadStatus(userId)),
        getClubProfiles(userId),
        getOnboardingPreferences().catch(() => null),
      ]);
      if (request !== statusRequest.current) return;
      setStatus(nextStatus);
      setPersonas(nextProfiles.filter((profile) => profile.type === "CLUB"));
      window.dispatchEvent(new Event("tempvs:onboarding-status-changed"));
      if (preferences && visibilityChoice.current === null) {
        setShowWall(Boolean(preferences.dismissedAt));
      }
      if (preferences?.celebratedAt) setCelebrated(true);
    } catch {
      if (request === statusRequest.current) {
        setError("We could not load your setup progress. Your Wall is still available.");
      }
    } finally {
      if (request === statusRequest.current) setLoading(false);
    }
  }, [userId]);

  const setWallPreference = useCallback((hidden: boolean) => {
    visibilityChoice.current = hidden;
    setShowWall(hidden);
    storeWallPreference(userId, `pending:${hidden}`);
    // A stale GET cannot undo a choice made here, and consecutive choices
    // reach the server in the order the member made them.
    const write = (wallPreferenceWrites.get(userId) || Promise.resolve())
      .then(() => setOnboardingDismissed(hidden))
      .then(() => {
        if (wallPreferenceWrites.get(userId) === write) storeWallPreference(userId, String(hidden));
      }, () => undefined)
      .finally(() => {
        if (wallPreferenceWrites.get(userId) === write) wallPreferenceWrites.delete(userId);
      });
    wallPreferenceWrites.set(userId, write);
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (requestedResume) {
      setWallPreference(false);
    } else if (savedVisibility.pending && visibilityChoice.current === savedVisibility.hidden &&
        !wallPreferenceWrites.has(userId)) {
      setWallPreference(savedVisibility.hidden);
    }
  }, [requestedResume, savedVisibility, setWallPreference, userId]);

  const persona = personas[0] || null;
  const steps: Step[] = [
      {
        id: "persona",
        title: "Add a reenactment profile",
        description: "Create a persona for a period, impression, or group.",
        action: "Create reenactment profile",
        to: "/profile?setup=persona&returnTo=%2F",
        complete: status.personaCount > 0,
      },
      {
        id: "item",
        title: "Add an item",
        description: "Document a piece of your kit in a collection.",
        action: "Add an item",
        to: persona ? `/stash/${persona.alias || persona.id}?setup=item&returnTo=%2F` : undefined,
        prerequisite: persona ? undefined : "Create a reenactment profile first.",
        complete: status.itemCount > 0,
      },
      {
        id: "evidence",
        title: "Link a Library source to an item",
        description: "Find the historical evidence behind a piece of your kit.",
        action: "Add a Library source",
        prerequisite: status.itemCount > 0 ? undefined : "Add an item first.",
        complete: status.sourcedItemCount > 0,
      },
      {
        id: "community",
        title: "Connect with the community",
        description: "Follow a profile, club, or event, or join a club to personalise your Wall.",
        action: "Explore clubs",
        to: "/clubs",
        complete: status.connectionCount > 0,
      },
  ];
  const completeSteps = steps.filter((step) => step.complete).length;
  const ready = completeSteps === steps.length;
  const nextStep = steps.find((step) => !step.complete && !step.prerequisite);

  useEffect(() => {
    if (!ready || showWall || celebrated) return;
    setCelebrated(true);
    setShowCelebration(true);
    void markOnboardingCelebrated().catch(() => undefined);
  }, [celebrated, ready, showWall]);

  const openWall = () => {
    itemRequest.current += 1;
    setFindingItem(false);
    setWallPreference(true);
    if (requestedResume) navigate("/", { replace: true });
  };
  const resumeGuide = () => {
    setWallPreference(false);
    if (error || status.partial) void refresh();
  };

  const openSourcePicker = async () => {
    const request = ++itemRequest.current;
    setFindingItem(true);
    setEvidenceError("");
    try {
      const target = await findItemToSource(personas);
      if (request !== itemRequest.current) return;
      if (target) {
        const profileId = target.profile.alias || target.profile.id;
        navigate(`/stash/${profileId}/items/${target.item.id}?setup=source&returnTo=%2F`);
      } else {
        setEvidenceError("No item without a source was found. Add an item or refresh your setup progress.");
        void refresh();
      }
    } catch {
      if (request === itemRequest.current) {
        setEvidenceError("We couldn’t find an item right now. Try again.");
      }
    } finally {
      if (request === itemRequest.current) setFindingItem(false);
    }
  };

  const stepAction = (step: Step) => {
    if (step.to) return <Link className="btn btn-dark workspace-primary" to={step.to}>{step.action}</Link>;
    return (
      <button className="btn btn-dark workspace-primary" type="button" onClick={() => void openSourcePicker()} disabled={findingItem}>
        {findingItem ? "Finding an item…" : step.action}
      </button>
    );
  };

  if (loading && !showWall) {
    return (
      <div className="home-message-panel">
        <Spinner size="sm" />
        <Button variant="link" onClick={openWall}>Go to my Wall</Button>
      </div>
    );
  }

  if (error && !showWall) {
    return (
      <>
        <Alert variant="warning" className="mx-4 mx-xl-5 mt-4">
          {error} <Button variant="link" className="p-0 align-baseline" onClick={() => void refresh()}>Try again</Button>
        </Alert>
        <WallPage userId={userId} emptyContent={<WallSuggestions />} />
      </>
    );
  }

  if (ready || showWall) {
    return (
      <>
        {ready && !showWall && showCelebration && (
          <section className="onboarding-ready mx-4 mx-xl-5 mt-4" role="status">
            <strong>Your Tempvs home is ready.</strong> Your Wall will now grow
            from the people, clubs, events, and sources you follow.
          </section>
        )}
        {!ready && (
          <section className="onboarding-resume workspace-surface mx-4 mx-xl-5 mt-4" aria-label="Setup progress">
            <OnboardingProgress completed={completeSteps} total={steps.length} label="Profile setup" countLabel="steps complete" compact showPercentage={false} status={loading ? "loading" : error ? "unavailable" : "ready"} />
            <Button variant="dark" className="workspace-primary" onClick={resumeGuide}>Resume setup</Button>
          </section>
        )}
        {ready && <NextSuggestions persona={persona} />}
        <WallPage userId={userId} emptyContent={<WallSuggestions />} />
      </>
    );
  }

  return (
    <main className="onboarding-home px-4 px-xl-5 pb-4">
      <header className="onboarding-heading workspace-heading">
        <div>
          <h1>Set up your Tempvs home</h1>
          <p>Build a reenactment profile, document your kit, and find your community. You can finish setup anytime.</p>
        </div>
        <Button variant="outline-dark" onClick={openWall}>Go to my Wall</Button>
      </header>
      {evidenceError && <Alert variant="warning" role="alert">{evidenceError}</Alert>}
      <GuideWorkspace
        listLabel="Setup checklist"
        detailLabel="Setup step details"
        backLabel="Back to setup checklist"
        recommendedId={nextStep?.id}
        entries={steps.map((step) => ({
          ...step,
          summary: step.complete ? undefined : step.prerequisite,
          status: step.complete ? { label: "Complete", tone: "positive" as const }
            : step === nextStep ? { label: "Next step", tone: "pending" as const }
            : undefined,
        }))}
        toolbar={(
          <>
            <OnboardingProgress completed={completeSteps} total={steps.length} label="Profile setup" countLabel="steps complete" compact showPercentage={false} />
            {status.partial && (
              <p className="onboarding-partial-status" role="status">
                Some setup details are still updating. Refresh for the latest progress.
              </p>
            )}
            {nextStep && <div className="onboarding-mobile-action">{stepAction(nextStep)}</div>}
          </>
        )}
        renderDetail={(step) => (
          <>
            <header className="workspace-heading">
              <h2>{step.title}</h2>
              {step.status && <span className="workspace-status" data-tone={step.status.tone}>{step.status.label}</span>}
            </header>
            <p className="guide-detail-copy">{step.description}</p>
            {!step.complete && (step.prerequisite ? (
              <p className="text-muted small mb-0">{step.prerequisite}</p>
            ) : <footer className="workspace-actions">{stepAction(step)}</footer>)}
          </>
        )}
      />

      <section className="onboarding-explore workspace-surface" aria-labelledby="explore-tempvs">
        <div>
          <h2 id="explore-tempvs">Explore Tempvs</h2>
          <p>Find people, places, events, and the research behind them.</p>
        </div>
        <div className="onboarding-explore-actions">
          <Link className="btn btn-outline-secondary" to="/clubs">Clubs</Link>
          <Link className="btn btn-outline-secondary" to="/events">Events</Link>
          <Link className="btn btn-outline-secondary" to="/map">Map</Link>
          <Link className="btn btn-outline-secondary" to="/library">Library</Link>
        </div>
      </section>
    </main>
  );
}
