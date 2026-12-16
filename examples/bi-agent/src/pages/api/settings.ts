import { getUserSettings, saveUserSettings } from '../../lib/userSettings.mjs'

export const prerender = false

export function GET() {
  return Response.json(getUserSettings())
}

export async function PUT({ request }: { request: Request }) {
  try {
    return Response.json(saveUserSettings(await request.json()))
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 400 })
  }
}
