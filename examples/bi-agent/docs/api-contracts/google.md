# Google Ads (simulado)

Google Ads es pauta pagada (búsqueda, display, video), no una red social. El mock está en `src/lib/mock/ad-sources.mjs` y entrega filas con la forma de un informe GAQL sobre `ad_group_ad`:

| Campo | Notas |
|---|---|
| `customer.id`, `customer.descriptiveName`, `customer.currencyCode` | cuenta |
| `campaign.id`, `campaign.name`, `campaign.advertisingChannelType` | `SEARCH` o `DISPLAY` |
| `adGroup.id`, `adGroup.name`, `adGroupAd.ad.id`, `adGroupAd.ad.name` | jerarquía |
| `segments.date` | día en la zona de la cuenta |
| `metrics.costMicros` | texto, en millonésimas de la moneda |
| `metrics.impressions`, `metrics.clicks` | texto |
| `metrics.conversions` | número |

Para el cruce con el CRM, los formularios deben capturar `{campaignid}`, `{creative}` y el `gclid` (parámetros ValueTrack). El conector real debe pasar `assertContract` de `src/lib/connectors.mjs`.
