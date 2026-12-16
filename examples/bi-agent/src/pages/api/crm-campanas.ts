// Campañas de HubSpot: alcance, avance de los destinatarios y cruce inverso hacia los anuncios (?id=).
import type { APIRoute } from 'astro'
import { crmCampaignOrigins, crmCampaigns } from '../../lib/crmCampaigns.mjs'

export const prerender = false

export const GET: APIRoute = ({ url }) => {
  try {
    const q = Object.fromEntries(url.searchParams)
    if (q.id) {
      const origins = crmCampaignOrigins(q.id, q)
      return origins ? Response.json(origins) : Response.json({ error: 'No existe esa campaña del CRM.' }, { status: 404 })
    }
    return Response.json(crmCampaigns(q))
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
}
