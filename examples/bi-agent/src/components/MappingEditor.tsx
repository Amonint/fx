// Editor del mapeo campaña -> programa (solo administrador). El cambio se guarda y se aplica al instante.
import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { NETWORK_NAMES } from '@/lib/model.mjs'
import { api, useApi } from '@/lib/useApi'
import { inputClass } from './session'

type Data = { campaigns: { network: string; account: string; id: string; name: string; nivel: string | null; programa: string; source: string; leads: number }[]; programs: { id: string; programa: string; nivel: string }[] }
const NONE = ''

export default function MappingEditor() {
  const { data, setData, error, setError } = useApi<Data>('/api/mapeo')
  const [saved, setSaved] = useState<string | null>(null)
  if (!data) return <p className="text-muted-foreground text-sm">{error ?? 'Cargando el mapeo…'}</p>
  const levels = [...new Set(data.programs.map((p) => p.nivel))]

  async function save(c: Data['campaigns'][number], programId: string, nivel: string) {
    try {
      setData(await api<Data>('/api/mapeo', 'PUT', { network: c.network, account: c.account, id: c.id, programa_id: programId || null, nivel }))
      setError(null); setSaved(`Guardado: ${c.name}`)
    } catch (e) { setSaved(null); setError((e as Error).message) }
  }
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Mapeo de campañas a programa</CardTitle></CardHeader>
      <CardContent className="space-y-2">
        <p className="text-muted-foreground text-xs">Dice a qué nivel y programa pertenece cada campaña. «inferido del nombre» es una suposición: confírmala. El nivel de un programa elegido manda sobre el nivel escrito.</p>
        {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
        <p role="status" className="text-muted-foreground text-xs">{saved}</p>
        <div className="max-h-96 overflow-auto"><table className="w-full text-sm">
          <thead><tr className="text-muted-foreground text-xs">{['Campaña', 'Red', 'Origen', 'Nivel', 'Programa'].map((h) => <th key={h} scope="col" className="px-2 py-1 text-left font-medium">{h}</th>)}</tr></thead>
          <tbody>{data.campaigns.map((c) => {
            const program = data.programs.find((p) => p.programa === c.programa)
            return (
              <tr key={`${c.network}|${c.account}|${c.id}`} className="border-border border-t">
                <th scope="row" className="px-2 py-1 text-left font-medium">{c.name}</th>
                <td className="px-2">{NETWORK_NAMES[c.network as keyof typeof NETWORK_NAMES]}</td>
                <td className="text-muted-foreground px-2 text-xs">{c.source}</td>
                <td className="px-2"><select aria-label={`Nivel de ${c.name}`} className={`${inputClass} w-auto`} value={c.nivel ?? NONE} disabled={!!program} onChange={(e) => save(c, NONE, e.target.value)}>
                  {!c.nivel && <option value={NONE}>sin nivel</option>}{levels.map((l) => <option key={l} value={l}>{l}</option>)}</select></td>
                <td className="px-2"><select aria-label={`Programa de ${c.name}`} className={`${inputClass} w-auto`} value={program?.id ?? NONE} onChange={(e) => save(c, e.target.value, c.nivel ?? levels[0])}>
                  <option value={NONE}>Marca o genérica</option>{data.programs.map((p) => <option key={p.id} value={p.id}>{p.programa}</option>)}</select></td>
              </tr>
            )
          })}</tbody>
        </table></div>
      </CardContent>
    </Card>
  )
}
