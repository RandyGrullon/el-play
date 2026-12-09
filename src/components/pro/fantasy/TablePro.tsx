import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import type { LeagueId } from '../../../types';
import { ErrorState, OfflineState, Skeleton, waitingForNetwork } from '../../ui/States';
import { ChipButton, ChipRow, CountUp, ModuleHeader, ProNote, StatTile, useChartBox, useFlip, useMotion, motionStyle, MOTION_MS } from '../kit';
import { useFantasySeasonPro, useFantasyStats } from '../../../lib/pro/liga';
import { binIndex, dayRanking, histogram, isGap, movementOf, tableWindow, topPercent, useDayRivals, type LeagueInfo } from '../../../lib/pro/fantasy';
import { localeFor } from '../../../lib/format';
import type { FantasyDay } from '../../../lib/fantasy';
import type { SeasonRankingProRow } from '../../../types/pro-liga';
import { FanAvatar, fanLabel } from '../../fantasy/FanProfile';
import type { OpenFan } from '../../fantasy/FanSearch';
import { HelpButton } from '../../fantasy/fantasyUi';
import { MoveMark, Num, fmtPts, ordinal } from './bits';

/** «vie 16» / «Fri 16» (los días vienen sin hora) */
export const shortDayName = (date: string, lang: string) => {
    const noon = new Date(`${date}T12:00:00Z`);
    const weekday = noon.toLocaleDateString(localeFor(lang), { weekday: 'short', timeZone: 'UTC' }).replace(/\.$/, '');
    return `${weekday} ${noon.getUTCDate()}`;
};

// ---------------------------------------------------------------- filas de la tabla de la temporada

interface SeasonRowsProps {
    rows: (SeasonRankingProRow & { rank: number })[];
    me: string | undefined;
    /** leader: distancia al líder; above: lo que falta para alcanzar al de arriba */
    metric: 'leader' | 'above';
    firstDay: boolean;
    onOpen: OpenFan;
    label: string;
    avatars?: boolean;
}

/** Tabla de la temporada con flechas de movimiento: los 3 primeros y los de alrededor tuyo (FLIP al reordenarse) */
export const SeasonRows: React.FC<SeasonRowsProps> = ({ rows, me, metric, firstDay, onOpen, label, avatars = false }) => {
    const { t } = useTranslation();
    const mine = rows.findIndex((row) => row.userId === me);
    const shown = tableWindow(rows, mine);
    const flip = useFlip<HTMLTableRowElement>(shown.map((row) => (isGap(row) ? `gap${row.gap}` : row.userId)).join());
    const leader = rows[0]?.points ?? 0;
    return (
        <table className="w-full table-fixed border-collapse text-left">
            <caption className="sr-only">{label}</caption>
            <colgroup>
                <col className="w-9" />
                <col className="w-10" />
                <col />
                <col className="w-[64px]" />
                <col className="w-[64px]" />
            </colgroup>
            <thead>
                <tr className="h-[30px] text-[10px] font-extrabold uppercase tracking-[0.8px] text-muted">
                    <th scope="col" className="pl-2 font-extrabold">
                        #
                    </th>
                    <th scope="col" className="font-extrabold">
                        <abbr title={t('pro.fantasy.table.moveLong')} className="no-underline">
                            {t('pro.fantasy.table.move')}
                        </abbr>
                    </th>
                    <th scope="col" className="font-extrabold">
                        {t('pro.fantasy.table.fan')}
                    </th>
                    <th scope="col" className="pr-1.5 text-right font-extrabold">
                        {t('pro.fantasy.table.pts')}
                    </th>
                    <th scope="col" className="pr-2 text-right font-extrabold">
                        {metric === 'leader' ? t('pro.fantasy.table.toLeader') : t('pro.fantasy.table.diff')}
                    </th>
                </tr>
            </thead>
            <tbody>
                {shown.map((row, index) => {
                    if (isGap(row)) {
                        return (
                            <tr key={`gap-${index}`} ref={flip(`gap${row.gap}`)}>
                                <td colSpan={5} className="py-1.5 text-center text-[11px] font-semibold text-muted">
                                    <span aria-hidden="true">··· </span>
                                    {t('pro.fantasy.table.more', { count: row.gap })}
                                </td>
                            </tr>
                        );
                    }
                    const own = row.userId === me;
                    const position = rows.indexOf(row);
                    const above = position > 0 ? rows[position - 1] : null;
                    const gapText =
                        metric === 'leader'
                            ? row.points >= leader
                                ? '–'
                                : `${fmtPts(row.points - leader)}`
                            : !above
                              ? t('pro.fantasy.table.leader')
                              : above.points === row.points
                                ? t('pro.fantasy.table.tied')
                                : t('pro.fantasy.table.toAbove', { pts: fmtPts(above.points - row.points) });
                    const name = fanLabel(t, row.name, own);
                    return (
                        <tr key={row.userId} ref={flip(row.userId)} className={`h-11 ${own ? 'bg-accent/[0.12] shadow-[inset_3px_0_0_rgb(var(--pro-grad-2))]' : row.rank === 1 ? 'bg-[rgb(var(--pro-fantasy)/0.10)]' : ''}`}>
                            <td className="pl-2 font-condensed text-base font-extrabold tabular-nums">{row.rank}</td>
                            <td>
                                <MoveMark move={movementOf(row.rank, row.prevRank)} firstDay={firstDay} />
                            </td>
                            <td className="min-w-0">
                                <button type="button" onClick={() => onOpen(row.userId, row.name)} className="flex h-11 w-full min-w-0 items-center gap-2 text-left" aria-label={own ? t('fantasy.fans.viewOwnProfile') : t('fantasy.fans.viewProfile', { name })}>
                                    {avatars &&
                                        (own ? (
                                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-[9px] font-extrabold text-white" aria-hidden="true">
                                                {t('fantasy.you')}
                                            </span>
                                        ) : (
                                            <FanAvatar name={row.name} size={24} />
                                        ))}
                                    <span className={`truncate text-[13px] ${own ? 'font-extrabold' : 'font-semibold'}`}>{name}</span>
                                </button>
                            </td>
                            <td className="pr-1.5 text-right">
                                <Num className="text-lg">{fmtPts(row.points)}</Num>
                            </td>
                            <td className="pr-2 text-right text-[11px] font-bold tabular-nums text-muted">{gapText}</td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
};

// ---------------------------------------------------------------- histograma del día

const Histogram: React.FC<{ scores: number[]; mine: number | null; dayName: string; youLabel: string }> = ({ scores, mine, dayName, youLabel }) => {
    const { t } = useTranslation();
    const motion = useMotion();
    const [ref, { width, seen }] = useChartBox<HTMLDivElement>();
    const bins = histogram(scores, 20);
    if (!bins.length) return null;
    const index = mine === null ? -1 : binIndex(bins, mine);
    const H = 70;
    const max = Math.max(...bins.map((bin) => bin.count), 1);
    const gap = 6;
    const barWidth = Math.max(8, (width - gap * (bins.length - 1)) / bins.length);
    const label = t('pro.fantasy.table.histLabel', { count: scores.length, day: dayName, bins: bins.map((bin) => `${bin.from}–${bin.to}: ${bin.count}`).join(', ') });
    return (
        <div className="flex flex-col gap-1.5">
            <div ref={ref} className="relative w-full pt-5">
                <svg width={width} height={H + 16} viewBox={`0 0 ${width} ${H + 16}`} role="img" aria-label={label} className="block overflow-visible">
                    <defs>
                        <linearGradient id="fantasy-pro-hist-mine" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="rgb(var(--pro-grad-1))" />
                            <stop offset="100%" stopColor="rgb(var(--pro-grad-2))" />
                        </linearGradient>
                    </defs>
                    {bins.map((bin, i) => {
                        const h = Math.max(3, (bin.count / max) * H);
                        const x = i * (barWidth + gap);
                        const own = i === index;
                        return (
                            <g key={bin.from}>
                                <rect
                                    x={x}
                                    y={H - h}
                                    width={barWidth}
                                    height={h}
                                    rx={6}
                                    fill={own ? 'url(#fantasy-pro-hist-mine)' : undefined}
                                    className={`${own ? '' : 'fill-line/[0.10] stroke-line/20'} ${motion.animate && seen ? 'pro-anim-grow-y' : ''}`}
                                    strokeDasharray={own ? undefined : '3 3'}
                                    style={{ ...motionStyle(motion, MOTION_MS.bar, i), opacity: motion.animate && !seen ? 0 : 1 }}
                                />
                                {own && (
                                    <text x={x + barWidth / 2} y={H - h - 6} textAnchor="middle" className="fill-ink text-[11px] font-extrabold">
                                        {youLabel}
                                    </text>
                                )}
                            </g>
                        );
                    })}
                    {bins.map((bin, i) =>
                        i % 2 === 0 ? (
                            <text key={`t${bin.from}`} x={i * (barWidth + gap)} y={H + 13} className="fill-muted text-[10px] font-semibold">
                                {bin.from}
                            </text>
                        ) : null
                    )}
                </svg>
            </div>
            <p className="text-[11px] leading-snug text-muted">
                {t('pro.fantasy.table.histText', { count: scores.length, day: dayName })}
                {index >= 0 ? ` ${t('pro.fantasy.table.histMine', { from: bins[index].from, to: bins[index].to })}` : ''}
            </p>
        </div>
    );
};

// ---------------------------------------------------------------- pestaña Tabla

interface TableProProps {
    league: LeagueId;
    day: FantasyDay;
    userId: string;
    leagues: LeagueInfo[];
    onOpen: OpenFan;
    onOpenLeagues: () => void;
}

// Tabla PRO: tu puesto y la distancia al líder, la distribución de los puntos del último día con tu barra, la tabla
// de la temporada con flechas desde ayer (general o de una liga privada) y la tabla del día.
export const TablePro: React.FC<TableProProps> = ({ league, day, userId, leagues, onOpen, onOpenLeagues }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const [scope, setScope] = useState<string>('all');
    const members = scope === 'all' ? undefined : leagues.find((item) => item.id === scope)?.members.map((member) => member.userId);
    const season = useFantasySeasonPro(league, members);
    const general = useFantasySeasonPro(league);
    const data = season.data;
    const rows = useMemo(() => {
        const list = [...(data?.ranking ?? [])].sort((a, b) => b.points - a.points);
        // En una liga privada los puestos se cuentan dentro de ella
        let rank = 0;
        return list.map((row, index) => {
            if (index === 0 || row.points !== list[index - 1].points) rank = index + 1;
            return { ...row, rank: members ? rank : row.rank ?? rank };
        });
    }, [data, members]);
    const mine = rows.find((row) => row.userId === userId);
    const total = members ? rows.length : data?.total ?? rows.length;
    const lastDate = general.data?.lastDate ?? null;
    const stats = useFantasyStats(league, lastDate ?? undefined, !!lastDate);
    const firstDay = (general.data?.daily.length ?? 0) <= 1;
    const leader = rows[0]?.points ?? 0;
    const dayName = lastDate ? shortDayName(lastDate, lang) : '';
    const move = mine ? movementOf(mine.rank, mine.prevRank) : null;

    // Tabla del día (todos los equipos, puntuados con lo que contaba al empezar cada juego)
    const live = day.games.some((game) => game.state === 'live');
    const rivals = useDayRivals(league, day.date, members, live);
    const dayRows = useMemo(() => (rivals.data ? dayRanking(day, rivals.data) : []), [day, rivals.data]);
    const dayMine = dayRows.findIndex((row) => row.userId === userId);
    const dayShown = tableWindow(dayRows, dayMine);
    const dayFlip = useFlip<HTMLLIElement>(dayShown.map((row) => (isGap(row) ? 'gap' : row.userId)).join());
    const dayStarted = day.games.some((game) => game.state !== 'preview');

    return (
        <div className="flex flex-col gap-4">
            <ChipRow label={t('pro.fantasy.table.scope')}>
                <ChipButton active={scope === 'all'} onClick={() => setScope('all')}>
                    {t('pro.fantasy.table.general')}
                </ChipButton>
                {leagues.map((item) => (
                    <ChipButton key={item.id} active={scope === item.id} onClick={() => setScope(item.id)}>
                        {item.name}
                    </ChipButton>
                ))}
                <button type="button" onClick={onOpenLeagues} aria-label={t('pro.fantasy.leagues.open')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-dashed border-line/30 text-muted hover:text-ink">
                    <Plus className="h-5 w-5" aria-hidden="true" />
                </button>
            </ChipRow>

            <section aria-labelledby="fantasy-pro-season-table" className="flex flex-col gap-3">
                <ModuleHeader
                    id="fantasy-pro-season-table"
                    title={
                        <span className="inline-flex items-center gap-1">
                            {t('pro.fantasy.table.title')}
                            <HelpButton topic="table" />
                        </span>
                    }
                    aside={lastDate ? t('pro.fantasy.table.dayN', { n: general.data?.daily.length ?? 0, day: dayName }) : undefined}
                />
                {waitingForNetwork(season) ? (
                    <OfflineState />
                ) : season.isPending ? (
                    <Skeleton className="h-[300px] rounded-card" />
                ) : season.isError && !data ? (
                    <ErrorState error={season.error} onRetry={() => season.refetch()} compact />
                ) : !rows.length ? (
                    <ProNote tone="neutral">{members ? t('fantasy.fans.emptyLeague') : t('fantasy.fans.emptySeason')}</ProNote>
                ) : (
                    <div className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card">
                        <div className="grid grid-cols-2 gap-2">
                            <StatTile
                                size="lg"
                                value={mine ? <Num>{ordinal(mine.rank, lang)}</Num> : '—'}
                                unit={mine ? t('pro.fantasy.summary.ofFans', { count: total }) : undefined}
                                label={t('pro.fantasy.table.yourRank')}
                                sub={
                                    mine ? (
                                        <span className="inline-flex items-center gap-1">
                                            <MoveMark move={move} firstDay={firstDay} />
                                            {move === null || move === 0 ? (firstDay ? t('pro.fantasy.table.firstDay') : t('pro.fantasy.move.same')) : t(move > 0 ? 'pro.fantasy.move.up' : 'pro.fantasy.move.down', { count: Math.abs(move) })}
                                            {topPercent(mine.rank, total) !== null ? ` · ${t('pro.fantasy.summary.top', { pct: topPercent(mine.rank, total) })}` : ''}
                                        </span>
                                    ) : (
                                        t('pro.fantasy.summary.noRank')
                                    )
                                }
                            />
                            <StatTile
                                size="lg"
                                value={mine ? mine.points >= leader ? t('pro.fantasy.table.leaderShort') : <CountUp value={leader - mine.points} format={(value) => fmtPts(value)} /> : '—'}
                                unit={mine && mine.points < leader ? t('pro.fantasy.pts') : undefined}
                                label={t('pro.fantasy.table.toLeaderLong')}
                                sub={rows[0] ? t('pro.fantasy.table.leaderIs', { name: fanLabel(t, rows[0].name, rows[0].userId === userId), pts: fmtPts(leader) }) : undefined}
                            />
                        </div>
                        {!members && stats.data && stats.data.scores.length > 1 && (
                            <Histogram scores={stats.data.scores} mine={mine?.lastDay ?? null} dayName={dayName} youLabel={mine?.lastDay !== null && mine?.lastDay !== undefined ? t('pro.fantasy.table.you', { pts: fmtPts(mine.lastDay) }) : ''} />
                        )}
                        <SeasonRows rows={rows} me={userId} metric="leader" firstDay={firstDay} onOpen={onOpen} label={t('pro.fantasy.table.title')} />
                        <p className="text-[11px] leading-snug text-muted">
                            <b className="text-ink">{t('pro.fantasy.table.moveLong')}:</b> {firstDay ? t('pro.fantasy.table.moveFirst') : t('pro.fantasy.table.moveHint')}
                        </p>
                    </div>
                )}
            </section>

            <section aria-labelledby="fantasy-pro-day-table" className="flex flex-col gap-3">
                <ModuleHeader id="fantasy-pro-day-table" title={t('pro.fantasy.table.dayTitle', { day: shortDayName(day.date, lang) })} aside={dayRows.length ? t('pro.fantasy.table.teams', { count: dayRows.length }) : undefined} />
                {rivals.isPending ? (
                    <Skeleton className="h-[160px] rounded-card" />
                ) : rivals.isError ? (
                    <ErrorState error={rivals.error} onRetry={() => rivals.refetch()} compact />
                ) : !dayRows.length ? (
                    <ProNote tone="neutral">{t('fantasy.emptyTable')}</ProNote>
                ) : (
                    <ol className="flex flex-col rounded-card bg-surface px-1 py-1 shadow-card" aria-label={t('pro.fantasy.table.dayTitle', { day: shortDayName(day.date, lang) })}>
                        {dayShown.map((row, index) =>
                            isGap(row) ? (
                                <li key={`gap-${index}`} ref={dayFlip('gap')} className="py-1 text-center text-[11px] font-semibold text-muted">
                                    ··· {t('pro.fantasy.table.more', { count: row.gap })}
                                </li>
                            ) : (
                                <li key={row.userId} ref={dayFlip(row.userId)}>
                                    <button
                                        type="button"
                                        onClick={() => onOpen(row.userId, row.name)}
                                        className={`grid h-11 w-full grid-cols-[36px_minmax(0,1fr)_auto_64px] items-center gap-2 rounded-2xl px-2 text-left ${row.userId === userId ? 'bg-accent/[0.12] shadow-[inset_3px_0_0_rgb(var(--pro-grad-2))]' : ''}`}
                                        aria-label={`${row.userId === userId ? t('fantasy.fans.viewOwnProfile') : t('fantasy.fans.viewProfile', { name: fanLabel(t, row.name, false) })}, #${row.rank}, ${fmtPts(row.points)} ${t('pro.fantasy.pts')}`}
                                    >
                                        <span className="font-condensed text-base font-extrabold tabular-nums">{row.rank}</span>
                                        <span className={`truncate text-[13px] ${row.userId === userId ? 'font-extrabold' : 'font-semibold'}`}>{fanLabel(t, row.name, row.userId === userId)}</span>
                                        <Num className="text-lg">{fmtPts(row.points)}</Num>
                                        <span className="text-right text-[11px] font-bold tabular-nums text-muted">{dayRows[0] && row.points < dayRows[0].points ? fmtPts(row.points - dayRows[0].points) : '–'}</span>
                                    </button>
                                </li>
                            )
                        )}
                    </ol>
                )}
                {!dayStarted && dayRows.length > 0 && <p className="text-[11px] text-muted">{t('pro.fantasy.table.dayNotStarted')}</p>}
            </section>
        </div>
    );
};
