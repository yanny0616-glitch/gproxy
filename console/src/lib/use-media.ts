import { useSyncExternalStore } from "react"

/**
 * Whether a media query matches, kept current as the viewport changes.
 *
 * Used where a layout has to render a different tree rather than restyle the
 * same one: two trees hidden from each other by CSS would put every row in
 * the DOM twice. An environment without `matchMedia` reads as not matching.
 */
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (listener) => {
      if (typeof window === "undefined" || !window.matchMedia) return () => {}
      const media = window.matchMedia(query)
      media.addEventListener("change", listener)
      return () => media.removeEventListener("change", listener)
    },
    () => typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(query).matches,
    () => false,
  )
}

/** Below Tailwind's `md`: a phone, where a wide table becomes a list of cards. */
export const NARROW = "(max-width: 47.9375rem)"
