import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

// Panel lateral no modal: la tabla sigue a la vista en pantallas anchas; en móvil ocupa toda la pantalla.
export default function Drawer({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])
  return (
    <aside ref={ref} tabIndex={-1} role="complementary" aria-label={title} className="border-border bg-surface fixed inset-0 z-50 overflow-y-auto border-l p-4 shadow-xl outline-none lg:top-14 lg:right-0 lg:left-auto lg:w-[28rem] lg:max-w-[28rem]">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-foreground text-lg font-semibold break-words">{title}</h2>
          {subtitle && <p className="text-muted-foreground text-xs">{subtitle}</p>}
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar el panel" className="text-muted-foreground hover:bg-subtle rounded-md p-1.5"><X className="size-4" /></button>
      </div>
      <div className="space-y-4">{children}</div>
    </aside>
  )
}
