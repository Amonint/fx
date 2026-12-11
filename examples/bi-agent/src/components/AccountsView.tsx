export type Account = { id: string; network: 'meta' | 'instagram' | 'tiktok' | 'linkedin' | 'x'; name: string }

export const accounts: Account[] = [
  { id: 'meta', network: 'meta', name: 'Meta Ads — Cuenta demo' },
  { id: 'instagram', network: 'instagram', name: 'Instagram — Cuenta demo' },
  { id: 'tiktok', network: 'tiktok', name: 'TikTok Ads — Cuenta demo' },
  { id: 'linkedin', network: 'linkedin', name: 'LinkedIn Ads — Cuenta demo' },
  { id: 'x', network: 'x', name: 'X Ads — Cuenta demo' },
]
