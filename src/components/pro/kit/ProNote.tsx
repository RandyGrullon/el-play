import React from 'react';
import { AlertTriangle, Info, Radar } from 'lucide-react';
import { teamInk } from './color';

export type NoteTone = 'info' | 'warn' | 'neutral' | 'pending';

const TONE: Record<NoteTone, { box: string; icon: string; Icon: typeof Info }> = {
    info: { box: 'bg-accent/[0.12]', icon: 'text-accent-ink', Icon: Info },
    warn: { box: 'bg-[rgb(var(--pro-warn)/0.12)]', icon: 'text-[rgb(var(--pro-warn))]', Icon: AlertTriangle },
    neutral: { box: 'bg-raised', icon: 'text-muted', Icon: Info },
    pending: { box: 'border border-dashed border-line/20', icon: 'text-muted', Icon: Radar }
};

interface ProNoteProps {
    children: React.ReactNode;
    tone?: NoteTone;
    /** Ícono propio (18 px); `null` para no poner ninguno */
    icon?: React.ReactNode | null;
    /** Primera frase en negrita: «Abridores: por anunciar.» */
    title?: React.ReactNode;
    className?: string;
}

// Nota honesta: lo que MLB no manda, de dónde sale un dato o por qué se ve otra temporada.
export const ProNote: React.FC<ProNoteProps> = ({ children, tone = 'info', icon, title, className = '' }) => {
    const { box, icon: iconTone, Icon } = TONE[tone];
    return (
        <div className={`flex items-start gap-2.5 rounded-2xl px-3 py-2.5 text-[13px] leading-[18px] ${box} ${className}`}>
            {icon !== null && <span className={`mt-px shrink-0 ${iconTone}`}>{icon ?? <Icon className="h-[18px] w-[18px]" aria-hidden="true" />}</span>}
            <div className="min-w-0">
                {title && <b className="font-bold">{title} </b>}
                {children}
            </div>
        </div>
    );
};

interface MirrorRowProps {
    /** Qué se compara (centro, en mayúsculas pequeñas) */
    label: React.ReactNode;
    left: React.ReactNode;
    right: React.ReactNode;
    /** Lado con el mejor valor: va en una píldora con el color de su equipo */
    best?: 'left' | 'right' | null;
    leftColor?: string;
    rightColor?: string;
    /** Línea bajo la etiqueta («menos es mejor») */
    sub?: React.ReactNode;
    className?: string;
}

const Value: React.FC<{ children: React.ReactNode; color?: string; best: boolean; align: 'left' | 'right' }> = ({ children, color, best, align }) => (
    <span className={`flex min-w-0 ${align === 'right' ? 'justify-end' : 'justify-start'}`}>
        <span
            className={`inline-flex items-baseline gap-1 font-condensed text-xl font-extrabold leading-none tabular-nums ${best ? 'rounded-full px-2.5 py-1' : 'py-1'}`}
            style={best && color ? { backgroundColor: color, color: teamInk(color) } : undefined}
        >
            {children}
        </span>
    </span>
);

// Fila del cara a cara en espejo: valor del visitante, qué se mide, valor del local. El mejor, resaltado.
export const MirrorRow: React.FC<MirrorRowProps> = ({ label, left, right, best = null, leftColor, rightColor, sub, className = '' }) => (
    <div className={`grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-t border-line/10 py-2.5 ${className}`}>
        <Value color={leftColor} best={best === 'left'} align="left">
            {left}
        </Value>
        <span className="max-w-[9rem] text-center">
            <span className="block text-[11px] font-extrabold uppercase tracking-[0.5px] text-muted">{label}</span>
            {sub && <span className="block text-[10px] text-muted">{sub}</span>}
        </span>
        <Value color={rightColor} best={best === 'right'} align="right">
            {right}
        </Value>
    </div>
);
