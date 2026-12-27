// Readers for untrusted JSON.
export const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
export const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
export const text = (value: unknown): string | null => typeof value === 'string' && value.trim() ? value.trim() : null
