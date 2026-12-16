// Rótulo de una cifra cuya cohorte aún no cumple la madurez: se lee como «todavía puede cambiar», nunca como caída.
export default function Provisional({ days = 45 }: { days?: number }) {
  return (
    <span
      title={`La cohorte tiene menos de ${days} días: todavía puede matricular más personas.`}
      className="text-muted-foreground border-border ml-1 inline-block rounded border px-1 align-middle text-[10px] leading-4 font-medium uppercase"
      style={{ backgroundImage: 'repeating-linear-gradient(135deg, transparent 0 3px, rgba(120,120,120,.18) 3px 5px)' }}
    >provisional</span>
  )
}
