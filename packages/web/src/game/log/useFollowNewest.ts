import { useLayoutEffect, useRef, type RefObject } from 'react';

/** How close to the bottom, in pixels, still counts as reading the newest entry. */
const NEAR_BOTTOM = 48;

/**
 * Keeps a scrolling list at its newest entry as `changed` changes, unless the reader has scrolled up to read something
 * older (#209). Returns the ref for the scrolling element and its scroll handler.
 */
export function useFollowNewest(changed: unknown): { ref: RefObject<HTMLDivElement | null>; onScroll: () => void } {
  const ref = useRef<HTMLDivElement | null>(null);
  const following = useRef(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && following.current) el.scrollTop = el.scrollHeight;
  }, [changed]);
  const onScroll = () => {
    const el = ref.current;
    if (el) following.current = el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR_BOTTOM;
  };
  return { ref, onScroll };
}
