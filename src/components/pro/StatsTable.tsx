import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { StatContext, StatsTeam } from '../../lib/stats';
import { columnOf, percentileTint, type Role, type Standing, type StatsView } from '../../lib/pro/estadisticas';
import type { ProPlayerRow } from '../../types/pro-liga';
import { HEAT_SCALES, hexToRgb, useFlip, useMotion, MOTION_EASE, MOTION_MS, MOTION_STAGGER, motionStyle } from './kit';
import { TeamLogo } from '../ui/TeamLogo';

// Tabla de Estadísticas del modo PRO: una vista de columnas (Clásico, Poder…), celdas pintadas por percentil contra
// los calificados (azul mejor, rojo peor, gris en el medio), cabecera que ordena y el pelotero buscado fijado arriba.
// Las columnas salen del catálogo común (lib/stats.ts) que también usa el Lite para sus píldoras de orden.

export interface StatsTableSort {
    key: string;
    asc: boolean;
}

interface StatsTableProps {
    role: Role;
    view: StatsView;
    /** Ya ordenados; la tabla muestra los primeros `limit` (todos con null) */
    rows: ProPlayerRow[];
    /** Percentil de cada pelotero por columna (contra todo el grupo de la liga) */
    standings: Record<string, Map<number, Standing>>;
    ctx: StatContext | null;
    teams: Record<string, StatsTeam>;
    names: Map<number, string>;
    sort: StatsTableSort;
    onSort: (key: string) => void;
    /** El pelotero de la búsqueda (si está en el grupo) */
    match: ProPlayerRow | null;
    limit: number | null;
    onOpen: (row: ProPlayerRow) => void;
    label: string;
}

const rgb = (hex: string) => (hexToRgb(hex) ?? [100, 116, 139]).join(' ');
const GOOD = rgb(HEAT_SCALES.percentile[2]);
const BAD = rgb(HEAT_SCALES.percentile[0]);

/** Fondo de una celda por percentil: transparente cerca del 50; azul o rojo con más fuerza hacia los extremos */
export const tintOf = (pct: number | undefined) => {
    if (pct === undefined) return 'transparent';
    const { side, alpha } = percentileTint(pct);
    if (side === 'mid') return 'rgb(var(--line) / 0.07)';
    // Tope de 0.5: con la tinta del tema encima el contraste pasa 4.5:1 en claro y en oscuro
    return `rgb(${side === 'good' ? GOOD : BAD} / ${Math.min(0.5, 0.12 + alpha * 0.5).toFixed(2)})`;
};

export const StatsTable: React.FC<StatsTableProps> = ({ role, view, rows, standings, ctx, teams, names, sort, onSort, match, limit, onOpen, label }) => {
    const { t } = useTranslation();
    const motion = useMotion();
    const shown = limit === null ? rows : rows.slice(0, limit);
    const matchIndex = match ? rows.findIndex((row) => row.id === match.id) : -1;
    const pinned = match && matchIndex >= shown.length ? match : null;
    const flip = useFlip<HTMLTableRowElement>(`${view.key}|${sort.key}|${sort.asc}|${shown.map((row) => row.id).join(',')}`);
    const sortLabel = t(`pro.estadisticas.cols.${sort.key}.short`);
    const cols = view.cols.map((key) => ({ key, column: columnOf(role, key) }));
    // Nombre + 4 a 7 columnas en Barlow Condensed: la letra baja con más columnas para que la vista quepa en 390 px
    const cellText = cols.length >= 7 ? 'text-[14px]' : cols.length === 6 ? 'text-[15px]' : 'text-[16px]';

    const row = (item: ProPlayerRow, index: number, isPinned: boolean) => {
        const team = item.teamId ? teams[item.teamId] : undefined;
        const hit = match?.id === item.id;
        const rank = isPinned ? `#${index + 1}` : String(index + 1);
        const sub = [rank, team?.abbrev, item.pos].filter(Boolean).join(' · ');
        return (
            <tr
                key={`${isPinned ? 'pin-' : ''}${item.id}`}
                ref={isPinned ? undefined : flip(item.id)}
                onClick={() => onOpen(item)}
                className={`cursor-pointer ${isPinned ? 'h-12' : 'h-10'} ${!isPinned && motion.animate ? 'pro-anim-enter' : ''}`}
                style={isPinned ? undefined : motionStyle(motion, MOTION_MS.flip, index, MOTION_STAGGER.row)}
            >
                <th
                    scope="row"
                    className="sticky left-0 z-[1] border-t border-line/[0.08] pl-2.5 pr-1 text-left font-normal"
                    style={{
                        background: hit ? 'linear-gradient(90deg, rgb(var(--pro-grad-2) / 0.22), rgb(var(--pro-grad-1) / 0.08)), rgb(var(--surface))' : 'rgb(var(--surface))',
                        boxShadow: hit ? 'inset 3px 0 0 rgb(var(--pro-fantasy))' : undefined
                    }}
                >
                    <button
                        type="button"
                        onClick={(event) => {
                            event.stopPropagation();
                            onOpen(item);
                        }}
                        aria-label={t('pro.estadisticas.table.rowAria', { name: item.name, sub })}
                        className="flex min-h-10 w-[92px] items-center gap-1.5 text-left min-[380px]:w-[100px]"
                    >
                        <span className="min-w-0">
                            <span className={`block truncate text-[13px] leading-4 ${hit ? 'font-extrabold' : 'font-bold'}`}>{names.get(item.id) ?? item.name}</span>
                            <span className={`flex items-center gap-1 truncate text-[11px] leading-4 ${hit ? 'text-[rgb(var(--pro-fantasy))]' : 'text-muted'}`}>
                                {team && <TeamLogo team={{ ...team, name: team.abbrev }} size={12} />}
                                {sub}
                            </span>
                        </span>
                    </button>
                </th>
                {cols.map(({ key, column }) => {
                    const pct = column.neutral ? undefined : standings[key]?.get(item.id)?.pct;
                    const active = key === sort.key;
                    return (
                        <td key={key} className={`border-t border-line/[0.08] px-[2px] text-right tabular-nums ${active ? 'bg-accent/10' : ''}`}>
                            <span
                                className={`inline-flex min-w-[1.75rem] justify-end rounded-md px-[3px] py-0.5 font-condensed leading-5 ${cellText} ${active ? 'font-extrabold' : 'font-bold'}`}
                                style={{ background: tintOf(pct), transition: motion.animate ? `background-color ${MOTION_MS.flip}ms ${MOTION_EASE}` : undefined }}
                            >
                                {column.show(item, ctx)}
                            </span>
                        </td>
                    );
                })}
            </tr>
        );
    };

    return (
        <div className="min-w-0 overflow-x-auto scrollbar-none">
            <table className="w-full border-separate border-spacing-0">
                <caption className="sr-only">{label}</caption>
                <thead>
                    <tr>
                        <th scope="col" className="sticky left-0 z-[2] bg-surface pl-2.5 pr-1 text-left text-[10px] font-extrabold uppercase tracking-[0.4px] text-muted">
                            {t('pro.estadisticas.table.player')}
                        </th>
                        {cols.map(({ key, column }) => {
                            const active = key === sort.key;
                            const sortable = !!column;
                            const Icon = sort.asc ? ArrowUp : ArrowDown;
                            return (
                                <th
                                    key={key}
                                    scope="col"
                                    aria-sort={active ? (sort.asc ? 'ascending' : 'descending') : undefined}
                                    className={`whitespace-nowrap px-[2px] text-right text-[10px] font-extrabold uppercase tracking-[0.2px] ${active ? 'rounded-t-lg bg-accent/10 text-accent-ink' : 'text-muted'}`}
                                >
                                    {sortable ? (
                                        <button
                                            type="button"
                                            onClick={() => onSort(key)}
                                            aria-label={t('pro.estadisticas.table.sortAria', {
                                                column: t(`pro.estadisticas.cols.${key}.long`),
                                                extra: column.asc ? t('pro.estadisticas.table.lowerBetter') : ''
                                            })}
                                            className="inline-flex h-11 w-full min-w-[1.75rem] items-center justify-end gap-0.5 pr-[3px] uppercase"
                                        >
                                            {t(`pro.estadisticas.cols.${key}.short`)}
                                            {active && <Icon className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />}
                                        </button>
                                    ) : (
                                        t(`pro.estadisticas.cols.${key}.short`)
                                    )}
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody>
                    {pinned && (
                        <>
                            <tr>
                                <td colSpan={cols.length + 1} className="px-2 pb-1 pt-1.5 text-[10px] font-extrabold uppercase tracking-[1px] text-[rgb(var(--pro-fantasy))]">
                                    {t('pro.estadisticas.table.pinned', { rank: matchIndex + 1, column: sortLabel })}
                                </td>
                            </tr>
                            {row(pinned, matchIndex, true)}
                        </>
                    )}
                    {shown.map((item, index) => row(item, index, false))}
                </tbody>
            </table>
        </div>
    );
};
