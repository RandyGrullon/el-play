import React from 'react';
import { MOTION_MS, motionStyle, useMotion } from '../../../lib/motion';
import { AXIS_TEXT } from './chart';
import { useChartBox } from './hooks';
import { linearScale, niceTicks, type Domain } from './scale';

export interface ScatterPoint {
    id: string;
    x: number;
    y: number;
    /** Color del equipo o del tipo de pitcheo */
    color: string;
    /** Para el lector de pantalla y el botón de tocar */
    name: string;
    /** Rótulo visible junto al punto («SI», «G. Celestino») */
    label?: string;
    /** Radio en px (5) */
    r?: number;
    /** Radio de la nube punteada alrededor (la dispersión de un tipo de pitcheo) */
    halo?: number;
    /** Tenue (lo que no pasa el filtro) */
    muted?: boolean;
}

export interface ScatterChartProps {
    points: ScatterPoint[];
    label: string;
    xDomain: Domain;
    yDomain: Domain;
    height?: number;
    xTicks?: number[];
    yTicks?: number[];
    formatX?: (value: number) => string;
    formatY?: (value: number) => string;
    /** Título de los ejes («HB · quiebre horizontal», «IVB · subida inducida») */
    xLabel?: string;
    yLabel?: string;
    /** Líneas de referencia (0, promedio de la liga): forman los cuadrantes */
    refX?: { value: number; label?: string };
    refY?: { value: number; label?: string };
    /** Rótulos de cada cuadrante («ÉLITE», «SOLO PODER») */
    quadrants?: { tl?: string; tr?: string; bl?: string; br?: string };
    /** Cuadrante sombreado con el acento */
    highlightQuadrant?: 'tl' | 'tr' | 'bl' | 'br';
    /** Punto elegido: lleva anillo y late una vez */
    selectedId?: string | null;
    /** Tocar cerca de un punto (24 px) lo elige. La pantalla debe dar otra vía con teclado (buscador o lista). */
    onSelect?: (id: string) => void;
    className?: string;
}

const PAD = { top: 10, right: 12, bottom: 34, left: 44 };

// Nube de puntos: IVB vs HB por tipo de pitcheo, OBP vs SLG de los calificados, velocidad de salida vs ángulo.
export const ScatterChart: React.FC<ScatterChartProps> = ({
    points,
    label,
    xDomain,
    yDomain,
    height = 260,
    xTicks,
    yTicks,
    formatX = String,
    formatY = String,
    xLabel,
    yLabel,
    refX,
    refY,
    quadrants,
    highlightQuadrant,
    selectedId = null,
    onSelect,
    className = ''
}) => {
    const motion = useMotion();
    const [ref, { width, seen }] = useChartBox<HTMLDivElement>();
    const left = PAD.left;
    const right = width - PAD.right;
    const top = PAD.top;
    const bottom = height - PAD.bottom;
    const x = linearScale(xDomain, [left, right]);
    const y = linearScale(yDomain, [bottom, top]);
    const xt = xTicks ?? niceTicks(xDomain[0], xDomain[1], 4);
    const yt = yTicks ?? niceTicks(yDomain[0], yDomain[1], 4);
    const cx = refX ? x(refX.value) : (left + right) / 2;
    const cy = refY ? y(refY.value) : (top + bottom) / 2;

    const pick = (event: React.MouseEvent<SVGSVGElement>) => {
        if (!onSelect) return;
        const box = event.currentTarget.getBoundingClientRect();
        const px = event.clientX - box.left;
        const py = event.clientY - box.top;
        let best: { id: string; d: number } | null = null;
        for (const point of points) {
            const d = Math.hypot(x(point.x) - px, y(point.y) - py);
            if (d <= 24 && (!best || d < best.d)) best = { id: point.id, d };
        }
        if (best) onSelect(best.id);
    };

    const quadrantRect = (which: 'tl' | 'tr' | 'bl' | 'br') => {
        const qx = which.endsWith('l') ? left : cx;
        const qy = which.startsWith('t') ? top : cy;
        return { x: qx, y: qy, w: which.endsWith('l') ? cx - left : right - cx, h: which.startsWith('t') ? cy - top : bottom - cy };
    };

    return (
        <div ref={ref} className={`relative w-full ${className}`}>
            <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className={`block overflow-visible ${onSelect ? 'cursor-pointer' : ''}`} onClick={pick}>
                {highlightQuadrant && (() => {
                    const q = quadrantRect(highlightQuadrant);
                    return <rect x={q.x} y={q.y} width={Math.max(0, q.w)} height={Math.max(0, q.h)} className="fill-accent/[0.12]" />;
                })()}
                {xt.map((tick) => (
                    <g key={`x${tick}`}>
                        <line x1={x(tick)} x2={x(tick)} y1={top} y2={bottom} className="stroke-line/[0.07]" />
                        <text x={x(tick)} y={bottom + 14} textAnchor="middle" className={AXIS_TEXT}>
                            {formatX(tick)}
                        </text>
                    </g>
                ))}
                {yt.map((tick) => (
                    <g key={`y${tick}`}>
                        <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} className="stroke-line/[0.07]" />
                        <text x={left - 6} y={y(tick)} dy="0.35em" textAnchor="end" className={AXIS_TEXT}>
                            {formatY(tick)}
                        </text>
                    </g>
                ))}
                {refX && <line x1={cx} x2={cx} y1={top} y2={bottom} className="stroke-line/40" strokeDasharray="4 4" />}
                {refY && <line x1={left} x2={right} y1={cy} y2={cy} className="stroke-line/40" strokeDasharray="4 4" />}
                {refX?.label && (
                    <text x={cx + 4} y={top + 10} className="fill-muted text-[10px] font-bold">
                        {refX.label}
                    </text>
                )}
                {refY?.label && (
                    <text x={right - 2} y={cy - 5} textAnchor="end" className="fill-muted text-[10px] font-bold">
                        {refY.label}
                    </text>
                )}
                {quadrants &&
                    (['tl', 'tr', 'bl', 'br'] as const).map((which) => {
                        const text = quadrants[which];
                        if (!text) return null;
                        const q = quadrantRect(which);
                        const isLeft = which.endsWith('l');
                        const isTop = which.startsWith('t');
                        return (
                            <text key={which} x={isLeft ? q.x + 8 : q.x + q.w - 8} y={isTop ? q.y + 16 : q.y + q.h - 8} textAnchor={isLeft ? 'start' : 'end'} className="fill-muted text-[10px] font-extrabold uppercase tracking-[0.6px]">
                                {text}
                            </text>
                        );
                    })}
                {points.map((point, index) => {
                    const px = x(point.x);
                    const py = y(point.y);
                    const r = point.r ?? 5;
                    const selected = point.id === selectedId;
                    return (
                        <g
                            key={point.id}
                            className={motion.animate && seen ? 'pro-anim-pop' : ''}
                            style={{ ...motionStyle(motion, MOTION_MS.flip, index, 15), opacity: motion.animate && !seen ? 0 : point.muted ? 0.3 : 1 }}
                        >
                            {point.halo ? <circle cx={px} cy={py} r={point.halo} fill={point.color} fillOpacity={0.12} stroke={point.color} strokeOpacity={0.6} strokeDasharray="3 3" /> : null}
                            {selected && motion.animate && <circle cx={px} cy={py} r={r + 2} fill={point.color} className="pro-anim-ping" style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />}
                            <circle cx={px} cy={py} r={selected ? r + 2 : r} fill={point.color} className={selected ? 'stroke-ink' : 'stroke-surface'} strokeWidth={selected ? 2.5 : 1.5} />
                            {point.label && (
                                <text x={px} y={py + r + 12} textAnchor="middle" className="fill-ink text-[11px] font-extrabold">
                                    {point.label}
                                </text>
                            )}
                        </g>
                    );
                })}
                {xLabel && (
                    <text x={(left + right) / 2} y={height - 2} textAnchor="middle" className="fill-muted text-[11px] font-bold">
                        {xLabel}
                    </text>
                )}
                {yLabel && (
                    <text x={12} y={(top + bottom) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(top + bottom) / 2})`} className="fill-muted text-[11px] font-bold">
                        {yLabel}
                    </text>
                )}
            </svg>
        </div>
    );
};
