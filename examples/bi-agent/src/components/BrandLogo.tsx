import { siFacebook, siGoogleads, siInstagram, siMeta, siTiktok, siWhatsapp, siX } from 'simple-icons'
import { Database } from 'lucide-react'
import { cn } from '@/lib/utils'

const icons = { meta: siMeta, facebook: siFacebook, instagram: siInstagram, whatsapp: siWhatsapp, tiktok: siTiktok, x: siX, google: siGoogleads }

export type Brand = keyof typeof icons | 'db' | 'crm' | 'linkedin'

export default function BrandLogo({ brand, className }: { brand: Brand; className?: string }) {
  if (brand === 'db' || brand === 'crm') return <Database aria-label="Base de datos" className={cn('size-4 shrink-0 text-chart-2', className)} />
  if (brand === 'linkedin') return <span aria-label="LinkedIn" className={cn('bg-[#0A66C2] flex size-4 shrink-0 items-center justify-center rounded-[3px] text-[9px] font-bold text-white', className)}>in</span>
  const icon = icons[brand]
  return (
    <svg role="img" aria-label={icon.title} viewBox="0 0 24 24" className={cn('size-4 shrink-0', className)} fill={`#${icon.hex}`}>
      <path d={icon.path} />
    </svg>
  )
}
