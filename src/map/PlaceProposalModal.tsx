import { useEffect, useState } from "react";
import { Alert, Button, Form, Modal } from "react-bootstrap";

import AliasHelp from "../component/AliasHelp";
import AliasInput from "../component/AliasInput";
import {
  amendMapPlaceProposal,
  findLikelyDuplicateMapPlaces,
  proposeMapPlace,
  type MapPlace,
  type MapPlaceProposalRecord,
} from "./mapApi";
import ProposalActivityPanel from "./ProposalActivityPanel";

type PlaceProposalModalProps = {
  show: boolean;
  initialLatitude?: string;
  initialLongitude?: string;
  proposal?: MapPlaceProposalRecord | null;
  onSubmitted?: (proposal: MapPlaceProposalRecord) => void;
  onHide: () => void;
};

/** A small canonical vocabulary makes common shared-place proposals
 * interoperable (notably a source's HELD_AT museum/archive). The input stays
 * extensible because historical geography has valid feature types outside this
 * first vocabulary and reviewers remain the publication gate. */
const RECOMMENDED_FEATURE_TYPES = [
  "SETTLEMENT",
  "HISTORIC_SETTLEMENT",
  "SITE",
  "MUSEUM",
  "ARCHIVE",
  "REPOSITORY",
  "COLLECTION",
  "REGION",
  "COUNTRY",
  "CONTINENT",
] as const;

/** A small, deliberate point-only proposal form. Place geometry is not yet
 * user-editable; every proposal is reviewed before becoming searchable. */
export default function PlaceProposalModal({
  show,
  initialLatitude = "",
  initialLongitude = "",
  proposal = null,
  onSubmitted,
  onHide,
}: PlaceProposalModalProps) {
  const [name, setName] = useState(proposal?.canonicalName ?? "");
  const [featureType, setFeatureType] = useState(
    proposal?.featureType ?? "SETTLEMENT",
  );
  const [latitude, setLatitude] = useState(
    proposal ? String(proposal.latitude) : initialLatitude,
  );
  const [longitude, setLongitude] = useState(
    proposal ? String(proposal.longitude) : initialLongitude,
  );
  const [description, setDescription] = useState(proposal?.description ?? "");
  const [note, setNote] = useState(proposal?.proposalNote ?? "");
  const [citationUrl, setCitationUrl] = useState(proposal?.citationUrl ?? "");
  const [urlAlias, setUrlAlias] = useState(proposal?.alias ?? "");
  const [aliases, setAliases] = useState(placeAliases(proposal));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [duplicates, setDuplicates] = useState<MapPlace[]>([]);

  useEffect(() => {
    if (!show) return;
    setName(proposal?.canonicalName ?? "");
    setFeatureType(proposal?.featureType ?? "SETTLEMENT");
    setLatitude(proposal ? String(proposal.latitude) : initialLatitude);
    setLongitude(proposal ? String(proposal.longitude) : initialLongitude);
    setDescription(proposal?.description ?? "");
    setNote(proposal?.proposalNote ?? "");
    setCitationUrl(proposal?.citationUrl ?? "");
    setUrlAlias(proposal?.alias ?? "");
    setAliases(placeAliases(proposal));
    setError("");
    setSubmitted(false);
    setDuplicates([]);
  }, [initialLatitude, initialLongitude, proposal, show]);

  useEffect(() => {
    const parsedLatitude = Number(latitude);
    const parsedLongitude = Number(longitude);
    const normalizedName = name.trim();
    if (
      !show ||
      normalizedName.length < 2 ||
      !latitude.trim() ||
      !longitude.trim() ||
      !Number.isFinite(parsedLatitude) ||
      parsedLatitude < -90 ||
      parsedLatitude > 90 ||
      !Number.isFinite(parsedLongitude) ||
      parsedLongitude < -180 ||
      parsedLongitude > 180
    ) {
      setDuplicates([]);
      return;
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      void findLikelyDuplicateMapPlaces(
        normalizedName,
        parsedLatitude,
        parsedLongitude,
        controller.signal,
      )
        .then(setDuplicates)
        .catch(() => {
          if (!controller.signal.aborted) setDuplicates([]);
        });
    }, 350);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [latitude, longitude, name, show]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsedLatitude = Number(latitude);
    const parsedLongitude = Number(longitude);
    if (!name.trim() || !featureType.trim() || note.trim().length < 8) {
      setError("Name, type, and an 8-character proposal note are required.");
      return;
    }
    if (
      !latitude.trim() ||
      !longitude.trim() ||
      !Number.isFinite(parsedLatitude) ||
      parsedLatitude < -90 ||
      parsedLatitude > 90 ||
      !Number.isFinite(parsedLongitude) ||
      parsedLongitude < -180 ||
      parsedLongitude > 180
    ) {
      setError("Enter a valid latitude and longitude.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const values = {
        canonicalName: name.trim(),
        featureType: featureType.trim(),
        note: note.trim(),
        latitude: parsedLatitude,
        longitude: parsedLongitude,
        ...(description.trim() ? { description: description.trim() } : {}),
        citationUrl: citationUrl.trim(),
        ...(urlAlias.trim() ? { alias: urlAlias.trim() } : {}),
        ...(aliases.trim()
          ? {
              aliases: aliases
                .split(",")
                .map((value) => value.trim())
                .filter(Boolean),
            }
          : {}),
      };
      const saved = proposal
        ? await amendMapPlaceProposal(proposal.id, values)
        : await proposeMapPlace(values);
      onSubmitted?.(saved);
      setSubmitted(true);
    } catch (caught) {
      setError((caught as Error).message || "Unable to submit the proposal.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal show={show} onHide={onHide} centered>
      <Modal.Header closeButton>
        <Modal.Title>
          {proposal ? "Amend place proposal" : "Propose a place"}
        </Modal.Title>
      </Modal.Header>
      <Form onSubmit={submit}>
        <Modal.Body>
          {submitted ? (
            <Alert variant="success" className="mb-0">
              {proposal ? "Resubmitted for review." : "Submitted for review."}{" "}
              It will appear in public place search once approved.
            </Alert>
          ) : (
            <>
              <p className="small text-muted">
                Proposals are points. Use the coordinates for the town, site,
                museum, or other shared place—not a private address.
              </p>
              <Form.Group className="mb-2">
                <Form.Label>Name</Form.Label>
                <Form.Control
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={200}
                  required
                />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Type</Form.Label>
                <Form.Control
                  value={featureType}
                  onChange={(event) => setFeatureType(event.target.value)}
                  list="map-place-feature-types"
                  placeholder="Settlement, museum, historic site…"
                  maxLength={80}
                  required
                />
                <datalist id="map-place-feature-types">
                  {RECOMMENDED_FEATURE_TYPES.map((type) => (
                    <option key={type} value={type} />
                  ))}
                </datalist>
                <Form.Text className="text-muted">
                  Choose a common type or enter a more precise one; every
                  proposed shared place is reviewed before publication.
                </Form.Text>
              </Form.Group>
              <div className="d-flex gap-2">
                <Form.Group className="mb-2 flex-fill">
                  <Form.Label>Latitude</Form.Label>
                  <Form.Control
                    value={latitude}
                    onChange={(event) => setLatitude(event.target.value)}
                    inputMode="decimal"
                    required
                  />
                </Form.Group>
                <Form.Group className="mb-2 flex-fill">
                  <Form.Label>Longitude</Form.Label>
                  <Form.Control
                    value={longitude}
                    onChange={(event) => setLongitude(event.target.value)}
                    inputMode="decimal"
                    required
                  />
                </Form.Group>
              </div>
              <Form.Group className="mb-2">
                <Form.Label>Other names</Form.Label>
                <Form.Control
                  value={aliases}
                  onChange={(event) => setAliases(event.target.value)}
                  placeholder="Comma-separated aliases"
                />
              </Form.Group>
              <Form.Group controlId="place-proposal-url-alias" className="mb-2">
                <div className="d-flex align-items-center gap-1 mb-2">
                  <Form.Label className="mb-0">URL alias (optional)</Form.Label>
                  <AliasHelp kind="place" />
                </div>
                <Form.Control
                  as={AliasInput}
                  value={urlAlias}
                  onChange={(event) => setUrlAlias(event.target.value)}
                  placeholder="rome-italy"
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  maxLength={96}
                />
                <Form.Text className="text-muted">
                  Lowercase letters, numbers, and hyphens.
                </Form.Text>
              </Form.Group>
              <Form.Group>
                <Form.Label>Description</Form.Label>
                <Form.Control
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={1000}
                />
              </Form.Group>
              <Form.Group className="mt-2">
                <Form.Label>Why is this a distinct place?</Form.Label>
                <Form.Control
                  as="textarea"
                  rows={2}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Explain the source, significance, or why this is not a duplicate."
                  minLength={8}
                  maxLength={2000}
                  required
                />
              </Form.Group>
              <Form.Group className="mt-2">
                <Form.Label>Evidence URL (optional)</Form.Label>
                <Form.Control
                  type="url"
                  value={citationUrl}
                  onChange={(event) => setCitationUrl(event.target.value)}
                  placeholder="https://…"
                  maxLength={2048}
                />
              </Form.Group>
              {proposal && (
                <ProposalActivityPanel
                  proposalId={proposal.id}
                  proposalName={proposal.canonicalName}
                />
              )}
              {duplicates.length > 0 && (
                <Alert className="mt-3 mb-0" variant="warning">
                  <strong>
                    Possible existing place{duplicates.length > 1 ? "s" : ""}:
                  </strong>{" "}
                  {duplicates.map((place) => place.canonicalName).join(", ")}.{" "}
                  Search the map before submitting a duplicate.
                </Alert>
              )}
              {error && (
                <Alert className="mt-3 mb-0" variant="danger">
                  {error}
                </Alert>
              )}
            </>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={onHide}>
            {submitted ? "Done" : "Cancel"}
          </Button>
          {!submitted && (
            <Button type="submit" variant="dark" disabled={saving}>
              {saving
                ? proposal
                  ? "Saving…"
                  : "Submitting…"
                : proposal
                  ? "Resubmit for review"
                  : "Submit for review"}
            </Button>
          )}
        </Modal.Footer>
      </Form>
    </Modal>
  );
}

function placeAliases(proposal: MapPlaceProposalRecord | null): string {
  return (
    proposal?.names
      ?.filter((entry) => !entry.preferred)
      .map((entry) => entry.value)
      .join(", ") ?? ""
  );
}
