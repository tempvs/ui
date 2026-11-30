import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button, Col, OverlayTrigger, Row } from "react-bootstrap";
import { FormattedMessage } from "react-intl";
import { Link, useLocation } from "react-router-dom";

import HoverPopover from "../../component/HoverPopover";
import Spinner from "../../component/Spinner";
import { getErrorMessage } from "../../util/errors";
import PeriodTile from "../PeriodTile";
import {
  getLibraryViewer,
  getWelcome,
  LibraryViewer,
  LibraryWelcome,
  updateRoleRequest,
} from "../libraryApi";
import LibrarySectionHeader from "../components/LibrarySectionHeader";
import LibraryJourney, {
  LibraryHint,
  libraryPeriodsPath,
  useLibraryJourneyViewer,
} from "../onboarding/LibraryJourney";
import { PERIODS } from "../libraryShared";
import {
  canAccessLibraryAdministration,
  canEditSource,
  getPrimaryRoleMeta,
} from "../libraryRoles";

export default function LibraryLandingPage() {
  const { hash, key } = useLocation();
  const periodGrid = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [welcome, setWelcome] = useState<LibraryWelcome | null>(null);
  const [userInfo, setUserInfo] = useState<LibraryViewer>(null);
  useLibraryJourneyViewer(userInfo);
  const [error, setError] = useState<string | null>(null);
  const [savingRole, setSavingRole] = useState(false);

  useEffect(() => {
    if (hash === "#library-periods") periodGrid.current?.focus();
  }, [hash, key]);

  const loadWelcome = async () => {
    setLoading(true);
    setError(null);

    try {
      // Refreshing role claims must finish before the welcome request is sent,
      // otherwise a just-granted administrator sees the stale public panel.
      const viewer = await getLibraryViewer({ refreshRoles: true });
      const result = await getWelcome();
      if (!result.ok) {
        throw new Error("Unable to load the library welcome panel.");
      }

      setWelcome(result.data);
      setUserInfo(viewer);
    } catch (fetchError) {
      setError(getErrorMessage(fetchError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWelcome();
  }, []);

  const handleRoleAction = async (role: string, pending: boolean) => {
    setSavingRole(true);
    setError(null);
    const method = pending ? "DELETE" : "POST";

    try {
      const [result, viewer] = await Promise.all([
        updateRoleRequest(role, method),
        getLibraryViewer(),
      ]);
      if (!result.ok) {
        throw new Error("Unable to update the role request.");
      }

      setWelcome(result.data);
      setUserInfo(viewer);
    } catch (fetchError) {
      setError(getErrorMessage(fetchError));
    } finally {
      setSavingRole(false);
    }
  };

  const periods = useMemo(
    () => PERIODS.map((period) => period.toLowerCase()),
    [],
  );
  const roleMeta = getPrimaryRoleMeta(userInfo);
  // Keep the entry-point action visible for an authenticated regular member
  // even while a stale/public welcome response is being refreshed. The write
  // API remains authoritative and only accepts the next eligible role.
  const roleRequests = welcome?.roleRequests?.length
    ? welcome.roleRequests
    : userInfo && !roleMeta
      ? [
          {
            role: "LIBRARY_SCRIBE",
            label: "Request Scribe access",
            description: "Create sources and upload supporting images.",
            pending: false,
          },
        ]
      : [];

  const accessContent = loading ? (
    <div className="py-1">
      <Spinner />
    </div>
  ) : (
    <div className="d-flex align-items-center justify-content-center gap-2 flex-wrap">
      {roleMeta && (
        <OverlayTrigger
          trigger={["hover", "focus"]}
          placement="bottom"
          overlay={<HoverPopover text="" default={roleMeta.description} />}
        >
          <span
            className="fw-semibold"
            style={{ fontSize: "0.95rem", cursor: "default" }}
          >
            {roleMeta.label}
          </span>
        </OverlayTrigger>
      )}
      {canEditSource(userInfo) && (
        <LibraryHint
          topic="status"
          priority={20}
          message="Open Pending proposals to review submissions. A source's Changesets also shows closed and published proposals."
        >
          <Link to="/library/proposals" className="btn btn-outline-dark btn-sm">
            Pending proposals
          </Link>
        </LibraryHint>
      )}
      {(welcome?.adminPanelAvailable ||
        canAccessLibraryAdministration(userInfo)) && (
        <LibraryHint
          topic="members"
          priority={30}
          message="Manage Library membership and role requests here. Access depends on your Library role."
        >
          <Link to="/library/admin" className="btn btn-dark btn-sm">
            Open Library administration
          </Link>
        </LibraryHint>
      )}
      {roleRequests.map((request) => (
        <div className="d-flex align-items-center gap-2 flex-wrap" key={request.role}>
          {request.pending && <span className="small" role="status">{request.label.replace(/^Request /i, "")} pending</span>}
          <OverlayTrigger
            trigger={["hover", "focus"]}
            placement="bottom"
            overlay={<HoverPopover text="" default={request.description} />}
          >
            <Button
              variant="outline-dark"
              size="sm"
              disabled={savingRole}
              onClick={() => handleRoleAction(request.role, request.pending)}
            >
              {request.pending ? "Cancel request" : request.label}
            </Button>
          </OverlayTrigger>
        </div>
      ))}
    </div>
  );

  return (
    <div className="page-layout-content px-4 px-xl-5 pb-4">
      <LibrarySectionHeader
        title="LIBRARY"
        subtitle={null}
        period={null}
        variant="landing"
        middleContent={accessContent}
      />
      {error && (
        <div className="tempvs-plain-message text-danger mt-3">{error}</div>
      )}
      <Row className="g-4 align-items-start">
        <Col lg={12}>
          <div className="d-flex flex-column gap-3">
            <header className="library-catalogue-heading">
              <div>
                <h1 className="mb-2">
                  <FormattedMessage id="periods.title" defaultMessage="Historical periods" />
                </h1>
                <p className="text-muted small mb-0">
                  Explore historical sources and images by era. Periods follow mainly European conventions and can overlap.
                </p>
              </div>
              <Link className="btn btn-dark" to={libraryPeriodsPath}>Browse periods</Link>
            </header>
            <LibraryJourney recommendTopic />
            <Row className="g-3" id="library-periods" ref={periodGrid} tabIndex={-1} role="region" aria-label="Browse historical periods">
              {periods.map((period) => (
                <Col md={6} xl={4} key={period}>
                  <LibraryHint
                    topic="browse"
                    priority={5}
                    enabled={period === periods[0]}
                    message="Choose a period to search its sources by name, type, dates, and location."
                    className="library-hint-block"
                  >
                    <Link
                      to={`/library/period/${period}`}
                      className="text-decoration-none text-reset"
                    >
                      <PeriodTile period={period} />
                    </Link>
                  </LibraryHint>
                </Col>
              ))}
            </Row>
          </div>
        </Col>
      </Row>
    </div>
  );
}
