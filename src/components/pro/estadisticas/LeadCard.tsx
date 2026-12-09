import React from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import type { StatContext, StatsTeam } from '../../../lib/stats';
import { columnOf, type Role, type Standing, type StatsView } from '../../../lib/pro/estadisticas';
import type { ProPlayerRow } from '../../../types/pro-liga';
import { CountUp, MOTION_MS, motionStyle, teamInk, useInView, useMotion } from '../kit';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { barTone } from './PercentileLegend';

interface LeadCardProps {
    role: Role;
    view: StatsView;
    row: ProPlayerRow;
    /** Puesto en el orden de la tabla */
    rank: number;
    /** Lo encontró el buscador (si no, es el primero de la vista) */
    isSearch: boolean;
    /** Sigla del equipo filtrado («Líder de TOR») */
    teamAbbrev: string | null;
    team?: StatsTeam;
    sortKey: string;
    sortStanding?: Standing;
    standings: Record<string, Map<number, Standing>>;
    ctx: StatContext | null;
    onOpen: (row: ProPlayerRow) => void;
}

// Protagonista de la tabla: el pelotero buscado (o el primero de la vista) en el color de su equipo, su cifra del
// orden elegido con puesto y percentil, y una fila de barras con su percentil en cada columna de la vista.
export const LeadCard: React.FC<LeadCardProps> = ({ role, view, row, rank, isSearch, teamAbbrev, team, sortKey, sortStanding, standings, ctx, onOpen }) => {
    const { t } = useTranslation();
    const [ref, seen] = useInView<HTMLDivElement>();
    const motion = useMotion();
    const color = team?.color || '#2563eb';
    const ink = teamInk(color);
    const sortColumn = columnOf(role, sortKey);
    const value = sortColumn.show(row, ctx);
    const numeric = parseFloat(value.replace('%', ''));
    const decimals = (value.replace('%', '').split('.')[1] ?? '').length;
    const line = role === 'P' ? row.pitching : row.hitting;
    const bars = view.cols
        .map((key) => ({ key, column: columnOf(role, key) }))
        .filter(({ column }) => !column.neutral)
        .map(({ key }) => ({ key, pct: standings[key]?.get(row.id)?.pct ?? null }));
    const eyebrow = isSearch ? t('pro.estadisticas.lead.search') : teamAbbrev ? t('pro.estadisticas.lead.teamLeader', { team: teamAbbrev }) : t('pro.estadisticas.lead.leader', { view: t(`pro.estadisticas.views.${view.key}`) });
    const sortShort = t(`pro.estadisticas.cols.${sortKey}.short`);

    return (
        <section aria-label={t('pro.estadisticas.lead.aria', { name: row.name })} className="px-4">
            <div className="overflow-hidden rounded-card bg-surface shadow-card ring-1 ring-inset ring-line/[0.06]">
                <div className="flex">
                    <div className="relative flex w-[92px] shrink-0 items-center justify-center py-4 min-[360px]:w-[108px] min-[380px]:w-[120px]" style={{ background: `linear-gradient(180deg, rgba(0,0,0,0) 30%, rgba(0,0,0,${ink === '#ffffff' ? 0.3 : 0}) 100%), ${color}` }}>
                        <PlayerPhoto personId={row.id} name={row.name} size={76} background="rgba(255,255,255,0.22)" team={team ? { id: team.id, logo: team.logo, color: team.color } : null} />
                    </div>
                    <div className="min-w-0 flex-1 px-3.5 py-3">
                        <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-[11px] font-extrabold uppercase tracking-[1.2px] text-accent-ink">{eyebrow}</p>
                            <button type="button" onClick={() => onOpen(row)} className="-my-2 -mr-2 inline-flex h-11 shrink-0 items-center gap-0.5 rounded-full px-2 text-[13px] font-bold text-accent-ink" aria-label={t('statsPage.viewPlayer', { name: row.name })}>
                                {t('pro.estadisticas.lead.sheet')}
                                <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            </button>
                        </div>
                        <h2 className="mt-1 text-[20px] font-black leading-[1.1] tracking-[-0.3px] [text-wrap:balance]">{row.name}</h2>
                        <div className="mt-1 flex items-end justify-between gap-2">
                            <p className="min-w-0 truncate text-[12px] font-semibold text-muted">{[team?.abbrev, row.pos, line?.g ? t('pro.estadisticas.lead.games', { count: line.g }) : null].filter(Boolean).join(' · ')}</p>
                            <span className="font-condensed text-[34px] font-extrabold leading-none tabular-nums">
                                {Number.isFinite(numeric) ? (
                                    <CountUp
                                        value={numeric}
                                        format={(n) => {
                                            const text = n.toFixed(decimals);
                                            return `${value.startsWith('.') ? text.replace(/^0/, '') : text}${value.endsWith('%') ? '%' : ''}`;
                                        }}
                                    />
                                ) : (
                                    value
                                )}
                            </span>
                        </div>
                        <p className="mt-0.5 text-right text-[11px] font-semibold text-muted">
                            {t('pro.estadisticas.lead.rank', { rank, column: sortShort })}
                            {sortStanding ? ` · P${sortStanding.pct}` : ''}
                        </p>
                    </div>
                </div>
                {bars.length > 0 && (
                    <div ref={ref} className="grid gap-1.5 border-t border-line/[0.08] px-3 pb-3 pt-2.5" style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }} role="img" aria-label={t('pro.estadisticas.lead.barsAria', { name: row.name, view: t(`pro.estadisticas.views.${view.key}`), list: bars.map((bar) => `${t(`pro.estadisticas.cols.${bar.key}.short`)} ${bar.pct ?? '—'}`).join(', ') })}>
                        {bars.map((bar, index) => (
                            <div key={bar.key} className="flex min-w-0 flex-col items-center gap-1" aria-hidden="true">
                                <span className="text-[13px] font-extrabold tabular-nums">{bar.pct ?? '—'}</span>
                                <span className="relative flex h-9 w-full items-end overflow-hidden rounded-md bg-line/[0.08]">
                                    <span
                                        className={`block w-full rounded-md ${motion.animate && seen ? 'pro-anim-grow-y' : ''}`}
                                        style={{ height: `${Math.max(6, bar.pct ?? 0)}%`, background: barTone(bar.pct), transform: motion.animate && !seen ? 'scaleY(0)' : undefined, transformOrigin: 'center bottom', ...motionStyle(motion, MOTION_MS.bar, index) }}
                                    />
                                </span>
                                <span className={`max-w-full truncate text-[10px] uppercase ${bar.key === sortKey ? 'font-extrabold text-ink' : 'font-semibold text-muted'}`}>{t(`pro.estadisticas.cols.${bar.key}.short`)}</span>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
};
