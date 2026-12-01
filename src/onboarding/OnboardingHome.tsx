import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button } from "react-bootstrap";
import { Link, useNavigate } from "react-router-dom";

import { getFollowedClubs, getProfileClubs } from "../club/clubApi";
import { getFollowedEvents, getParticipatingEvents } from "../event/eventApi";
import {
  getClubProfiles,
  getFollowingProfiles,
  getOnboardingStatus,
  getUserProfileByUserId,
} from "../profile/profileApi";
import { getGroupItemsByIds, getGroupItemsPage, getProfileStash } from "../profile/stashApi";
import type { Profile } from "../profile/profileTypes";
import Spinner from "../component/Spinner";
import WallPage from "../wall/WallPage";
import OnboardingProgress from "./OnboardingProgress";
import GuideWorkspace from "./GuideWorkspace";
import { profileSetupPath } from "./profileSetupPath";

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

const setupReturnQuery = `returnTo=${encodeURIComponent(profileSetupPath)}`;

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

export default function OnboardingHome({ userId, showSetup = false }: { userId: string; showSetup?: boolean }) {
  const navigate = useNavigate();
  const [status, setStatus] = useState<OnboardingStatus>(emptyStatus);
  const [personas, setPersonas] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [findingItem, setFindingItem] = useState(false);
  const [evidenceError, setEvidenceError] = useState("");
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
      const [nextStatus, nextProfiles] = await Promise.all([
        getOnboardingStatus().catch(() => loadStatus(userId)),
        showSetup ? getClubProfiles(userId) : Promise.resolve([]),
      ]);
      if (request !== statusRequest.current) return;
      setStatus(nextStatus);
      setPersonas(nextProfiles.filter((profile) => profile.type === "CLUB"));
    } catch {
      if (request === statusRequest.current) {
        setError("We could not load your setup progress.");
      }
    } finally {
      if (request === statusRequest.current) setLoading(false);
    }
  }, [showSetup, userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const persona = personas[0] || null;
  const steps: Step[] = [
      {
        id: "persona",
        title: "Add a reenactment profile",
        description: "Create a persona for a period, impression, or group.",
        action: "Create reenactment profile",
        to: `/profile?setup=persona&${setupReturnQuery}`,
        complete: status.personaCount > 0,
      },
      {
        id: "item",
        title: "Add an item",
        description: "Document a piece of your kit in a collection.",
        action: "Add an item",
        to: persona ? `/stash/${persona.alias || persona.id}?setup=item&${setupReturnQuery}` : undefined,
        prerequisite: status.personaCount === 0 ? "Create a reenactment profile first."
          : showSetup && !persona ? "Refresh to load your reenactment profile." : undefined,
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

  const openSourcePicker = async () => {
    const request = ++itemRequest.current;
    setFindingItem(true);
    setEvidenceError("");
    try {
      const target = await findItemToSource(personas);
      if (request !== itemRequest.current) return;
      if (target) {
        const profileId = target.profile.alias || target.profile.id;
        navigate(`/stash/${profileId}/items/${target.item.id}?setup=source&${setupReturnQuery}`);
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

  if (!showSetup) {
    return (
      <WallPage
        userId={userId}
        emptyContent={<WallSuggestions />}
        headerActions={(
          <div className="onboarding-wall-header-actions">
            {!loading && !error && !status.partial && !ready && (
              <OnboardingProgress completed={completeSteps} total={steps.length} label="Profile setup" countLabel="steps complete" compact showPercentage={false} />
            )}
            <Link className="btn btn-outline-dark btn-sm" to={profileSetupPath}>Profile setup</Link>
          </div>
        )}
      />
    );
  }

  const heading = (
    <header className="onboarding-heading workspace-heading">
      <div>
        <h1>Set up your Tempvs home</h1>
        <p>Build a reenactment profile, document your kit, and find your community. You can finish setup anytime.</p>
      </div>
      <Link className="btn btn-outline-dark" to="/">Back to Wall</Link>
    </header>
  );

  if (loading || error) {
    return (
      <main className="onboarding-home px-4 px-xl-5 pb-4">
        {heading}
        {loading ? <Spinner size="sm" /> : (
          <Alert variant="warning">
            {error} <Button variant="link" className="p-0 align-baseline" onClick={() => void refresh()}>Try again</Button>
          </Alert>
        )}
      </main>
    );
  }

  return (
    <main className="onboarding-home px-4 px-xl-5 pb-4">
      {heading}
      {evidenceError && <Alert variant="warning" role="alert">{evidenceError}</Alert>}
      {ready && <p className="onboarding-ready workspace-surface" role="status">Profile setup complete.</p>}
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
