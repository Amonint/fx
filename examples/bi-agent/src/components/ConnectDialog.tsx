import { useEffect, useState } from 'react'
import { ArrowLeft, Check, Lock } from 'lucide-react'
import BrandLogo from './BrandLogo'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { addConnection, type ConnBrand } from '@/lib/connectionsStore'
import { cn } from '@/lib/utils'

const meta: Record<ConnBrand, { title: string; subtitle: string; steps: string[]; accounts: { name: string; id: string; extra: string }[] }> = {
  meta: { title: 'Meta Ads', subtitle: 'Oderbiz Business · Meta', steps: ['Autorizar', 'Elegir negocio', 'Elegir cuentas', 'Sincronización'], accounts: [
    { name: 'Cuenta Posgrados', id: 'act_1234567890', extra: 'USD · Guayaquil' }, { name: 'Cuenta Pregrado', id: 'act_2345678901', extra: 'USD · Guayaquil' }, { name: 'Cuenta Corporativa', id: 'act_3456789012', extra: 'USD · Bogotá' }] },
  instagram: { title: 'Instagram', subtitle: '@oderbiz · Perfil profesional', steps: ['Autorizar', 'Elegir página', 'Elegir perfil', 'Sincronización'], accounts: [
    { name: '@oderbiz', id: '17841400000001', extra: 'Perfil profesional' }, { name: '@oderbiz.posgrados', id: '17841400000002', extra: 'Perfil profesional' }] },
  whatsapp: { title: 'WhatsApp Business', subtitle: 'Oderbiz Mensajería · Cloud API', steps: ['Autorizar', 'Elegir negocio', 'Elegir número', 'Sincronización'], accounts: [
    { name: '+593 99 123 4567', id: 'waba_100200300', extra: 'Cloud API' }, { name: '+593 98 765 4321', id: 'waba_100200301', extra: 'Cloud API' }] },
  tiktok: { title: 'TikTok Ads', subtitle: 'Oderbiz · TikTok for Business', steps: ['Autorizar', 'Elegir negocio', 'Elegir cuentas', 'Sincronización'], accounts: [
    { name: 'Oderbiz TikTok', id: '7000000000001', extra: 'USD · Advertiser' }] },
  linkedin: { title: 'LinkedIn Ads', subtitle: 'Oderbiz S.A. · Campaign Manager', steps: ['Autorizar', 'Elegir organización', 'Elegir cuentas', 'Sincronización'], accounts: [
    { name: 'Oderbiz Ads', id: 'urn:li:sponsoredAccount:100000001', extra: 'USD · Cuenta publicitaria' }] },
  x: { title: 'X Ads', subtitle: '@oderbiz · X Ads', steps: ['Autorizar', 'Elegir cuenta', 'Elegir cuentas', 'Sincronización'], accounts: [
    { name: '@oderbiz Ads', id: '18ce54d4x5t', extra: 'Cuenta publicitaria' }] },
  db: { title: 'Base de datos', subtitle: 'Repositorio corporativo', steps: ['Conexión', 'Sincronización'], accounts: [] },
}

export default function ConnectDialog({ brand, onClose }: { brand: ConnBrand | null; onClose: () => void }) {
  const [step, setStep] = useState(0)
  const [picked, setPicked] = useState<string[]>([])
  const [dbType, setDbType] = useState('PostgreSQL')
  const [done, setDone] = useState(false)
  const m = brand ? meta[brand] : null
  const last = m ? m.steps.length - 1 : 0
  const pickStep = brand === 'db' ? -1 : 2

  useEffect(() => { if (brand) { setStep(0); setPicked(meta[brand].accounts.slice(0, 2).map((a) => a.id)); setDone(false) } }, [brand])
  useEffect(() => {
    if (step !== last || !brand) return
    const t = setTimeout(() => {
      addConnection({ brand, name: meta[brand].title, subtitle: meta[brand].subtitle, accounts: brand === 'db' ? 1 : picked.length, records: Math.round(1000 + Math.random() * 9000) })
      setDone(true)
    }, 1200)
    return () => clearTimeout(t)
  }, [step, last, brand, picked.length])

  return (
    <Dialog open={!!brand} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        {brand && m && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">{brand !== 'db' && <BrandLogo brand={brand} className="size-5" />}Conectar {m.title}</DialogTitle>
              <DialogDescription>Paso {step + 1} de {m.steps.length} · {m.steps[step]}</DialogDescription>
            </DialogHeader>
            <ol className="flex items-center gap-2 text-xs">
              {m.steps.map((s, i) => (
                <li key={s} className="flex flex-1 items-center gap-1.5">
                  <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold', i < step ? 'bg-chart-2 text-white' : i === step ? 'bg-primary text-primary-foreground' : 'bg-subtle text-muted-foreground')}>{i < step ? <Check className="size-3" /> : i + 1}</span>
                  <span className={cn('truncate', i === step ? 'text-foreground font-medium' : 'text-muted-foreground')}>{s}</span>
                </li>
              ))}
            </ol>

            {step === 0 && brand !== 'db' && <p className="text-muted-foreground text-sm">Te llevaremos a {m.title.split(' ')[0]} para autorizar el acceso. Solo pedimos permisos de lectura.</p>}
            {step === 0 && brand === 'db' && (
              <div className="space-y-3 text-sm">
                <div className="flex gap-2">{['PostgreSQL', 'MySQL', 'BigQuery'].map((t) => <button key={t} onClick={() => setDbType(t)} className={cn('flex-1 rounded-lg border px-3 py-2 font-medium', dbType === t ? 'border-primary bg-brand-soft text-primary' : 'border-border text-muted-foreground')}>{t}</button>)}</div>
                {['Nombre de la conexión', 'Host / URL', 'Usuario de solo lectura'].map((l) => <label key={l} className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">{l}<input className="border-input rounded-lg border bg-transparent px-2.5 py-1.5 text-sm font-normal text-foreground" placeholder={l} /></label>)}
              </div>
            )}
            {step === 1 && brand !== 'db' && <ul className="space-y-2 text-sm"><li className="border-primary bg-brand-soft rounded-lg border p-3 font-medium">Oderbiz S.A. <span className="text-muted-foreground font-normal">· Business Manager</span></li></ul>}
            {step === pickStep && (
              <ul className="divide-border divide-y rounded-lg border text-sm">
                {m.accounts.map((a) => (
                  <li key={a.id}><label className="flex cursor-pointer items-center gap-3 p-3">
                    <input type="checkbox" checked={picked.includes(a.id)} onChange={() => setPicked((p) => (p.includes(a.id) ? p.filter((x) => x !== a.id) : [...p, a.id]))} />
                    <span className="flex-1 font-medium">{a.name}</span><span className="text-muted-foreground font-mono text-xs">{a.id}</span><span className="text-muted-foreground text-xs">{a.extra}</span>
                  </label></li>
                ))}
              </ul>
            )}
            {step === last && <p className="text-sm">{done ? '✓ Conexión lista. Ya puedes ver tus datos en los reportes.' : 'Sincronizando datos…'}</p>}

            <p className="bg-subtle text-muted-foreground flex items-center gap-2 rounded-lg px-3 py-2 text-xs"><Lock className="size-3.5" />Solo lectura. No publicaremos ni cambiaremos tus campañas.</p>
            <DialogFooter className="items-center sm:justify-between">
              {step > 0 && step < last ? <Button variant="ghost" size="sm" onClick={() => setStep(step - 1)}><ArrowLeft className="size-4" />Atrás</Button> : <span />}
              <div className="flex gap-2">
                {step < last && <Button variant="outline" onClick={onClose}>Cancelar</Button>}
                {step < last && <Button onClick={() => setStep(step + 1)} disabled={step === pickStep && !picked.length}>{step === 0 && brand !== 'db' ? `Continuar con ${m.title.split(' ')[0]}` : 'Siguiente'}</Button>}
                {step === last && <Button onClick={onClose} disabled={!done}>Listo</Button>}
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
