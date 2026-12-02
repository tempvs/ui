import React, { useCallback, useRef, useState } from "react";
import { Alert, Button, Form, Modal } from "react-bootstrap";
import { FaPlus, FaTrash } from "react-icons/fa";

import ConfirmationModal from "./ConfirmationModal";
import ThumbnailList, { ThumbnailEntry } from "./ThumbnailList";
import IconActionButton from "./IconActionButton";
import InlineEditableText from "./InlineEditableText";
import StackedImageGallery, { type GalleryImage } from "./StackedImageGallery";
import usePagedList, { type ListPage } from "../util/usePagedList";
import ProfileRelationshipPanel from "../profile/components/ProfileRelationshipPanel";
import "./PhotoAlbumsPanel.css";

type TargetType = "profile" | "club" | "event";
type Album = { id: string; name: string; description: string | null };
const PlusIcon = FaPlus as React.ComponentType;
const TrashIcon = FaTrash as React.ComponentType;

async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/images/albums${path}`, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers || {}) },
  });
  if (response.status === 204) return undefined as T;
  const body = (await response.json().catch(() => undefined)) as
    { message?: string } | undefined;
  if (!response.ok)
    throw new Error(body?.message || "Unable to update photo albums.");
  return body as T;
}

async function albumImages(id: string, nextToken?: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ limit: "20" });
  if (nextToken) query.set("nextToken", nextToken);
  const response = await fetch(`/api/images/album/${encodeURIComponent(id)}?${query}`, { signal });
  if (!response.ok) throw new Error("Unable to load album images.");
  return (await response.json()) as ListPage<GalleryImage>;
}

export default function PhotoAlbumsPanel({
  targetType,
  targetId,
  editable,
}: {
  targetType: TargetType;
  targetId: string | number;
  editable: boolean;
}) {
  const [covers, setCovers] = useState<Record<string, GalleryImage | null>>({});
  const [selected, setSelected] = useState<Album | null>(null);
  const [draft, setDraft] = useState({ name: "", description: "" });
  const [imageDrafts, setImageDrafts] = useState<Record<string, string>>({});
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<Album | null>(null);
  const [replacement, setReplacement] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);

  const readAlbums = useCallback((nextToken: string | undefined, signal: AbortSignal) => {
    const query = nextToken ? `?${new URLSearchParams({ nextToken })}` : "";
    return api<ListPage<Album>>(`/${targetType}/${encodeURIComponent(String(targetId))}${query}`, { signal });
  }, [targetId, targetType]);
  const albumsPage = usePagedList(readAlbums);
  const { items: albums, setItems: setAlbums } = albumsPage;

  const selectedId = selected?.id;
  const readImages = useCallback((nextToken: string | undefined, signal: AbortSignal) =>
    albumImages(selectedId!, nextToken, signal), [selectedId]);
  const photos = usePagedList(readImages, Boolean(selectedId));
  const { items: images, setItems: setImages } = photos;

  const openAlbum = (album: Album) => {
    setSelected(album);
    setDraft({ name: album.name, description: album.description || "" });
    setImageDrafts({});
    setError("");
  };

  const close = () => {
    if (busy) return;
    setCreating(false);
    setSelected(null);
    setError("");
  };

  const createAlbum = async () => {
    if (!draft.name.trim()) return;
    setBusy(true);
    setError("");
    try {
      const saved = await api<Album>("", {
        method: "POST",
        body: JSON.stringify({
          targetType,
          targetId: String(targetId),
          ...draft,
        }),
      });
      setAlbums((current) => [saved, ...current]);
      setSelected(saved);
      setImages([]);
      setImageDrafts({});
      setCreating(false);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const saveSelectedAlbum = async () => {
    if (!selected) return;
    const name = draft.name.trim();
    if (!name) {
      setError("Album name is required.");
      return;
    }
    if (
      name === selected.name &&
      (draft.description.trim() || null) === selected.description
    )
      return;
    setBusy(true);
    setError("");
    try {
      const saved = await api<Album>(`/${encodeURIComponent(selected.id)}`, {
        method: "PUT",
        body: JSON.stringify({ name, description: draft.description }),
      });
      setAlbums((current) =>
        current.map((album) => (album.id === saved.id ? saved : album)),
      );
      setSelected(saved);
      setDraft({ name: saved.name, description: saved.description || "" });
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const upload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    event.target.value = "";
    if (!picked || !selected) return;
    if (
      !["image/jpeg", "image/png", "image/gif"].includes(picked.type) ||
      picked.size > 20 * 1024 * 1024
    ) {
      setError("Choose a JPEG, PNG, or GIF image up to 20 MB.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const path = `/api/images/album/${encodeURIComponent(selected.id)}${
        replacement ? `/${encodeURIComponent(replacement)}` : ""
      }`;
      const intentResponse = await fetch(path, {
        method: replacement ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          replacement
            ? {
                replacement: {
                  fileName: picked.name,
                  contentType: picked.type,
                  byteSize: picked.size,
                },
              }
            : {
                fileName: picked.name,
                contentType: picked.type,
                byteSize: picked.size,
              },
        ),
      });
      const intent = (await intentResponse.json()) as {
        image?: GalleryImage;
        upload?: {
          method: string;
          url: string;
          headers: Record<string, string>;
        };
        message?: string;
      };
      if (!intentResponse.ok || !intent.upload)
        throw new Error(intent.message || "Unable to prepare image upload.");
      if (!intent.image)
        throw new Error("The image upload did not return image metadata.");
      const pendingImage: GalleryImage = {
        ...intent.image,
        resourceType: "album",
        resourceId: selected.id,
      };
      setImages((current) =>
        replacement
          ? current.some((image) => String(image.id) === replacement)
            ? current.map((image) =>
                String(image.id) === replacement ? pendingImage : image,
              )
            : [pendingImage, ...current]
          : [pendingImage, ...current],
      );
      setImageDrafts((current) => ({
        ...current,
        [String(pendingImage.id)]: pendingImage.description || "",
      }));
      setCovers((current) => ({ ...current, [selected.id]: pendingImage }));
      const stored = await fetch(intent.upload.url, {
        method: intent.upload.method,
        headers: intent.upload.headers,
        body: picked,
      });
      if (!stored.ok) throw new Error("The image could not be uploaded.");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
      setReplacement(undefined);
    }
  };

  const saveImageDescription = async (imageId: GalleryImage["id"]) => {
    if (!selected) return;
    try {
      const response = await fetch(
        `/api/images/album/${encodeURIComponent(selected.id)}/${encodeURIComponent(String(imageId))}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            description: imageDrafts[String(imageId)] || "",
          }),
        },
      );
      const body = (await response.json().catch(() => undefined)) as
        { image?: GalleryImage; message?: string } | undefined;
      if (!response.ok || !body?.image)
        throw new Error(body?.message || "Unable to save image description.");
      setImages((current) =>
        current.map((image) => (image.id === imageId ? body.image! : image)),
      );
    } catch (cause) {
      setError((cause as Error).message);
    }
  };

  const deleteImage = async (imageId: GalleryImage["id"]) => {
    if (!selected) return;
    setBusy(true);
    try {
      const response = await fetch(
        `/api/images/album/${encodeURIComponent(selected.id)}/delete`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ imageIds: [String(imageId)] }),
        },
      );
      if (!response.ok) throw new Error("Unable to delete image.");
      setImages((current) => current.filter((image) => image.id !== imageId));
      setCovers((current) => {
        if (current[selected.id]?.id !== imageId) return current;
        return { ...current, [selected.id]: images.find((image) => image.id !== imageId) ?? null };
      });
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const removeAlbum = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await api<void>(`/${encodeURIComponent(removing.id)}`, {
        method: "DELETE",
      });
      setAlbums((current) =>
        current.filter((album) => album.id !== removing.id),
      );
      setRemoving(null);
      setSelected(null);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ProfileRelationshipPanel
        title="Albums"
        items={albums}
        loaded={!albumsPage.loading || albums.length > 0}
        loadingMore={albumsPage.loading && albums.length > 0}
        error={albumsPage.error}
        onRetry={albumsPage.loadMore}
        filterPlaceholder="Filter albums"
        getSearchText={(album) => album.name}
        emptyText="No albums yet."
        noMatchesText="No albums match this filter."
        className="photo-albums-panel mt-4"
        headerAction={
          <>
            {albumsPage.hasMore && <Button size="sm" variant="outline-dark" disabled={albumsPage.loading} onClick={albumsPage.loadMore}>Load more albums</Button>}
            {editable && <IconActionButton
              title="Create photo album"
              size="1.8rem"
              fontSize=".75rem"
              onClick={() => {
                setDraft({ name: "", description: "" });
                setCreating(true);
                setError("");
              }}
            >
              <PlusIcon />
            </IconActionButton>}
          </>
        }
        renderItems={(visibleAlbums) => (
          <ThumbnailList items={visibleAlbums} getKey={album => album.id}
            renderItem={album => <ThumbnailEntry
                label={album.name}
                meta={album.description}
                image={{ ...covers[album.id], resourceType: "album", resourceId: album.id }}
                onClick={() => void openAlbum(album)}
            />} />
        )}
      />

      <Modal
        show={creating || selected !== null}
        onHide={close}
        size="lg"
        centered
        contentClassName="photo-album-modal-content"
      >
        <Modal.Header className="photo-album-modal-header">
          {selected ? (
            <Modal.Title as="div" className="photo-album-modal-title">
              <InlineEditableText
                editable={editable && !busy}
                value={draft.name}
                readOnlyValue={<strong>{selected.name}</strong>}
                onValueChange={(name) =>
                  setDraft((current) => ({ ...current, name }))
                }
                onBlur={() => void saveSelectedAlbum()}
                placeholder="Album name"
                textClassName="photo-album-modal-name fw-bold"
              />
            </Modal.Title>
          ) : (
            <Modal.Title>Create photo album</Modal.Title>
          )}
          {selected && editable && (
            <IconActionButton
              title="Delete album"
              size="2rem"
              fontSize=".8rem"
              disabled={busy}
              onClick={() => setRemoving(selected)}
            >
              <TrashIcon />
            </IconActionButton>
          )}
        </Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          {creating ? (
            <>
              <Form.Group className="mb-2">
                <Form.Control
                  value={draft.name}
                  maxLength={120}
                  placeholder="Album name"
                  aria-label="Album name"
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                />
              </Form.Group>
              <Form.Group className="mb-3">
                <Form.Control
                  as="textarea"
                  rows={2}
                  maxLength={2000}
                  placeholder="Description"
                  aria-label="Album description"
                  value={draft.description}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                />
              </Form.Group>
              <div className="d-flex justify-content-end mb-3">
                <Button
                  size="sm"
                  disabled={busy || !draft.name.trim()}
                  onClick={() => void createAlbum()}
                >
                  Create album
                </Button>
              </div>
            </>
          ) : selected ? (
            <div className="photo-album-modal-copy mb-3">
              <InlineEditableText
                editable={editable && !busy}
                value={draft.description}
                readOnlyValue={selected.description || "No description"}
                onValueChange={(description) =>
                  setDraft((current) => ({ ...current, description }))
                }
                onBlur={() => void saveSelectedAlbum()}
                placeholder="No description"
                placeholderDisplay
                textClassName="photo-album-modal-description"
              />
            </div>
          ) : null}
          {selected && (
            <>
              <StackedImageGallery
                mode="multiple"
                images={images.map((image) => ({
                  ...image,
                  resourceType: "album",
                  resourceId: selected.id,
                }))}
                title={selected.name}
                editable={editable}
                disabled={busy}
                editableDescription={editable && !busy}
                onAddImage={
                  editable
                    ? () => {
                        setReplacement(undefined);
                        file.current?.click();
                      }
                    : undefined
                }
                onReplaceImage={
                  editable
                    ? (image) => {
                        setReplacement(String(image.id));
                        file.current?.click();
                      }
                    : undefined
                }
                onDeleteImage={editable ? deleteImage : undefined}
                imageDrafts={imageDrafts}
                onDescriptionChange={(imageId, value) =>
                  setImageDrafts((current) => ({
                    ...current,
                    [String(imageId)]: value,
                  }))
                }
                onDescriptionBlur={(imageId) =>
                  void saveImageDescription(imageId)
                }
              />
              {photos.error && <Alert variant="danger">{photos.error} <Button variant="link" onClick={photos.loadMore}>Retry</Button></Alert>}
              {photos.loading && <p role="status">Loading photos…</p>}
              {photos.hasMore && <Button className="mt-3" size="sm" variant="outline-dark" disabled={photos.loading} onClick={photos.loadMore}>
                Load more photos
              </Button>}
              {editable && (
                <Form.Control
                  ref={file}
                  className="d-none"
                  type="file"
                  accept="image/jpeg,image/png,image/gif"
                  onChange={upload}
                  disabled={busy}
                />
              )}
            </>
          )}
        </Modal.Body>
      </Modal>
      <ConfirmationModal
        show={removing !== null}
        title="Delete photo album"
        message="Delete this album and all of its images?"
        confirmLabel="Delete"
        busy={busy}
        onHide={() => !busy && setRemoving(null)}
        onConfirm={() => void removeAlbum()}
      />
    </>
  );
}
