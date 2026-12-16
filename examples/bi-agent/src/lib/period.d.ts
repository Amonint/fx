export type Range = { since: string; until: string }
export type Period = Range & { preset: string; days: number }
export const TIME_ZONE: string
export const PERIODS: [string, string][]
export const DEFAULT_PERIOD: string
export function ecuadorToday(now?: Date): string
export function addDays(iso: string, n: number): string
export function daysBetween(since: string, until: string): number
export function resolveDatePreset(preset: string, range?: Partial<Range>, now?: Date): Range
export function resolvePeriod(preset?: string, range?: Partial<Range>, now?: Date): Period
export function previousPeriod(period: { since: string; days: number }): Range
