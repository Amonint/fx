import BrandLogo, { type Brand } from './BrandLogo'

export default function ComingSoon({ label, brand, note }: { label: string; brand?: Brand; note?: string }) {
  return (
    <section className="w-full space-y-2">
      <h1 className="text-foreground flex items-center gap-2 text-2xl font-semibold tracking-tight">{brand && <BrandLogo brand={brand} className="size-6" />}{label}</h1>
      <p className="text-muted-foreground text-sm">Próximamente. {note ?? 'Esta sección todavía no está disponible en esta demo.'}</p>
    </section>
  )
}
