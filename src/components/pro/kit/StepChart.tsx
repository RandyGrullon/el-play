import React from 'react';
import { AXIS_TEXT, ChartHotspot, MarkerBadge } from './chart';
import { DrawPath } from './DrawPath';
import { useChartBox } from './hooks';
import { stepPath } from './paths';
import { linearScale, niceDomain, niceTicks } from './scale';

export interface StepSeries {
    id: string;
    name: string;
    /** Color del equipo */
    color: string;
    /** Carreras ACUMULADAS al terminar cada entrada (1.ª, 2.ª…); se corta donde va el juego */
    values: number[];
}

export interface StepMarker {
    seriesId: string;
    /** Entrada (1 = la 1.ª) */
    inning: number;
    /** Texto del círculo: «HR» */
    badge: string;
    /** «Jonrón de Made en la 1.ª» */
    name: string;
    onSelect?: () => void;
}

export interface StepChartProps {
    series: StepSeries[];
    /** Entradas del eje (9, o las extras que hubo) */
    innings: number;
    label: string;
    height?: number;
    markers?: StepMarker[];
    /** Entrada en curso (rótulo resaltado) */
    currentInning?: number | null;
    className?: string;
}

const PAD = { top: 10, right: 26, bottom: 22, left: 8 };

// Gráfica del marcador: escalones por entrada en el color de cada equipo, con íconos en los jonrones.
export const StepChart: React.FC<StepChartProps> = ({ series, innings, label, height = 150, markers = [], currentInning = null, className = '' }) => {
    const [ref, { width, seen }] = useChartBox<HTMLDivElement>();
    const total = Math.max(1, innings);
    const maxRuns = Math.max(1, ...series.flatMap((item) => item.values));
    const [, top] = niceDomain(0, maxRuns, 3);
    const x = linearScale([0, total], [PAD.left, width - PAD.right]);
    const y = linearScale([0, top], [height - PAD.bottom, PAD.top]);
    const ticks = niceTicks(0, top, 3);
    const inningX = (inning: number) => x(inning - 0.5);

    return (
        <div ref={ref} className={`relative w-full ${className}`}>
            <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="block overflow-visible">
                {ticks.map((tick) => (
                    <g key={tick}>
                        <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} className="stroke-line/[0.08]" />
                        <text x={width - PAD.right + 6} y={y(tick)} dy="0.35em" className={AXIS_TEXT}>
                            {tick}
                        </text>
                    </g>
                ))}
                {Array.from({ length: total }, (_, index) => (
                    <text key={index} x={inningX(index + 1)} y={height - 6} textAnchor="middle" className={`text-[11px] font-semibold ${currentInning === index + 1 ? 'fill-ink' : 'fill-muted'}`}>
                        {index + 1}
                    </text>
                ))}
                {series.map((item, index) => (
                    <DrawPath
                        key={item.id}
                        d={stepPath(item.values.slice(0, total), x, y)}
                        seen={seen}
                        index={index}
                        fill="none"
                        stroke={item.color}
                        strokeWidth={2.5}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                    />
                ))}
            </svg>
            {markers.map((marker) => {
                const item = series.find((entry) => entry.id === marker.seriesId);
                const runs = item?.values[marker.inning - 1];
                if (runs === undefined) return null;
                const cx = inningX(marker.inning);
                const cy = y(runs);
                const badge = <MarkerBadge color="rgb(var(--gold))">{marker.badge}</MarkerBadge>;
                return marker.onSelect ? (
                    <ChartHotspot key={`${marker.seriesId}-${marker.inning}-${marker.badge}`} x={cx} y={cy} label={marker.name} onSelect={marker.onSelect}>
                        {badge}
                    </ChartHotspot>
                ) : (
                    <span key={`${marker.seriesId}-${marker.inning}-${marker.badge}`} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: cx, top: cy }}>
                        {badge}
                    </span>
                );
            })}
        </div>
    );
};
