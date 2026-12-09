import React from 'react';
import { useMotion } from '../../../lib/motion';
import { AXIS_TEXT } from './chart';
import { DrawPath } from './DrawPath';
import { useChartBox } from './hooks';
import { areaPath, linePath, type Point } from './paths';
import { extent, linearScale, niceDomain, niceTicks, type Domain } from './scale';

export interface LinePoint {
    x: number;
    /** null deja un hueco (día sin juego, dato que no llegó) */
    y: number | null;
}

export interface LineSeries {
    id: string;
    /** Nombre para la leyenda y el lector de pantalla */
    name: string;
    /** Color del equipo (hex) o del tema: 'rgb(var(--accent))' */
    color: string;
    points: LinePoint[];
    /** Punteada (promedio de la liga, proyección): no se dibuja animada, aparece */
    dashed?: boolean;
    /** Grosor (2; el favorito 3.5) */
    width?: number;
    /** Área suave debajo, hasta el piso de la gráfica */
    area?: boolean;
    /** Punto al final (con el valor) */
    endDot?: boolean;
    /** Rótulo al final de la línea («EST», «Tú 96») */
    endLabel?: string;
}

export interface LineChartProps {
    series: LineSeries[];
    /** Qué muestra, para el lector de pantalla: «Juegos sobre .500 por fecha…» */
    label: string;
    height?: number;
    xDomain?: Domain;
    yDomain?: Domain;
    /** Marcas del eje x con su texto («Inicio», «vie 16», «Hoy») */
    xTicks?: { value: number; label: string; strong?: boolean }[];
    /** Marcas del eje y (si no, unas 4 redondas) */
    yTicks?: number[];
    formatY?: (value: number) => string;
    /** Línea de referencia horizontal punteada (.500, promedio de la liga) */
    reference?: { y: number; label?: string };
    /** Franja sombreada en y (la línea de corte del 4.º) */
    band?: { from: number; to: number; label?: string };
    /** Zona sombreada en x (lo que falta por jugar) */
    xBand?: { from: number; to: number; label?: string };
    /** Serie resaltada: las demás quedan al 25 % */
    highlight?: string | null;
    className?: string;
}

const PAD = { top: 10, right: 10, bottom: 22, left: 34 };

// Línea o tendencia multiserie: carrera por la clasificación, puntos por día, OPS móvil, velocidad por pitcheo.
export const LineChart: React.FC<LineChartProps> = ({ series, label, height = 180, xDomain, yDomain, xTicks, yTicks, formatY = String, reference, band, xBand, highlight = null, className = '' }) => {
    const motion = useMotion();
    const [ref, { width, seen }] = useChartBox<HTMLDivElement>();
    const labelRoom = series.some((item) => item.endLabel) ? 44 : 0;
    const allX = series.flatMap((item) => item.points.map((point) => point.x));
    const allY = series.flatMap((item) => item.points.map((point) => point.y));
    if (reference) allY.push(reference.y);
    const xd = xDomain ?? extent(allX, [0, 1]);
    const [rawMin, rawMax] = extent(allY, [0, 1]);
    const yd = yDomain ?? niceDomain(rawMin, rawMax, 4);
    const x = linearScale(xd, [PAD.left, width - PAD.right - labelRoom]);
    const y = linearScale(yd, [height - PAD.bottom, PAD.top]);
    const ticks = yTicks ?? niceTicks(yd[0], yd[1], 4);

    return (
        <div ref={ref} className={`relative w-full ${className}`}>
            <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="block overflow-visible">
                {xBand && (
                    <g>
                        <rect x={x(xBand.from)} y={PAD.top} width={Math.max(0, x(xBand.to) - x(xBand.from))} height={height - PAD.top - PAD.bottom} rx={8} className="fill-line/[0.05] stroke-line/20" strokeDasharray="3 3" />
                        {xBand.label && (
                            <text x={x(xBand.from) + 6} y={PAD.top + 14} className="fill-muted text-[10px] font-extrabold uppercase">
                                {xBand.label}
                            </text>
                        )}
                    </g>
                )}
                {band && (
                    <g>
                        <rect x={PAD.left} y={y(Math.max(band.from, band.to))} width={width - PAD.left - PAD.right - labelRoom} height={Math.abs(y(band.from) - y(band.to))} className="fill-accent/[0.12]" />
                        {band.label && (
                            <text x={PAD.left + 6} y={y(Math.min(band.from, band.to)) - 4} className="fill-accent-ink text-[10px] font-extrabold uppercase">
                                {band.label}
                            </text>
                        )}
                    </g>
                )}
                {ticks.map((tick) => (
                    <g key={tick}>
                        <line x1={PAD.left} x2={width - PAD.right - labelRoom} y1={y(tick)} y2={y(tick)} className="stroke-line/[0.08]" />
                        <text x={PAD.left - 6} y={y(tick)} dy="0.35em" textAnchor="end" className={AXIS_TEXT}>
                            {formatY(tick)}
                        </text>
                    </g>
                ))}
                {reference && (
                    <g>
                        <line x1={PAD.left} x2={width - PAD.right - labelRoom} y1={y(reference.y)} y2={y(reference.y)} className="stroke-line/40" strokeDasharray="4 4" />
                        {reference.label && (
                            <text x={width - PAD.right - labelRoom} y={y(reference.y) - 5} textAnchor="end" className="fill-muted text-[10px] font-bold">
                                {reference.label}
                            </text>
                        )}
                    </g>
                )}
                {xTicks?.map((tick) => (
                    <text key={tick.value} x={x(tick.value)} y={height - 6} textAnchor="middle" className={`text-[11px] font-semibold ${tick.strong ? 'fill-accent-ink' : 'fill-muted'}`}>
                        {tick.label}
                    </text>
                ))}
                {series.map((item, index) => {
                    const points: (Point | null)[] = item.points.map((point) => (point.y === null ? null : [x(point.x), y(point.y)]));
                    const solid = points.filter((point): point is Point => point !== null);
                    const last = solid[solid.length - 1];
                    const dim = highlight !== null && highlight !== item.id;
                    const strokeWidth = item.width ?? 2;
                    return (
                        <g key={item.id} style={{ opacity: dim ? 0.25 : 1, transition: motion.animate ? 'opacity 200ms ease' : undefined }}>
                            {item.area && solid.length > 1 && <path d={areaPath(solid, height - PAD.bottom)} fill={item.color} opacity={0.14} />}
                            {item.dashed ? (
                                <path d={linePath(points)} fill="none" stroke={item.color} strokeWidth={strokeWidth} strokeDasharray="4 4" strokeLinecap="round" className={motion.animate && seen ? 'pro-anim-fade' : ''} opacity={motion.animate && !seen ? 0 : 1} />
                            ) : (
                                <DrawPath d={linePath(points)} seen={seen} index={index} fill="none" stroke={item.color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
                            )}
                            {item.endDot && last && <circle cx={last[0]} cy={last[1]} r={strokeWidth + 2} fill={item.color} className="stroke-surface" strokeWidth={2} />}
                            {item.endLabel && last && (
                                <text x={last[0] + 8} y={last[1]} dy="0.35em" className="fill-ink text-[11px] font-extrabold">
                                    {item.endLabel}
                                </text>
                            )}
                        </g>
                    );
                })}
            </svg>
        </div>
    );
};
