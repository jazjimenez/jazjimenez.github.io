/** True when the visitor asked their system for less motion. Read live, so changing the setting applies at once. */
export const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
