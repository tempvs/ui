import { useEffect, useRef, useState } from "react";

export type ListPage<T> = { content: T[]; nextToken?: string | null };

/** Load one page at a time and discard responses from superseded lists. */
export default function usePagedList<T>(
  readPage: (nextToken: string | undefined, signal: AbortSignal) => Promise<ListPage<T>>,
  enabled = true,
  revision: string | number = 0,
) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const loadMore = useRef<() => void>(() => undefined);

  useEffect(() => {
    const controller = new AbortController();
    let nextToken: string | undefined;
    let inFlight = false;
    let exhausted = false;
    setItems([]);
    setHasMore(false);
    setError("");
    setLoading(enabled);

    const load = async () => {
      if (!enabled || inFlight || exhausted || controller.signal.aborted) return;
      inFlight = true;
      setLoading(true);
      setError("");
      try {
        const page = await readPage(nextToken, controller.signal);
        if (controller.signal.aborted) return;
        if (page.nextToken && page.nextToken === nextToken)
          throw new Error("The list did not advance. Try again.");
        setItems((current) => [...current, ...page.content]);
        nextToken = page.nextToken || undefined;
        exhausted = !nextToken;
        setHasMore(!exhausted);
      } catch (cause) {
        if (!controller.signal.aborted) setError((cause as Error).message);
      } finally {
        inFlight = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    loadMore.current = () => void load();
    void load();
    return () => controller.abort();
  }, [enabled, readPage, revision]);

  return { items, setItems, loading, hasMore, error, loadMore: () => loadMore.current() };
}
