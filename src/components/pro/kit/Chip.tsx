import React from 'react';
import { TeamLogo } from '../../ui/TeamLogo';
import { teamInk } from './color';

export type ChipTone = 'neutral' | 'live' | 'up' | 'down' | 'warn' | 'accent' | 'fantasy';

const TONE: Record<ChipTone, string> = {
    neutral: 'bg-raised text-ink',
    live: 'bg-live/15 text-[rgb(var(--pro-live))]',
    up: 'bg-[rgb(var(--pro-up)/0.15)] text-[rgb(var(--pro-up))]',
    down: 'bg-[rgb(var(--pro-down)/0.15)] text-[rgb(var(--pro-down))]',
    warn: 'bg-[rgb(var(--pro-warn)/0.15)] text-[rgb(var(--pro-warn))]',
    accent: 'bg-accent/15 text-accent-ink',
    fantasy: 'bg-[rgb(var(--pro-fantasy)/0.15)] text-[rgb(var(--pro-fantasy))]'
};

interface ChipProps {
    children: React.ReactNode;
    tone?: ChipTone;
    /** Ícono de 14 px a la izquierda (lucide) */
    icon?: React.ReactNode;
    /** Borde punteado: dato que todavía no llega («por jugar») */
    dashed?: boolean;
    className?: string;
}

// Chip informativo (no se toca): «G1», «BB», «Presión ×2.04», «Actualizado hace 3 s».
export const Chip: React.FC<ChipProps> = ({ children, tone = 'neutral', icon, dashed = false, className = '' }) => (
    <span className={`inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-xs font-bold ${dashed ? 'border border-dashed border-line/25 bg-transparent text-muted' : TONE[tone]} ${className}`}>
        {icon}
        {children}
    </span>
);

interface ChipButtonProps {
    children: React.ReactNode;
    active: boolean;
    onClick: () => void;
    icon?: React.ReactNode;
    /** Nombre completo si el texto visible es corto («AVG» → «Ordenar por promedio») */
    ariaLabel?: string;
    disabled?: boolean;
    className?: string;
}

// Chip que se toca (filtro u opción): 44 px de alto, el activo en tinta con texto del fondo (como los días de la portada).
export const ChipButton: React.FC<ChipButtonProps> = ({ children, active, onClick, icon, ariaLabel, disabled = false, className = '' }) => (
    <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        aria-label={ariaLabel}
        disabled={disabled}
        className={`inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[13px] font-bold transition-colors duration-200 disabled:opacity-40 ${
            active ? 'bg-ink text-bg' : 'bg-raised text-ink hover:bg-line/10'
        } ${className}`}
    >
        {icon}
        {children}
    </button>
);

interface ChipRowProps {
    children: React.ReactNode;
    /** Nombre del grupo para lectores de pantalla */
    label: string;
    /** Llega hasta el borde de la pantalla (compensa el px-4 de la página) */
    bleed?: boolean;
    className?: string;
}

// Franja de chips que se desliza de lado sin barra visible; nunca ensancha la página.
export const ChipRow: React.FC<ChipRowProps> = ({ children, label, bleed = true, className = '' }) => (
    <div role="group" aria-label={label} className={`flex min-w-0 items-center gap-2 overflow-x-auto scrollbar-none ${bleed ? '-mx-4 px-4' : ''} ${className}`} style={{ scrollPaddingInline: 16 }}>
        {children}
    </div>
);

interface TeamChipProps {
    team: { id: number; abbrev: string; logo: string; color: string; name?: string; flag?: string | null };
    /** Texto (la sigla por defecto) */
    children?: React.ReactNode;
    /** Logo a la izquierda (lado del visitante) o a la derecha */
    logo?: 'start' | 'end';
    size?: 'sm' | 'md';
    className?: string;
}

// Píldora con el color del equipo, su sigla y el logo en un círculo blanco (cara a cara, pronósticos).
export const TeamChip: React.FC<TeamChipProps> = ({ team, children, logo = 'end', size = 'md', className = '' }) => {
    const logoSize = size === 'md' ? 20 : 16;
    const mark = (
        <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-white p-0.5">
            <TeamLogo team={team} size={logoSize} />
        </span>
    );
    return (
        <span
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full font-extrabold ${size === 'md' ? 'h-7 text-[13px]' : 'h-6 text-xs'} ${logo === 'end' ? 'pl-2.5 pr-1' : 'pl-1 pr-2.5'} ${className}`}
            style={{ backgroundColor: team.color, color: teamInk(team.color) }}
        >
            {logo === 'start' && mark}
            {children ?? team.abbrev}
            {logo === 'end' && mark}
        </span>
    );
};
