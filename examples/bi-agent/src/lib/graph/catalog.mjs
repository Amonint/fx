import catalog from './catalog.generated.json' with { type: 'json' }

export const INSIGHT_FIELDS = new Set(catalog.meta_ads_insights_common.map((f) => f.key))
export const OBJECT_FIELDS = new Set(catalog.meta_ad_objects.map((f) => f.key))
export const KNOWN_BREAKDOWNS = new Set(
  catalog.meta_ads_insights_common.filter((f) => f.category.includes('Desglose')).map((f) => f.key),
)

// Combinaciones de breakdowns permitidas (§5.3) que el mock puede servir.
export const ALLOWED_BREAKDOWNS = [
  'age', 'gender', 'age,gender', 'country', 'region', 'publisher_platform', 'device_platform',
  'publisher_platform,impression_device', 'publisher_platform,platform_position',
].map((s) => s.split(',').sort().join(','))
