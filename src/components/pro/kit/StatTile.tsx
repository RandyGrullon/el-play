import React from 'react';
import { useTranslation } from 'react-i18next';
import { CountUp } from './CountUp';

export interface DeltaProps {
    /** Variación con signo (lo que subió o bajó) */
    value: number;
    /** Cómo se escribe sin signo (la flecha ya lo dice): «8», «.057», «1.6 mph» */
    display?: string;
    /** Si subir es bueno (por defecto) o malo (EFE, WHIP, K% del bateador) */
    better?: 'higher' | 'lower';
    variant?: 'chip' | 'text';
    className?: string;
}

const Arrow: React.FC<{ up: boolean }> = ({ up }) => (
    <svg aria-hidden="true" width="8" height="8" viewBox="0 0 10 10" className="shrink-0">
        <path d={up ? 'M5 1 L9.5 8.5 H0.5 Z' : 'M5 9 L9.5 1.5 H0.5 Z'} fill="currentColor" />
    </svg>
);

// Variación con flecha y color: verde si es para bien, rojo si es para mal (según `better`).
export const Delta: React.FC<DeltaProps> = ({ value, display, better = 'higher', variant = 'chip', className = '' }) => {
    const { t } = useTranslation();
    const text = display ?? String(Math.abs(value));
    if (!Number.isFinite(value) || value === 0) {
        return (
            <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-extrabold text-muted ${className}`}>
                <span aria-hidden="true">=</span>
                <span className="sr-only">{t('pro.kit.delta.same')}</span>
            </span>
        );
    }
    const up = value > 0;
    const good = up === (better === 'higher');
    const tone = good ? 'text-[rgb(var(--pro-up))]' : 'text-[rgb(var(--pro-down))]';
    const chip = variant === 'chip' ? (good ? 'bg-[rgb(var(--pro-up)/0.15)]' : 'bg-[rgb(var(--pro-down)/0.15)]') : '';
    return (
        <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums ${tone} ${chip} ${className}`}>
            <Arrow up={up} />
            <span aria-hidden="true">{text}</span>
            <span className="sr-only">{t(up ? 'pro.kit.delta.up' : 'pro.kit.delta.down', { value: text })}</span>
        </span>
    );
};

export type TileTone = 'default' | 'live' | 'up' | 'down' | 'warn' | 'accent';

const TONE: Record<TileTone, string> = {
    default: '',
    live: 'text-[rgb(var(--pro-live))]',
    up: 'text-[rgb(var(--pro-up))]',
    down: 'text-[rgb(var(--pro-down))]',
    warn: 'text-[rgb(var(--pro-warn))]',
    accent: 'text-accent-ink'
};

const SIZE = {
    sm: 'text-[24px]',
    md: 'text-[30px]',
    lg: 'text-[38px]'
} as const;

export interface StatTileProps {
    /** La cifra ya escrita (o usa `countTo` para que cuente) */
    value?: React.ReactNode;
    /** Número que cuenta desde 0 al entrar en pantalla */
    countTo?: number;
    /** Formato del número que cuenta */
    format?: (value: number) => string;
    /** Unidad pequeña junto a la cifra: «pts», «mph», «%» */
    unit?: React.ReactNode;
    label: React.ReactNode;
    /** Línea pequeña debajo de la etiqueta */
    sub?: React.ReactNode;
    delta?: DeltaProps;
    size?: keyof typeof SIZE;
    align?: 'start' | 'center';
    tone?: TileTone;
    /** Borde con el degradado de la marca */
    gradient?: boolean;
    className?: string;
}

// Tile de cifra PRO: fondo elevado, radio 16, número grande en Barlow Condensed y etiqueta en mayúsculas.
export const StatTile: React.FC<StatTileProps> = ({ value, countTo, format, unit, label, sub, delta, size = 'md', align = 'start', tone = 'default', gradient = false, className = '' }) => {
    const centered = align === 'center';
    const tile = (
        <div className={`flex h-full min-w-0 flex-col gap-1 bg-raised px-3 py-2.5 ${gradient ? 'rounded-[15px]' : 'rounded-2xl'} ${centered ? 'items-center text-center' : ''} ${gradient ? '' : className}`}>
            <div className={`flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 ${centered ? 'justify-center' : ''}`}>
                <span className={`font-condensed font-extrabold leading-none tabular-nums ${SIZE[size]} ${TONE[tone]}`}>
                    {countTo !== undefined ? <CountUp value={countTo} format={format} /> : value}
                </span>
                {unit && <span className="text-xs font-bold text-muted">{unit}</span>}
                {delta && <Delta {...delta} />}
            </div>
            <span className="max-w-full text-[11px] font-extrabold uppercase leading-tight tracking-[0.5px] text-muted [hyphens:auto] [overflow-wrap:anywhere]">{label}</span>
            {sub && <span className="text-[11px] leading-snug text-muted">{sub}</span>}
        </div>
    );
    if (!gradient) return tile;
    return <div className={`min-w-0 rounded-2xl bg-[image:var(--pro-gradient)] p-px ${className}`}>{tile}</div>;
};

interface GradientCardProps extends React.HTMLAttributes<HTMLDivElement> {
    /** Fondo de dentro: la tarjeta (surface), elevado (raised) o el de la página (bg) */
    surface?: 'surface' | 'raised' | 'bg';
    /** Radio de tarjeta (24) o de tile (16) */
    radius?: 'card' | 'tile';
    innerClassName?: string;
}

const SURFACE = { surface: 'bg-surface', raised: 'bg-raised', bg: 'bg-bg' } as const;

// Borde degradado para lo destacado: un píxel del degradado de la marca alrededor de la tarjeta.
export const GradientCard: React.FC<GradientCardProps> = ({ surface = 'surface', radius = 'card', innerClassName = 'p-4', className = '', children, ...rest }) => (
    <div {...rest} className={`bg-[image:var(--pro-gradient)] p-px ${radius === 'card' ? 'rounded-[25px]' : 'rounded-[17px]'} ${className}`}>
        <div className={`h-full ${SURFACE[surface]} ${radius === 'card' ? 'rounded-card' : 'rounded-2xl'} ${innerClassName}`}>{children}</div>
    </div>
);
