/**
 * Money River — Sankey, pieza de Code and Chill adaptada para el inicio de BI Agent.
 * Vista rápida del sistema: flujo de redes sociales → CRM → leads. Datos estáticos, sin moneda.
 */
import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties } from "react";

export interface RiverStage { id: string; label: string; value: number; detail: string }

export interface SaffraMoneyRiverProps {
  stages?: RiverStage[];
  height?: number;
  className?: string;
}

// Cifras del demo para el día cerrado: los altos de nodos y cintas son proporcionales a estos valores.
const DEFAULT_STAGES: RiverStage[] = [
  { id: "redes", label: "Redes sociales", value: 80, detail: "contactos reportados por las plataformas" },
  { id: "crm", label: "CRM", value: 120, detail: "contactos registrados en el CRM" },
  { id: "leads", label: "Leads", value: 6, detail: "conversiones atribuidas" },
];

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)"];
const NW = 12;

const STYLE = `
@keyframes saffra-river-grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}
@keyframes saffra-river-fade{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:no-preference){
.saffra-river-node{transform-box:fill-box;transform-origin:50% 50%;animation:saffra-river-grow .8s cubic-bezier(.16,1,.3,1) both}
.saffra-river-label{animation:saffra-river-fade .5s ease-out both}
}`;

const nf = new Intl.NumberFormat("es-EC");

export function SaffraMoneyRiver({ stages = DEFAULT_STAGES, height = 280, className = "" }: SaffraMoneyRiverProps) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const clipId = `saffra-river-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => { if (e) setW(Math.round(e.contentRect.width)); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = stages.length;
  const max = Math.max(1, ...stages.map((s) => s.value));
  const padT = 8;
  const H = height - padT * 2;
  const narrow = w > 0 && w < 560;
  const side = narrow ? 84 : 150;
  const k = (H * 0.82) / max;
  const colX = (i: number) => {
    const inner = Math.max(120, w - side * 2);
    return side + (inner - NW) * (n > 1 ? i / (n - 1) : 0);
  };
  const nodeH = (v: number) => Math.max(3, v * k);
  const nodeY = (v: number) => padT + (H - nodeH(v)) / 2;

  // Cada cinta une dos etapas contiguas y toma en cada extremo el alto del nodo de ese extremo,
  // de modo que el grosor sigue siendo proporcional al valor de cada etapa.
  const ribbon = (i: number) => {
    const a = stages[i]!, b = stages[i + 1]!;
    const x1 = colX(i) + NW, x2 = colX(i + 1), mx = (x1 + x2) / 2;
    const aT = nodeY(a.value), aB = aT + nodeH(a.value);
    const bT = nodeY(b.value), bB = bT + nodeH(b.value);
    return `M${x1},${aT} C${mx},${aT} ${mx},${bT} ${x2},${bT} L${x2},${bB} C${mx},${bB} ${mx},${aB} ${x1},${aB} Z`;
  };

  const summary = stages.map((s) => `${s.label} ${nf.format(s.value)}`).join(", ");

  return (
    <div className={`saffra-river w-full ${className}`}>
      <style>{STYLE}</style>
      <div ref={box} className="relative w-full select-none" style={{ height }} onPointerLeave={() => setHover(null)}>
        {w > 0 && (
          <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`} className="block overflow-visible" role="img" aria-label={`Flujo de ${summary}`}>
            <defs>
              {stages.slice(0, -1).map((s, i) => (
                <linearGradient key={s.id} id={`${clipId}-g${i}`} x1="0" x2="1" y1="0" y2="0">
                  <stop offset="0" stopColor={COLORS[i % COLORS.length]} />
                  <stop offset="1" stopColor={COLORS[(i + 1) % COLORS.length]} />
                </linearGradient>
              ))}
            </defs>
            {stages.slice(0, -1).map((s, i) => {
              const lit = hover === null || hover === i || hover === i + 1;
              return (
                <path
                  key={s.id}
                  d={ribbon(i)}
                  fill={`url(#${clipId}-g${i})`}
                  className="saffra-river-label transition-opacity duration-200"
                  style={{ opacity: lit ? 0.42 : 0.12 }}
                  onPointerEnter={() => setHover(i)}
                >
                  <title>{`${s.label} ${nf.format(s.value)} → ${stages[i + 1]!.label} ${nf.format(stages[i + 1]!.value)}`}</title>
                </path>
              );
            })}
            {stages.map((s, i) => (
              <rect
                key={s.id}
                className="saffra-river-node cursor-pointer transition-opacity duration-200"
                x={colX(i)}
                y={nodeY(s.value)}
                width={NW}
                height={nodeH(s.value)}
                rx={3}
                fill={COLORS[i % COLORS.length]}
                stroke="var(--surface, #fff)"
                strokeWidth={1.5}
                style={{ opacity: hover === null || hover === i ? 1 : 0.45, animationDelay: `${i * 80}ms` }}
                onPointerEnter={() => setHover(i)}
              >
                <title>{`${s.label}: ${nf.format(s.value)} · ${s.detail}`}</title>
              </rect>
            ))}
          </svg>
        )}

        {w > 0 && stages.map((s, i) => {
          const first = i === 0, last = i === n - 1;
          const x = colX(i);
          const style: CSSProperties = first
            ? { left: 0, width: side - 14, textAlign: "right", alignItems: "flex-end" }
            : last
              ? { left: x + NW + 14, width: side - 14, textAlign: "left", alignItems: "flex-start" }
              : { left: x + NW / 2, transform: "translateX(-50%)", textAlign: "center", alignItems: "center" };
          const top = first || last ? nodeY(s.value) + nodeH(s.value) / 2 : Math.max(0, nodeY(s.value) - 58);
          return (
            <div
              key={s.id}
              className="saffra-river-label pointer-events-none absolute flex flex-col leading-tight"
              style={{ ...style, top, transform: `${style.transform ?? ""} ${first || last ? "translateY(-50%)" : ""}`.trim(), animationDelay: `${500 + i * 80}ms` }}
            >
              <span className="text-muted-foreground text-[11px] sm:text-xs">{s.label}</span>
              <b className="text-foreground text-xl font-semibold tabular-nums sm:text-2xl">{nf.format(s.value)}</b>
              {!narrow && <span className="text-muted-foreground text-[length:var(--text-note)]">{s.detail}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default SaffraMoneyRiver;
