export default function DemoBadge({ label = 'Datos sintéticos de demostración' }: { label?: string }) {
  return <span className="bg-amber-soft text-foreground rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap">{label}</span>
}
