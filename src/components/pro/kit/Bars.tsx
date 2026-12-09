import React from 'react';
import { MOTION_EASE, MOTION_MS, motionStyle, useMotion } from '../../../lib/motion';
import { GrowBar } from './GrowBar';
import { useInView } from './hooks';

export interface HBarRow {
    id: string;
    /** Nombre para el lector de pantalla («Toros del Este») */
    name: string;
    /** Lo que se ve a la izquierda (logo + sigla); por defecto `name` */
    label?: React.ReactNode;
    value: number | null;
    /** El valor escrito (.285, 3.72); por defecto el número tal cual */
    display?: string;
    /** Color de la barra (el del equipo); acento por defecto */
    color?: string;
    /** Valor en negrita (el líder, tu equipo) */
    emphasis?: boolean;
}

export interface HBarChartProps {
    rows: HBarRow[];
    /** Qué compara: «Promedio de bateo por equipo, de mayor a menor» */
    label: string;
    /** Máximo de la escala (si no, el mayor valor) */
    max?: number;
    /**
     * Con `center` las barras salen de ese valor hacia los lados (p. ej. el promedio de la liga):
     * a la derecha lo que está por encima y a la izquierda lo que está por debajo.
     */
    center?: number;
    /** Si menos es mejor (EFE, WHIP): con `center`, lo de abajo del promedio se pinta hacia la derecha */
    lowerIsBetter?: boolean;
    /** Línea vertical de referencia (promedio de la liga) sin `center` */
    reference?: { value: number; label?: string };
    /** Ancho de la columna del rótulo (px) */
    labelWidth?: number;
    /** Alto de la barra (h-2 por defecto) */
    barClassName?: string;
    className?: string;
}

// Barras horizontales con el color de cada equipo; crecen escalonadas (40 ms por fila) al entrar en pantalla.
export const HBarChart: React.FC<HBarChartProps> = ({ rows, label, max, center, lowerIsBetter = false, reference, labelWidth = 92, barClassName = 'h-2', className = '' }) => {
    const [ref, seen] = useInView<HTMLDivElement>();
    const values = rows.map((row) => row.value).filter((value): value is number => value !== null && Number.isFinite(value));
    const summary = `${label}: ${rows.map((row) => `${row.name} ${row.display ?? row.value ?? '—'}`).join(', ')}`;
    const top = max ?? Math.max(0, ...values);
    const spread = center !== undefined ? Math.max(1e-9, ...values.map((value) => Math.abs(value - center))) : 0;

    return (
        <div ref={ref} role="img" aria-label={summary} className={`space-y-1.5 ${className}`}>
            {rows.map((row, index) => {
                const color = row.color ?? 'rgb(var(--accent))';
                return (
                    <div key={row.id} className="grid items-center gap-2" style={{ gridTemplateColumns: `${labelWidth}px minmax(0, 1fr) auto` }}>
                        <span className="flex min-w-0 items-center gap-1.5 truncate text-[13px] font-bold">{row.label ?? row.name}</span>
                        {row.value === null ? (
                            <span className="h-2 rounded-full bg-line/10" />
                        ) : center !== undefined ? (
                            <DivergingBar value={row.value} center={center} spread={spread} color={color} lowerIsBetter={lowerIsBetter} index={index} seen={seen} className={barClassName} />
                        ) : (
                            <span className="relative block">
                                <GrowBar value={top > 0 ? row.value / top : 0} color={color} index={index} seen={seen} className={barClassName} />
                                {reference && top > 0 && (
                                    <span aria-hidden="true" className="absolute -bottom-1 -top-1 w-px bg-ink/60" style={{ left: `${Math.min(1, reference.value / top) * 100}%` }} />
                                )}
                            </span>
                        )}
                        <span className={`min-w-[2.75rem] text-right text-[13px] tabular-nums ${row.emphasis ? 'font-extrabold' : 'font-semibold text-ink/80'}`}>{row.display ?? row.value ?? '—'}</span>
                    </div>
                );
            })}
        </div>
    );
};

interface DivergingBarProps {
    value: number;
    /** Desde dónde sale (0 para la diferencia de carreras; el promedio de la liga) */
    center?: number;
    /** Distancia al centro que llena medio carril */
    spread: number;
    /** Color fijo; si no, verde para bien y rojo para mal */
    color?: string;
    lowerIsBetter?: boolean;
    index?: number;
    seen?: boolean;
    className?: string;
}

// Barra divergente: sale de una línea central hacia la derecha (arriba del centro) o la izquierda (abajo).
export const DivergingBar: React.FC<DivergingBarProps> = ({ value, center = 0, spread, color, lowerIsBetter = false, index = 0, seen: seenProp, className = 'h-2' }) => {
    const motion = useMotion();
    const [ref, seenSelf] = useInView<HTMLSpanElement>();
    const seen = seenProp ?? seenSelf;
    const delta = value - center;
    const right = lowerIsBetter ? delta < 0 : delta > 0;
    const good = right;
    const share = Math.min(1, Math.abs(delta) / Math.max(1e-9, spread)) * 50;
    const fill = color ?? (good ? 'rgb(var(--pro-up))' : 'rgb(var(--pro-down))');
    const style: React.CSSProperties = {
        width: `${share}%`,
        background: fill,
        transition: motion.animate ? `width ${MOTION_MS.bar}ms ${MOTION_EASE}` : undefined,
        transform: motion.animate && !seen ? 'scaleX(0)' : undefined,
        ...motionStyle(motion, MOTION_MS.bar, index),
        ['--pro-origin' as string]: right ? 'left center' : 'right center',
        ...(right ? { left: '50%' } : { right: '50%' })
    };
    return (
        <span ref={ref} aria-hidden="true" className={`relative block overflow-hidden rounded-full bg-line/10 ${className}`}>
            <span className={`absolute inset-y-0 ${right ? 'rounded-r-full' : 'rounded-l-full'} ${motion.animate && seen ? 'pro-anim-grow-x' : ''}`} style={style} />
            <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-ink/50" />
        </span>
    );
};

interface MirrorBarProps {
    left: { value: number; color: string };
    right: { value: number; color: string };
    /** Escala: lo que llena medio carril (si no, el mayor de los dos) */
    max?: number;
    index?: number;
    className?: string;
}

// Barras en espejo del cara a cara: cada lado crece desde el centro hacia su equipo.
export const MirrorBar: React.FC<MirrorBarProps> = ({ left, right, max, index = 0, className = 'h-1.5' }) => {
    const [ref, seen] = useInView<HTMLDivElement>();
    const top = max ?? Math.max(left.value, right.value, 1e-9);
    return (
        <div ref={ref} aria-hidden="true" className="grid grid-cols-2 gap-1">
            <GrowBar value={top > 0 ? left.value / top : 0} color={left.color} origin="right" index={index} seen={seen} className={className} />
            <GrowBar value={top > 0 ? right.value / top : 0} color={right.color} origin="left" index={index} seen={seen} className={className} />
        </div>
    );
};
