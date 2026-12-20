/** A return that can be shown: nonfinite values become null. */
export function finiteReturn(value: number | null): number | null {
  return value !== null && Number.isFinite(value) ? value : null
}
