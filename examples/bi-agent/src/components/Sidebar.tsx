import { useEffect, useState } from 'react'
import { BarChart3, Bell, Bot, Brain, Download, GraduationCap, Home, Link2, Mail, Plug, RefreshCw, Settings, Sparkles, Users, type LucideIcon } from 'lucide-react'
import { useUser } from './session'
import InviteMembersDialog from './InviteMembersDialog'
import BrandLogo, { type Brand } from './BrandLogo'
import { cn } from '@/lib/utils'
import type { Route } from '@/lib/useHashRoute'

type Item = { label: string; href: string; icon?: LucideIcon; brand?: Brand; active: (r: Route) => boolean }

const analysis: Item[] = [
  { label: 'Inicio', href: '#/inicio', icon: Home, active: (r) => r.name === 'inicio' || r.name === 'informe' },
  { label: 'Agente IA', href: '#/agente', icon: Sparkles, active: (r) => r.name === 'agente' },
  { label: 'Configurar agente', href: '#/agente-config', icon: Bot, active: (r) => r.name === 'agente-config' },
  { label: 'Memorias', href: '#/memorias', icon: Brain, active: (r) => r.name === 'memorias' },
  { label: 'Alertas', href: '#/alertas', icon: Bell, active: (r) => r.name === 'alertas' },
]

const reports: Item[] = [
  { label: 'Meta Ads', href: '#/reportes/meta', brand: 'meta', active: (r) => r.name === 'reportes' && r.network === 'meta' },
  { label: 'Instagram', href: '#/reportes/instagram', brand: 'instagram', active: (r) => r.name === 'reportes' && r.network === 'instagram' },
  { label: 'WhatsApp', href: '#/reportes/whatsapp', brand: 'whatsapp', active: (r) => r.name === 'reportes' && r.network === 'whatsapp' },
  { label: 'TikTok Ads', href: '#/reportes/tiktok', brand: 'tiktok', active: (r) => r.name === 'reportes' && r.network === 'tiktok' },
  { label: 'LinkedIn Ads', href: '#/reportes/linkedin', brand: 'linkedin', active: (r) => r.name === 'reportes' && r.network === 'linkedin' },
  { label: 'X Ads', href: '#/reportes/x', brand: 'x', active: (r) => r.name === 'reportes' && r.network === 'x' },
  { label: 'Comparativa', href: '#/comparativa', icon: BarChart3, active: (r) => r.name === 'comparativa' },
]

const data: Item[] = [
  { label: 'Conexiones', href: '#/conexiones', icon: Link2, active: (r) => r.name === 'conexiones' },
  { label: 'Sincronización', href: '#/sincronizacion', icon: RefreshCw, active: (r) => r.name === 'sincronizacion' },
  { label: 'CRM y matrícula', href: '#/crm', icon: GraduationCap, active: (r) => r.name === 'crm' },
  { label: 'Exportar datos', href: '#/exportar', icon: Download, active: (r) => r.name === 'exportar' },
  { label: 'Integraciones', href: '#/integraciones', icon: Plug, active: (r) => r.name === 'integraciones' },
  { label: 'Envíos programados', href: '#/envios', icon: Mail, active: (r) => r.name === 'envios' },
]

// Alertas activas; se refresca cada minuto y cuando una pantalla avisa que cambiaron.
function AlertCount() {
  const [total, setTotal] = useState(0)
  useEffect(() => {
    const load = () => fetch('/api/alerts').then((r) => (r.ok ? r.json() : null)).then((d) => setTotal(d?.open.length ?? 0)).catch(() => {})
    load()
    const timer = setInterval(load, 60_000)
    window.addEventListener('bi:alerts', load)
    return () => { clearInterval(timer); window.removeEventListener('bi:alerts', load) }
  }, [])
  return total ? <span className="bg-destructive ml-auto rounded-full px-1.5 text-[11px] font-semibold text-white tabular-nums" aria-label={`${total} alertas activas`}>{total}</span> : null
}

function NavLink({ item, route }: { item: Item; route: Route }) {
  const on = item.active(route)
  return (
    <a
      href={item.href}
      aria-current={on ? 'page' : undefined}
      className={cn(
        'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
        on ? 'bg-brand-soft text-primary' : 'text-muted-foreground hover:bg-subtle hover:text-foreground',
      )}
    >
      {item.brand ? <BrandLogo brand={item.brand} /> : item.icon && <item.icon className="size-4 shrink-0" />}
      <span className="truncate">{item.label}</span>
      {item.href === '#/alertas' && <AlertCount />}
    </a>
  )
}

function Section({ title, items, route }: { title: string; items: Item[]; route: Route }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-muted-foreground px-2.5 pb-1 text-[11px] font-semibold tracking-wider uppercase">{title}</p>
      {items.map((item) => <NavLink key={item.href} item={item} route={route} />)}
    </div>
  )
}

export default function Sidebar({ route }: { route: Route }) {
  const user = useUser() // null con el login apagado: no hay usuarios que administrar
  const settings: Item = { label: 'Configuración', href: '#/configuracion', icon: Settings, active: (r) => r.name === 'configuracion' }
  return (
    <aside className="border-border bg-surface sticky top-0 hidden h-screen w-60 shrink-0 flex-col justify-between gap-4 overflow-y-auto border-r p-4 md:flex">
      <div className="flex flex-col gap-6">
        <a href="#/inicio" className="flex items-center gap-2 px-2.5">
          <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-lg"><BarChart3 className="size-4" /></span>
          <span className="text-foreground text-sm font-semibold">BI Agent</span>
        </a>
        <Section title="Análisis" items={analysis} route={route} />
        <Section title="Reportes" items={reports} route={route} />
        <Section title="Datos" items={data} route={route} />
      </div>
      <div className="flex flex-col gap-1">
        <InviteMembersDialog />
        {user && <NavLink item={{ label: 'Usuarios', href: '#/usuarios', icon: Users, active: (r) => r.name === 'usuarios' }} route={route} />}
        <NavLink item={settings} route={route} />
      </div>
    </aside>
  )
}
