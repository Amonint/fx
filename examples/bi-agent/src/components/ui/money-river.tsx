/**
 * Money River — Sankey, pieza de Code and Chill adaptada para el inicio de BI Agent.
 * Vista rápida del sistema: redes (por red) → CRM (contactos y etapas) → leads. Datos estáticos, sin moneda.
 */
import { useEffect, useRef, useState } from "react";

export interface RiverNode { id: string; label: string; value: number; detail?: string; color: string; col: number }

export interface SaffraMoneyRiverProps {
  height?: number;
  className?: string;
}

// Día cerrado 15 dic 2026. Valores estáticos de la vista rápida.
// Facebook 27, Instagram 10, Messenger 4, Google Ads 18, TikTok 32, Twitter/X 6, LinkedIn 9, YouTube 14. Suman 120, igual que el CRM.
const NETWORKS: RiverNode[] = [
  { id: "facebook", label: "Facebook", value: 27, col: 0, color: "#1877F2" },
  { id: "instagram", label: "Instagram", value: 10, col: 0, color: "#C13584" },
  { id: "messenger", label: "Messenger", value: 4, col: 0, color: "#A033FF" },
  { id: "google", label: "Google Ads", value: 18, col: 0, color: "#F4B400" },
  { id: "tiktok", label: "TikTok", value: 32, col: 0, color: "#00A6A6" },
  { id: "x", label: "Twitter/X", value: 6, col: 0, color: "#1F2124" },
  { id: "linkedin", label: "LinkedIn", value: 9, col: 0, color: "#0A66C2" },
  { id: "youtube", label: "YouTube", value: 14, col: 0, color: "#FF0000" },
];

// CRM del día cerrado: 120 contactos registrados (crm_leads, date = 15 dic).
// Etapas por fecha del evento ese día: contactados 86, calificados 27, oportunidades 10.
const CRM: RiverNode[] = [{ id: "crm", label: "CRM", value: 120, detail: "contactos registrados", col: 1, color: "var(--chart-2)" }];
const CRM_FIELDS: RiverNode[] = [
  { id: "contactados", label: "Contactados", value: 86, col: 2, color: "#0F766E" },
  { id: "calificados", label: "Calificados", value: 27, col: 2, color: "#2563EB" },
  { id: "oportunidades", label: "Oportunidades", value: 10, col: 2, color: "#EA580C" },
];
// Leads: 6 conversiones atribuidas con fecha 15 dic.
const LEADS: RiverNode[] = [{ id: "leads", label: "Leads", value: 6, detail: "conversiones atribuidas", col: 3, color: "var(--chart-3)" }];

const NODES = [...NETWORKS, ...CRM, ...CRM_FIELDS, ...LEADS];
const COLS = 4;
const NW = 12;
const GAP = 22;

const STYLE = `
@keyframes saffra-river-grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}
@keyframes saffra-river-fade{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:no-preference){
.saffra-river-node{transform-box:fill-box;transform-origin:50% 50%;animation:saffra-river-grow .8s cubic-bezier(.16,1,.3,1) both}
.saffra-river-label{animation:saffra-river-fade .5s ease-out both}
}`;

const nf = new Intl.NumberFormat("es-EC");

interface Link { from: string; to: string; value: number; color: string }

// Cintas: cada red → CRM con su valor; CRM → cada etapa con el valor de la etapa; cada etapa → Leads en proporción a su peso.
const LINKS: Link[] = [
  ...NETWORKS.filter((n) => n.value > 0).map((n) => ({ from: n.id, to: "crm", value: n.value, color: n.color })),
  ...CRM_FIELDS.map((f) => ({ from: "crm", to: f.id, value: f.value, color: f.color })),
  ...CRM_FIELDS.map((f) => ({ from: f.id, to: "leads", value: (LEADS[0]!.value * f.value) / CRM_FIELDS.reduce((s, x) => s + x.value, 0), color: f.color })),
];

export function SaffraMoneyRiver({ height = 400, className = "" }: SaffraMoneyRiverProps) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => { if (e) setW(Math.round(e.contentRect.width)); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const narrow = w > 0 && w < 640;
  const left = narrow ? 78 : 120;
  const right = narrow ? 70 : 120;
  const padT = 26;
  const H = height - padT - 8;
  const cols = Array.from({ length: COLS }, (_, c) => NODES.filter((n) => n.col === c));
  const colSum = (c: number) => cols[c]!.reduce((s, n) => s + n.value, 0);
  const maxSum = Math.max(...cols.map((_, c) => colSum(c)));
  const maxCount = Math.max(...cols.map((c) => c.length));
  const k = (H - GAP * (maxCount - 1)) / maxSum;

  const geo: Record<string, { x: number; y: number; h: number }> = {};
  const colX = (c: number) => left + ((Math.max(200, w - left - right) - NW) * c) / (COLS - 1);
  cols.forEach((col, c) => {
    const used = col.reduce((s, n) => s + n.value * k, 0) + GAP * (col.length - 1);
    let y = padT + (H - used) / 2;
    col.forEach((n) => {
      const h = Math.max(n.value > 0 ? 2 : 3, n.value * k);
      geo[n.id] = { x: colX(c), y, h };
      y += h + GAP;
    });
  });

  // Apila las cintas en cada nodo, en el orden de los nodos.
  const order = (id: string) => NODES.findIndex((n) => n.id === id);
  const outOff: Record<string, number> = {};
  const inOff: Record<string, number> = {};
  const ribbons = [...LINKS].map((l) => ({ ...l }));
  const sortedOut = [...ribbons].sort((a, b) => order(a.from) - order(b.from) || order(a.to) - order(b.to));
  const sortedIn = [...ribbons].sort((a, b) => order(a.to) - order(b.to) || order(a.from) - order(b.from));
  const sy = new Map<Link, number>();
  const ty = new Map<Link, number>();
  sortedOut.forEach((l) => { const o = outOff[l.from] ?? 0; sy.set(l, geo[l.from]!.y + o); outOff[l.from] = o + l.value * k; });
  sortedIn.forEach((l) => { const o = inOff[l.to] ?? 0; ty.set(l, geo[l.to]!.y + o); inOff[l.to] = o + l.value * k; });

  const path = (l: Link) => {
    const a = geo[l.from]!, b = geo[l.to]!;
    const x1 = a.x + NW, x2 = b.x, mx = (x1 + x2) / 2;
    const y1 = sy.get(l)!, y2 = ty.get(l)!, ww = Math.max(1, l.value * k);
    return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2} L${x2},${y2 + ww} C${mx},${y2 + ww} ${mx},${y1 + ww} ${x1},${y1 + ww} Z`;
  };

  const related = (id: string) => {
    if (!hover) return true;
    if (id === hover) return true;
    return LINKS.some((l) => (l.from === hover && l.to === id) || (l.to === hover && l.from === id));
  };

  const headers = ["Redes sociales", "CRM", "Etapas del CRM", "Leads"];
  // Etiquetas de la izquierda: centros separados al menos 17 px para que las redes no se pisen.
  const labelY: Record<string, number> = {};
  {
    const lh = 17;
    const items = NETWORKS.map((n) => ({ id: n.id, c: geo[n.id]!.y + geo[n.id]!.h / 2 }));
    const tops = items.map((q) => q.c);
    for (let i = 1; i < tops.length; i++) tops[i] = Math.max(tops[i]!, tops[i - 1]! + lh);
    for (let i = tops.length - 1; i >= 0; i--) {
      const lim = i === tops.length - 1 ? height - lh / 2 : tops[i + 1]! - lh;
      tops[i] = Math.min(tops[i]!, lim);
    }
    items.forEach((q, i) => { labelY[q.id] = tops[i]!; });
  }

  return (
    <div className={`saffra-river w-full ${className}`}>
      <style>{STYLE}</style>
      <div ref={box} className="relative w-full select-none" style={{ height }} onPointerLeave={() => setHover(null)}>
        {w > 0 && (
          <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`} className="block overflow-visible" role="img"
            aria-label="Flujo de Facebook 27, Instagram 10, Messenger 4, Google Ads 18, TikTok 32, Twitter/X 6, LinkedIn 9 y YouTube 14 hacia el CRM con 120 contactos, sus etapas contactados 86, calificados 27 y oportunidades 10, y leads 6">
            {headers.map((h, c) => (
              <text key={h} x={c === 0 ? colX(0) : c === COLS - 1 ? colX(c) + NW : colX(c) + NW / 2} y={14}
                textAnchor={c === 0 ? "start" : c === COLS - 1 ? "end" : "middle"} className="fill-muted-foreground text-[11px] font-semibold uppercase" style={{ letterSpacing: "0.04em" }}>{h}</text>
            ))}
            {ribbons.map((l, i) => {
              const lit = !hover || l.from === hover || l.to === hover;
              return (
                <path key={i} d={path(l)} fill={l.color} className="saffra-river-label transition-opacity duration-200" style={{ opacity: lit ? 0.38 : 0.08 }}>
                  <title>{`${NODES.find((n) => n.id === l.from)!.label} → ${NODES.find((n) => n.id === l.to)!.label}: ${nf.format(Math.round(l.value * 10) / 10)}`}</title>
                </path>
              );
            })}
            {NODES.map((n, i) => {
              const g = geo[n.id]!;
              return (
                <rect key={n.id} className="saffra-river-node cursor-pointer transition-opacity duration-200" x={g.x} y={g.y} width={NW} height={g.h} rx={3}
                  fill={n.color} style={{ opacity: related(n.id) ? 1 : 0.35, animationDelay: `${i * 40}ms` }}
                  onPointerEnter={() => setHover(n.id)}>
                  <title>{`${n.label}: ${nf.format(n.value)}`}</title>
                </rect>
              );
            })}
          </svg>
        )}

        {w > 0 && NODES.map((n) => {
          const g = geo[n.id]!;
          const isLeft = n.col === 0;
          const isRight = n.col === COLS - 1;
          const top = isLeft ? labelY[n.id] ?? g.y + g.h / 2 : g.y + g.h / 2;
          const pos = isLeft
            ? { left: 0, width: left - 10, textAlign: "right" as const, alignItems: "flex-end" }
            : isRight
              ? { left: g.x + NW + 10, width: right - 12, textAlign: "left" as const, alignItems: "flex-start" }
              : { left: g.x + NW + 8, textAlign: "left" as const, alignItems: "flex-start" };
          return (
            <div key={n.id} className={"saffra-river-label pointer-events-none absolute flex flex-col leading-tight" + (!isLeft && !isRight ? " rounded-[3px] bg-surface/85 px-1" : "")}
              style={{ ...pos, top, transform: "translateY(-50%)" }}>
              <span className="text-foreground text-[11px] font-medium whitespace-nowrap sm:text-xs">
                {n.label} <b className="font-semibold tabular-nums">{nf.format(n.value)}</b>
              </span>
              {n.detail && !narrow && <span className="text-muted-foreground text-[11px] whitespace-nowrap">{n.detail}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default SaffraMoneyRiver;
