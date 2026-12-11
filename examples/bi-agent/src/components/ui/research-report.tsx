'use client'

import * as React from 'react'
import { MotionConfig, motion, useScroll, useSpring } from 'motion/react'
import { cn } from '@/lib/utils'

interface ResearchReportSection {
  content: React.ReactNode
  id: string
  title: string
  level?: 2 | 3
}

interface ResearchReportSource {
  id: string
  label: string
  url?: string
}

interface ResearchReportProps extends React.ComponentProps<'article'> {
  badge?: React.ReactNode
  generatedAt?: string
  onOpenSource?: (id: string) => void
  sections: ResearchReportSection[]
  sources?: ResearchReportSource[]
  sourcesTitle?: string
  viewportClassName?: string
  summary: string
  summaryTitle?: string
  title: string
}

const ring =
  'shadow-[0_0_0_0.5px_rgb(0_0_0/0.088),0_3px_6px_-2px_rgb(0_0_0/0.02),0_1px_1px_0_rgb(0_0_0/0.04)] dark:shadow-[0_0_0_0.5px_rgb(255_255_255/0.088),0_3px_6px_-2px_rgb(0_0_0/0.02),0_1px_1px_0_rgb(0_0_0/0.04)]'

function ResearchReport({
  badge,
  className,
  generatedAt,
  onOpenSource,
  sections,
  sources = [],
  sourcesTitle = 'Sources',
  viewportClassName,
  summary,
  summaryTitle = 'Executive summary',
  title,
  ...props
}: ResearchReportProps) {
  const instanceId = React.useId()
  const viewportRef = React.useRef<HTMLElement>(null)
  const [activeIndex, setActiveIndex] = React.useState(0)
  const [contentsOpen, setContentsOpen] = React.useState(false)
  const contentsId = `${instanceId}-contents`
  const { scrollYProgress } = useScroll({ container: viewportRef })
  const readProgress = useSpring(scrollYProgress, { stiffness: 300, damping: 40 })
  const entries = [
    { title, level: 1 },
    { title: summaryTitle, level: 2 },
    ...sections.map((section) => ({ title: section.title, level: section.level ?? 2 })),
    ...(sources.length ? [{ title: sourcesTitle, level: 2 }] : []),
  ]

  function jumpTo(index: number) {
    const viewport = viewportRef.current
    const target = viewport?.querySelector<HTMLElement>(`[data-report-heading="${index}"]`)
    if (!viewport || !target) return
    viewport.scrollTo({
      top: target.getBoundingClientRect().top - viewport.getBoundingClientRect().top + viewport.scrollTop - 32,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
    setActiveIndex(index)
    target.focus({ preventScroll: true })
    setContentsOpen(false)
  }

  return (
    <MotionConfig reducedMotion="user">
      <article
        data-slot="research-report"
        className={cn('bg-background text-muted-foreground relative isolate overflow-hidden rounded-[16px] font-sans text-sm font-[450] tracking-[-0.05px]', ring, className)}
        {...props}
      >
        <div
          className="absolute top-12 left-3 z-20"
          onMouseEnter={() => setContentsOpen(true)}
          onMouseLeave={() => setContentsOpen(false)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setContentsOpen(false)
          }}
        >
          <button
            type="button"
            aria-label="Tabla de contenidos"
            aria-expanded={contentsOpen}
            aria-controls={contentsId}
            className="focus-visible:outline-ring flex w-10 flex-col items-start gap-2.5 rounded px-2 py-3 focus-visible:outline-2"
            onClick={() => setContentsOpen((open) => !open)}
          >
            {entries.map((entry, index) => (
              <span
                key={index}
                className={cn(
                  'h-0.5 rounded-full transition-[width,background-color] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]',
                  index === activeIndex ? 'bg-foreground w-6' : cn(entry.level === 3 ? 'w-2.5' : 'w-4', 'bg-foreground/20'),
                )}
              />
            ))}
          </button>
          {/* Escape cierra la navegación desde cualquiera de sus botones. */}
          {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
          <nav
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setContentsOpen(false)
                event.currentTarget.parentElement?.querySelector('button')?.focus()
              }
            }}
            id={contentsId}
            aria-label="Tabla de contenidos"
            hidden={!contentsOpen}
            className={cn('bg-card absolute top-0 left-0 w-64 origin-top-left overflow-hidden rounded-[16px] transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] sm:w-72 starting:scale-95 starting:opacity-0 motion-reduce:starting:scale-100', ring)}
          >
            <div className="max-h-[min(32rem,70vh)] [scrollbar-width:none] overflow-y-auto overscroll-contain [mask-image:linear-gradient(to_bottom,transparent,#000_12px,#000_calc(100%-24px),transparent)] px-5 py-3 [&::-webkit-scrollbar]:hidden">
              <p className="text-muted-foreground mb-4 text-[11px] font-[450]">Tabla de contenidos</p>
              <ol className="space-y-3">
                {entries.map((entry, index) => (
                  <li key={index}>
                    <button
                      type="button"
                      aria-current={index === activeIndex ? 'location' : undefined}
                      onClick={() => jumpTo(index)}
                      className={cn(
                        'text-muted-foreground hover:text-foreground focus-visible:outline-ring w-full rounded text-left text-sm leading-6 focus-visible:outline-2',
                        entry.level === 3 && 'pl-4',
                        index === activeIndex && 'text-foreground font-medium',
                      )}
                    >
                      {entry.title}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </nav>
        </div>
        <section
          ref={viewportRef}
          // El visor con scroll debe poder usarse con teclado.
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          aria-label={`Reporte: ${title}`}
          className={cn('focus-visible:outline-ring max-h-[36rem] [scrollbar-width:none] overflow-y-auto overscroll-contain focus-visible:outline-2 [&::-webkit-scrollbar]:hidden', viewportClassName)}
          onScroll={() => {
            const viewport = viewportRef.current
            if (!viewport) return
            const headings = Array.from(viewport.querySelectorAll<HTMLElement>('[data-report-heading]'))
            let current = 0
            for (const [index, heading] of headings.entries()) {
              if (heading.getBoundingClientRect().top <= viewport.getBoundingClientRect().top + 80) current = index
            }
            setActiveIndex(current)
          }}
        >
          <div className="sticky top-0 z-10 h-0.5 w-full">
            <motion.div className="bg-foreground/60 h-full origin-left" style={{ scaleX: readProgress }} />
          </div>
          <div className="mx-auto box-content max-w-[42rem] px-14 py-12 sm:px-20">
            <h2 data-report-heading="0" tabIndex={-1} className="text-foreground mb-9 text-2xl leading-snug font-medium tracking-[-0.05px] outline-none sm:text-[28px]">
              {title}
              {badge && <span className="ml-3 inline-block align-middle text-xs tracking-normal">{badge}</span>}
            </h2>
            <section className="mb-8">
              <h3 data-report-heading="1" tabIndex={-1} className="text-foreground mb-3 text-xl font-medium tracking-[-0.05px] outline-none">
                {summaryTitle}
              </h3>
              <p className="text-muted-foreground text-sm leading-6 whitespace-pre-line">{summary}</p>
              {generatedAt && <p className="text-muted-foreground mt-3 text-xs leading-5">{generatedAt}</p>}
            </section>
            {sections.map((section, index) => {
              const Heading = section.level === 3 ? 'h4' : 'h3'
              return (
                <motion.section
                  key={section.id}
                  className="mb-8"
                  initial={{ opacity: 0, y: 14, filter: 'blur(4px)' }}
                  transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1] }}
                  viewport={{ amount: 0.15, once: true, root: viewportRef }}
                  whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                >
                  <Heading
                    data-report-heading={index + 2}
                    tabIndex={-1}
                    className={cn('text-foreground mb-3 font-medium tracking-[-0.05px] outline-none', section.level === 3 ? 'text-base' : 'text-xl')}
                  >
                    {section.title}
                  </Heading>
                  <div className="text-muted-foreground [&_strong]:text-foreground text-sm leading-6 [&_p+p]:mt-4 [&_strong]:font-medium">{section.content}</div>
                </motion.section>
              )
            })}
            {sources.length > 0 && (
              <section>
                <h3 data-report-heading={sections.length + 2} tabIndex={-1} className="text-foreground mb-3 text-xl font-medium outline-none">
                  {sourcesTitle}
                </h3>
                <ol className="text-muted-foreground list-inside list-decimal space-y-2 text-sm leading-6">
                  {sources.map((source) => (
                    <li key={source.id}>
                      {onOpenSource ? (
                        <button type="button" className="hover:text-foreground text-left underline underline-offset-4" onClick={() => onOpenSource(source.id)}>
                          {source.label}
                        </button>
                      ) : source.url ? (
                        <a href={source.url} target="_blank" rel="noreferrer" className="hover:text-foreground underline underline-offset-4">
                          {source.label}
                        </a>
                      ) : (
                        source.label
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
        </section>
      </article>
    </MotionConfig>
  )
}

export { ResearchReport }
export type { ResearchReportSection, ResearchReportSource, ResearchReportProps }
export default ResearchReport
