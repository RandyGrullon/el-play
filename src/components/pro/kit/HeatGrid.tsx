import React from 'react';
import { MOTION_MS, motionStyle, useMotion } from '../../../lib/motion';
import { ChartHotspot } from './chart';
import { extent } from './scale';
import { fraction, heatColor, readableInk, teamInk, type HeatScale } from './color';
import { useChartBox } from './hooks';

export interface HeatCell {
    /** Zona de MLB, vista del receptor: 1-9 dentro (1 arriba a la izquierda), 11-14 las esquinas de afuera */
    zone: number;
    value: number | null;
    /** El valor escrito («.381», «16»); por defecto el número */
    display?: string;
    /** Segunda línea pequeña («37.2 %») */
    sub?: string;
}

export interface HeatGridProps {
    cells: HeatCell[];
    /** «Pitcheos por zona de Armstrong hoy, vista del receptor…» */
    label: string;
    /** Escala de colores (heat, zone, percentile) o un color propio que se intensifica con la opacidad */
    scale?: HeatScale | { color: string };
    /** Rango de la escala (si no, el de los valores) */
    domain?: [number, number];
    /** Lado máximo en px (300) */
    maxSize?: number;
    /** Zona elegida y qué hacer al tocar una (opcional) */
    selected?: number | null;
    onSelect?: (zone: number) => void;
    /** Nombre de cada zona para el lector de pantalla al tocar: «Arriba y adentro» */
    zoneName?: (zone: number) => string;
    /** Rótulos de la leyenda («Frío», «Caliente») */
    legend?: { low: string; high: string };
    className?: string;
}

const INNER = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const OUTER = [11, 12, 13, 14];

// Rejilla de calor: la zona de strike 3 × 3 sobre los 4 cuadrantes de afuera. Las celdas aparecen en cascada.
export const HeatGrid: React.FC<HeatGridProps> = ({ cells, label, scale = 'zone', domain, maxSize = 300, selected = null, onSelect, zoneName, legend, className = '' }) => {
    const motion = useMotion();
    const [ref, { width, seen }] = useChartBox<HTMLDivElement>();
    const size = Math.min(width, maxSize);
    const byZone = new Map(cells.map((cell) => [cell.zone, cell]));
    const hasOuter = OUTER.some((zone) => byZone.has(zone));
    const [min, max] = domain ?? extent(cells.map((cell) => cell.value), [0, 1]);
    const inset = hasOuter ? size * 0.18 : 0;
    const inner = size - inset * 2;
    const cellSize = inner / 3;

    const paint = (cell: HeatCell | undefined) => {
        if (!cell || cell.value === null) return { fill: 'rgb(var(--raised))', ink: 'rgb(var(--muted))', opacity: 1 };
        const t = fraction(cell.value, min, max);
        if (typeof scale === 'object') return { fill: scale.color, ink: t > 0.7 ? teamInk(scale.color) : 'rgb(var(--ink))', opacity: 0.14 + 0.8 * t };
        const fill = heatColor(t, scale);
        return { fill, ink: readableInk(fill), opacity: 1 };
    };

    const rect = (zone: number) => {
        if (zone > 10) {
            const half = size / 2;
            const left = zone === 11 || zone === 13 ? 0 : half;
            const top = zone === 11 || zone === 12 ? 0 : half;
            return { x: left, y: top, w: half, h: half };
        }
        const col = (zone - 1) % 3;
        const row = Math.floor((zone - 1) / 3);
        return { x: inset + col * cellSize, y: inset + row * cellSize, w: cellSize, h: cellSize };
    };

    const text = (zone: number, cell: HeatCell | undefined, ink: string) => {
        const r = rect(zone);
        const outer = zone > 10;
        // En las esquinas el número va en la punta de afuera, lejos de la zona
        const tx = outer ? (zone === 11 || zone === 13 ? r.x + 8 : r.x + r.w - 8) : r.x + r.w / 2;
        const ty = outer ? (zone === 11 || zone === 12 ? r.y + 18 : r.y + r.h - 20) : r.y + r.h / 2 - (cell?.sub ? 4 : 0);
        const anchor = outer ? (zone === 11 || zone === 13 ? 'start' : 'end') : 'middle';
        return (
            <g style={{ fill: ink }}>
                <text x={tx} y={ty} dy="0.35em" textAnchor={anchor} className="text-[15px] font-extrabold tabular-nums">
                    {cell ? (cell.value === null ? '—' : (cell.display ?? String(cell.value))) : ''}
                </text>
                {cell?.sub && (
                    <text x={tx} y={ty + 14} dy="0.35em" textAnchor={anchor} className="text-[10px] font-bold tabular-nums">
                        {cell.sub}
                    </text>
                )}
            </g>
        );
    };

    const zones = [...(hasOuter ? OUTER : []), ...INNER];

    return (
        <div className={className}>
            <div ref={ref} className="relative mx-auto w-full" style={{ maxWidth: maxSize }}>
                <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className="mx-auto block">
                    {zones.map((zone, order) => {
                        const r = rect(zone);
                        const cell = byZone.get(zone);
                        const { fill, ink, opacity } = paint(cell);
                        return (
                            <g
                                key={zone}
                                className={motion.animate && seen ? 'pro-anim-pop' : ''}
                                style={{ ...motionStyle(motion, MOTION_MS.flip, order, 30), opacity: motion.animate && !seen ? 0 : undefined }}
                            >
                                <rect x={r.x + 1} y={r.y + 1} width={r.w - 2} height={r.h - 2} rx={zone > 10 ? 6 : 3} fill={fill} fillOpacity={opacity} />
                                {selected === zone && <rect x={r.x + 2} y={r.y + 2} width={r.w - 4} height={r.h - 4} rx={3} fill="none" className="stroke-ink" strokeWidth={2.5} />}
                                {text(zone, cell, ink)}
                            </g>
                        );
                    })}
                    {hasOuter && <rect x={inset} y={inset} width={inner} height={inner} fill="none" className="stroke-ink" strokeWidth={1.5} rx={3} />}
                </svg>
                {onSelect &&
                    zones.map((zone) => {
                        const r = rect(zone);
                        const offset = (width - size) / 2;
                        const cx = zone > 10 ? (zone === 11 || zone === 13 ? r.x + 22 : r.x + r.w - 22) : r.x + r.w / 2;
                        const cy = zone > 10 ? (zone === 11 || zone === 12 ? r.y + 22 : r.y + r.h - 22) : r.y + r.h / 2;
                        const cell = byZone.get(zone);
                        return (
                            <ChartHotspot
                                key={zone}
                                x={cx + Math.max(0, offset)}
                                y={cy}
                                label={`${zoneName ? zoneName(zone) : zone}: ${cell?.display ?? cell?.value ?? '—'}`}
                                onSelect={() => onSelect(zone)}
                                active={selected === zone}
                            />
                        );
                    })}
            </div>
            {legend && typeof scale === 'string' && (
                <div className="mx-auto mt-3 flex items-center gap-2 text-[11px] font-semibold text-muted" style={{ maxWidth: maxSize }}>
                    <span className="tabular-nums">{Number.isInteger(min) ? min : min.toFixed(3).replace(/^0/, '')}</span>
                    <span className="flex-1">
                        <span className="block h-1.5 rounded-full" style={{ background: `linear-gradient(90deg, ${heatColor(0, scale)}, ${heatColor(0.5, scale)}, ${heatColor(1, scale)})` }} />
                        <span className="mt-1 flex justify-between">
                            <span>{legend.low}</span>
                            <span>{legend.high}</span>
                        </span>
                    </span>
                    <span className="tabular-nums">{Number.isInteger(max) ? max : max.toFixed(3).replace(/^0/, '')}</span>
                </div>
            )}
        </div>
    );
};
