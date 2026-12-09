import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, RotateCw, Share2 } from 'lucide-react';
import type { GameDetail } from '../../../../types';
import type { ProStandingRow, ProStandings } from '../../../../types/pro-liga';
import { Skeleton } from '../../../ui/States';
import { ProBadge } from '../../ProBadge';
import { ProButton, ProNote, ProSection, readableInk, teamInk } from '../../kit';
import type { Better } from '../../../../lib/pro/previa-final';

// Piezas comunes de la previa y el final PRO: estado de cada bloque (cargando / error), la fila en espejo del cara a
// cara, la barra de arriba de la cabecera PRO y los tonos de texto que pasan 4.5:1 en claro y en oscuro.

/**
 * Texto apagado más legible: en claro el «muted» de la app sobre el fondo elevado da 4.32:1; mezclado con la tinta
 * pasa de 5:1 (y en oscuro aclara). Se aplica a todo lo de esta parte con un selector de descendiente.
 */
export const MUTED_READABLE = '[&_.text-muted]:text-[color:color-mix(in_srgb,rgb(var(--muted))_85%,rgb(var(--ink)))]';

/** Verde o rojo de texto chico sobre su propio tinte: mezclado con la tinta para pasar 4.5:1 en los dos temas */
export const deepTone = (token: 'pro-up' | 'pro-down') => `color-mix(in srgb, rgb(var(--${token})) 72%, rgb(var(--ink)))`;

/** Chip verde o rojo (racha «G1», «P2»): el del kit con el texto en el tono profundo */
export const ToneChip: React.FC<{ tone: 'up' | 'down'; children: React.ReactNode; className?: string }> = ({ tone, children, className = '' }) => (
    <span
        className={`inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-bold ${tone === 'up' ? 'bg-[rgb(var(--pro-up)/0.15)]' : 'bg-[rgb(var(--pro-down)/0.15)]'} ${className}`}
        style={{ color: deepTone(tone === 'up' ? 'pro-up' : 'pro-down') }}
    >
        {children}
    </span>
);

/** Fase de LIDOM del juego (gameType de MLB) */
export const phaseOf = (game: Pick<GameDetail, 'league' | 'gameType'>) => {
    if (game.league !== 'lidom') return undefined;
    return game.gameType === 'L' ? ('roundRobin' as const) : game.gameType === 'W' ? ('final' as const) : ('regular' as const);
};

/** Filas de las posiciones donde están los dos equipos (la fase del juego en LIDOM, el grupo en el Clásico) */
export const rowsFor = (standings: ProStandings, game: GameDetail): ProStandingRow[] => {
    if (standings.type === 'lidom') {
        const phase = phaseOf(game) ?? 'regular';
        const rows = standings[phase];
        return rows?.length ? rows : standings[standings.activePhase];
    }
    if (standings.type === 'wbc') return Object.values(standings.pools).find((rows) => rows.some((row) => row.team.id === game.away.id)) ?? [];
    return standings.teams;
};

/** Botón de la cabecera (volver, compartir): 44 px con el tono que se lee sobre el color del equipo */
const heroButton = (color: string) => `flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${teamInk(color) === '#ffffff' ? 'bg-white/20' : 'bg-black/10'}`;

interface HeroBarProps {
    away: string;
    home: string;
    /** «Previa», «Final», «Pospuesto» */
    status: string;
    /** Debajo de la píldora: «Vie 16 oct · 9 entradas» */
    sub?: string | null;
    onShare?: () => void;
}

// Barra de arriba de la cabecera PRO: volver, píldora «Previa PRO» / «Final PRO» y compartir (sobre los dos colores)
export const HeroBar: React.FC<HeroBarProps> = ({ away, home, status, sub, onShare }) => {
    const { t } = useTranslation();
    return (
        <div className="absolute inset-x-4 top-4 z-10 flex items-start justify-between gap-2">
            <Link to="/" aria-label={t('game.back')} className={heroButton(away)} style={{ color: teamInk(away) }}>
                <ArrowLeft className="h-[22px] w-[22px]" aria-hidden="true" />
            </Link>
            <div className="flex min-w-0 flex-col items-center gap-1">
                <span className="flex h-9 items-center gap-2 whitespace-nowrap rounded-full bg-[rgba(11,12,16,0.6)] pl-3.5 pr-2 text-sm font-extrabold text-white">
                    {status}
                    <ProBadge className="!py-0 leading-5 tracking-[1px]" />
                </span>
                {sub && <span className="whitespace-nowrap rounded-full bg-[rgba(11,12,16,0.45)] px-2 text-[11px] font-bold leading-[18px] text-white first-letter:uppercase">{sub}</span>}
            </div>
            {onShare ? (
                <button type="button" onClick={onShare} aria-label={t('share.title')} className={heroButton(home)} style={{ color: teamInk(home) }}>
                    <Share2 className="h-5 w-5" aria-hidden="true" />
                </button>
            ) : (
                <span aria-hidden="true" className="h-11 w-11 shrink-0" />
            )}
        </div>
    );
};

/** Bloque que todavía carga o que falló: esqueleto del alto del bloque o nota con «Reintentar» */
export const BlockState: React.FC<{ title: string; loading: boolean; height?: string; onRetry?: () => void }> = ({ title, loading, height = 'h-40', onRetry }) => {
    const { t } = useTranslation();
    return (
        <ProSection title={title} headerOutside>
            {loading ? (
                <div aria-busy="true">
                    <Skeleton className={`${height} rounded-2xl`} />
                </div>
            ) : (
                <div className="space-y-2">
                    <ProNote tone="warn" title={t('pro.previa.error.title')}>
                        {t('pro.previa.error.body')}
                    </ProNote>
                    {onRetry && (
                        <ProButton variant="ghost" icon={<RotateCw className="h-4 w-4" aria-hidden="true" />} onClick={onRetry}>
                            {t('common.retry')}
                        </ProButton>
                    )}
                </div>
            )}
        </ProSection>
    );
};

interface MirrorLineProps {
    label: React.ReactNode;
    /** Lo que oye el lector después de la etiqueta: «ventaja GIG», «parejos» */
    verdict?: string;
    left: React.ReactNode;
    right: React.ReactNode;
    className?: string;
}

// Fila del cara a cara: valor del visitante · qué se mide · valor del local (en espejo)
export const MirrorLine: React.FC<MirrorLineProps> = ({ label, verdict, left, right, className = '' }) => (
    <div className={`grid min-h-11 grid-cols-[minmax(0,1fr)_minmax(84px,112px)_minmax(0,1fr)] items-center gap-1 border-t border-line/10 py-1.5 ${className}`}>
        <div className="flex min-w-0 items-center justify-start gap-1.5">{left}</div>
        <div className="text-center text-[11px] font-bold uppercase leading-tight tracking-[0.6px] text-muted">
            {label}
            {verdict && <span className="sr-only"> · {verdict}</span>}
        </div>
        <div className="flex min-w-0 items-center justify-end gap-1.5">{right}</div>
    </div>
);

/** Cifra grande del cara a cara: en píldora con el color del equipo si es la mejor */
export const MirrorValue: React.FC<{ best: boolean; color: string; children: React.ReactNode; size?: 'md' | 'lg' }> = ({ best, color, children, size = 'lg' }) => (
    <span
        className={`inline-flex items-center whitespace-nowrap font-condensed font-extrabold leading-none tabular-nums ${size === 'lg' ? 'text-[22px]' : 'text-xl'} ${best ? 'h-7 rounded-full px-2.5' : 'text-muted'}`}
        style={best ? { backgroundColor: color, color: readableInk(color) } : undefined}
    >
        {children}
    </span>
);

/** Lado que gana la comparación, para el lector */
export const verdictOf = (better: Better, left: string, right: string, even: string, ahead: (team: string) => string) =>
    better === 'left' ? ahead(left) : better === 'right' ? ahead(right) : even;
