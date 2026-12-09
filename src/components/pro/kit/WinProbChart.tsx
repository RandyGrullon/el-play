import React from 'react';
import { useMotion } from '../../../lib/motion';
import { AXIS_TEXT, ChartHotspot, MarkerBadge, useSvgId } from './chart';
import { DrawPath } from './DrawPath';
import { useChartBox } from './hooks';
import { areaPath, linePath, type Point } from './paths';
import { extent, linearScale, type Domain } from './scale';

export interface WinProbPoint {
    /** Posición en x: índice del turno, o entrada con decimales (2.5 = mitad de la 2.ª) */
    x: number;
    /** Probabilidad del equipo de ARRIBA (el visitante), de 0 a 100: 100 − homeTeamWinProbability */
    top: number;
}

export interface WinProbMarker {
    x: number;
    top: number;
    /** Lo que se ve en el círculo: «1», «2», «3» */
    badge: string;
    /** Lo que se oye: «Sencillo de Mejía en la 2.ª, +12.4 %» */
    name: string;
    onSelect?: () => void;
    active?: boolean;
}

export interface WinProbChartProps {
    points: WinProbPoint[];
    /** Arriba el visitante, abajo el local (como la cabecera: visitante a la izquierda) */
    topTeam: { abbrev: string; color: string };
    bottomTeam: { abbrev: string; color: string };
    label: string;
    height?: number;
    /** Dominio en x (si no, el de los puntos); p. ej. [0, 9] para dejar sitio a lo que falta */
    xDomain?: Domain;
    /** Rótulos del eje x (entradas) */
    xTicks?: { value: number; label: string; strong?: boolean }[];
    /** Las jugadas de mayor WPA, que se pueden tocar */
    markers?: WinProbMarker[];
    /** Rótulos «LIC 100 %», «50 %», «ESC 100 %» a la derecha */
    axisLabels?: boolean;
    /** Juego en vivo: el último punto late */
    live?: boolean;
    className?: string;
}

const PAD = { top: 8, right: 4, bottom: 22, left: 4 };

// Probabilidad de ganar partida en el 50 %: arriba el color del visitante, abajo el del local.
// La línea se dibuja al entrar (900 ms) y cada jugada nueva la extiende.
export const WinProbChart: React.FC<WinProbChartProps> = ({ points, topTeam, bottomTeam, label, height = 150, xDomain, xTicks, markers = [], axisLabels = true, live = false, className = '' }) => {
    const motion = useMotion();
    const [ref, { width, seen }] = useChartBox<HTMLDivElement>();
    const clipTop = useSvgId('wp-top');
    const clipBottom = useSvgId('wp-bottom');
    const fillTop = useSvgId('wp-fill-top');
    const fillBottom = useSvgId('wp-fill-bottom');
    const labelRoom = axisLabels ? 58 : 0;
    const bottom = height - (xTicks?.length ? PAD.bottom : 6);
    const x = linearScale(xDomain ?? extent(points.map((point) => point.x), [0, 1]), [PAD.left, width - PAD.right - labelRoom]);
    const y = linearScale([0, 100], [bottom, PAD.top]);
    const mid = y(50);
    const pts: Point[] = points.map((point) => [x(point.x), y(Math.min(100, Math.max(0, point.top)))]);
    const last = pts[pts.length - 1];
    const area = areaPath(pts, mid);

    return (
        <div ref={ref} className={`relative w-full ${className}`}>
            <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="block overflow-visible">
                <defs>
                    <clipPath id={clipTop}>
                        <rect x={0} y={0} width={width} height={mid} />
                    </clipPath>
                    <clipPath id={clipBottom}>
                        <rect x={0} y={mid} width={width} height={height - mid} />
                    </clipPath>
                    <linearGradient id={fillTop} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor={topTeam.color} stopOpacity={0.95} />
                        <stop offset="1" stopColor={topTeam.color} stopOpacity={0.3} />
                    </linearGradient>
                    <linearGradient id={fillBottom} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor={bottomTeam.color} stopOpacity={0.3} />
                        <stop offset="1" stopColor={bottomTeam.color} stopOpacity={0.95} />
                    </linearGradient>
                </defs>
                {xTicks?.map((tick) => (
                    <g key={tick.value}>
                        <line x1={x(tick.value)} x2={x(tick.value)} y1={PAD.top} y2={bottom} className="stroke-line/[0.08]" />
                        <text x={x(tick.value)} y={height - 6} textAnchor="middle" className={`text-[11px] font-semibold ${tick.strong ? 'fill-ink' : 'fill-muted'}`}>
                            {tick.label}
                        </text>
                    </g>
                ))}
                {area && (
                    <g className={motion.animate && seen ? 'pro-anim-fade' : ''} style={{ ['--pro-d' as string]: '600ms', opacity: motion.animate && !seen ? 0 : undefined }}>
                        <path d={area} fill={`url(#${fillTop})`} clipPath={`url(#${clipTop})`} />
                        <path d={area} fill={`url(#${fillBottom})`} clipPath={`url(#${clipBottom})`} />
                    </g>
                )}
                <line x1={PAD.left} x2={width - PAD.right - labelRoom} y1={mid} y2={mid} className="stroke-line/40" strokeDasharray="3 3" />
                {pts.length > 1 && <DrawPath d={linePath(pts)} seen={seen} fill="none" className="stroke-ink" strokeWidth={1.5} strokeLinejoin="round" />}
                {last && (
                    <g>
                        {live && motion.animate && <circle cx={last[0]} cy={last[1]} r={4} className="pro-anim-ping fill-ink" style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />}
                        <circle cx={last[0]} cy={last[1]} r={3.5} className="fill-ink stroke-surface" strokeWidth={1.5} />
                    </g>
                )}
                {axisLabels && (
                    <g>
                        <text x={width - PAD.right} y={PAD.top + 4} dy="0.35em" textAnchor="end" className="fill-ink text-[10px] font-extrabold">
                            {topTeam.abbrev} 100 %
                        </text>
                        <text x={width - PAD.right} y={mid} dy="0.35em" textAnchor="end" className={AXIS_TEXT}>
                            50 %
                        </text>
                        <text x={width - PAD.right} y={bottom - 4} dy="0.35em" textAnchor="end" className="fill-ink text-[10px] font-extrabold">
                            {bottomTeam.abbrev} 100 %
                        </text>
                    </g>
                )}
            </svg>
            {markers.map((marker) => {
                const cx = x(marker.x);
                const cy = y(Math.min(100, Math.max(0, marker.top)));
                return marker.onSelect ? (
                    <ChartHotspot key={`${marker.x}-${marker.badge}`} x={cx} y={cy} label={marker.name} onSelect={marker.onSelect} active={marker.active}>
                        <MarkerBadge active={marker.active}>{marker.badge}</MarkerBadge>
                    </ChartHotspot>
                ) : (
                    <span key={`${marker.x}-${marker.badge}`} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: cx, top: cy }}>
                        <MarkerBadge active={marker.active}>{marker.badge}</MarkerBadge>
                    </span>
                );
            })}
        </div>
    );
};
