# Jerarquías soportadas por red

| Red | Niveles (nombres originales) | Fuente |
|---|---|---|
| Meta Ads | `ad_account → campaign → adset → ad → adcreative`; `custom_audience` bajo cuenta | `meta.md` |
| Instagram | `ig_user → media` (sin niveles publicitarios; Instagram Ads vive en Meta) | `instagram.md` |
| TikTok | `advertiser → campaign → adgroup → ad` | `tiktok.md` |
| LinkedIn | `adAccount → adCampaignGroup → adCampaign → creative` | `linkedin.md` |
| X | `account → campaign → line_item → promoted_tweet`; `funding_instrument` bajo cuenta | `x.md` |

No equivalencias forzadas: `adgroup` (TikTok) y `line_item` (X) no son `adset`; `adCampaignGroup` no es `campaign`. Meta no es el esquema común.
