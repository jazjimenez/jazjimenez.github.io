/**
 * Pauses the welcome page's slow camera drift without re-rendering React (which would hitch the
 * scroll animation). The landing page sets `paused`; the camera rig reads it every frame and
 * registers `wake` so drawing can restart. Kept dependency-free so App can import it cheaply.
 */
export const landingMotion: { paused: boolean; wake: (() => void) | null; textRight: number } = { paused: false, wake: null, textRight: 0 }

/** Where the welcome page's poster and text end (px from the left): the room is framed in the space to the right. */
export function setLandingTextRight(px: number) {
  if (Math.abs(landingMotion.textRight - px) < 1) return
  landingMotion.textRight = px
  landingMotion.wake?.()
}

export function setLandingPaused(paused: boolean) {
  if (landingMotion.paused === paused) return
  landingMotion.paused = paused
  if (!paused) landingMotion.wake?.()
}
