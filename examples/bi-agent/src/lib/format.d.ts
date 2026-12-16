type Value = number | null | undefined
export function number(v: Value, decimals?: number): string
export function count(v: Value): string
export function money(v: Value, decimals?: number): string
export function percent(part: Value, whole: Value): string
export function when(iso: string | null | undefined): string
export function dayLabel(iso: string): string
export function shortDate(iso: string): string
export function dateRange(range: { since: string; until: string }): string
