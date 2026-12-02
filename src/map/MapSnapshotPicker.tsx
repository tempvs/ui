import usePagedList from "../util/usePagedList";
import { useState, type ComponentType } from "react";
import { Button, Modal } from "react-bootstrap";
import { FaGlobeAmericas as GlobeIcon, FaTimes as TimesIcon } from "react-icons/fa";
import { listMyMapSnapshots } from "./mapApi";
import MapReferenceAttachment, {
  type PublicMapReference,
} from "./MapReferenceAttachment";
const FaGlobeAmericas = GlobeIcon as ComponentType<{ "aria-hidden"?: boolean }>;
const FaTimes = TimesIcon as ComponentType<{ "aria-hidden"?: boolean }>;

export default function MapSnapshotPicker({ onSelect }: { onSelect: (reference: PublicMapReference) => void }) {
  const [show, setShow] = useState(false);
  const { items, loading, hasMore, error, loadMore } = usePagedList(listMyMapSnapshots, show);
  return <>
    <Button type="button" variant="outline-dark" size="sm" title="Attach saved map" aria-label="Attach saved map" onClick={() => setShow(true)}><FaGlobeAmericas aria-hidden /></Button>
    <Modal show={show} onHide={() => setShow(false)} centered><Modal.Header closeButton><Modal.Title>Saved maps</Modal.Title></Modal.Header><Modal.Body>
      {error && <p className="text-danger">{error} <Button variant="link" onClick={loadMore}>Retry</Button></p>}
      {!error && !loading && !hasMore && !items.length && <p className="text-muted mb-0">No saved maps yet. Save a map view first.</p>}
      {items.map((item) => <button type="button" className="w-100 text-start border rounded p-2 mb-2 bg-white" key={item.id} onClick={() => { onSelect(item.reference); setShow(false); }}><strong>{item.title}</strong><span className="d-block small text-muted">{item.reference.placeName || `${item.reference.latitude.toFixed(3)}, ${item.reference.longitude.toFixed(3)}`}</span></button>)}
      {loading && <p role="status">Loading saved maps…</p>}
      {hasMore && <Button size="sm" variant="outline-dark" disabled={loading} onClick={loadMore}>Load more saved maps</Button>}
    </Modal.Body></Modal>
  </>;
}

export function SelectedMapPreview({ reference, onRemove }: { reference: PublicMapReference; onRemove: () => void }) {
  return <div className="selected-map-preview" role="status"><div className="flex-grow-1"><MapReferenceAttachment reference={reference} /></div><Button type="button" variant="link" size="sm" className="p-0 align-self-start" onClick={onRemove} aria-label="Remove attached map"><FaTimes aria-hidden /></Button></div>;
}
