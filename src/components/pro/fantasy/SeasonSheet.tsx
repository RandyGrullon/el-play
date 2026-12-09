import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { LeagueId } from '../../../types';
import { BottomSheet } from '../../ui/BottomSheet';
import { ErrorState, Skeleton } from '../../ui/States';
import { LineChart, ModuleHeader, ProNote, StatTile, type LineSeries } from '../kit';
import { seasonLabel } from '../../../lib/format';
import { useFanPro, useFantasySeasonPro } from '../../../lib/pro/liga';
import { alignSeries, topPercent } from '../../../lib/pro/fantasy';
import { fmtPts, ordinal } from './bits';
import { shortDayName } from './TablePro';

interface SeasonSheetProps {
    league: LeagueId;
    userId: string;
    today: string | null;
    /** Lo que se proyecta hoy si todavía no empezó (punteado al final de la línea) */
    projection: number | null;
    onClose: () => void;
}

// «Tu temporada»: tus puntos por día contra el promedio de la liga, tu mejor día, pronósticos acertados, cuántas
// veces tu capitán fue tu mejor pelotero y tu puesto.
export const SeasonSheet: React.FC<SeasonSheetProps> = ({ league, userId, today, projection, onClose }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const fan = useFanPro(userId, league);
    const season = useFantasySeasonPro(league);
    const profile = fan.data;
    const mine = season.data?.ranking.find((row) => row.userId === userId);
    const total = season.data?.total ?? 0;
    const seasonName = season.data ? seasonLabel(season.data.season, league) : '';
    const played = (profile?.days ?? []).filter((day) => day.final || day.live || day.total !== 0);
    const team = played.reduce((sum, day) => sum + day.team, 0);
    const picks = played.reduce((sum, day) => sum + day.picks, 0);

    const chart = useMemo(() => {
        const series = profile?.pro.series ?? [];
        const daily = (season.data?.daily ?? []).map((item) => ({ date: item.date, total: item.average }));
        const aligned = alignSeries({ me: series, league: daily }, 'daily');
        // Hoy (si todavía no cuenta) va al final como «por jugarse»
        const todayX = today && !aligned.dates.includes(today) && aligned.dates.length ? aligned.dates.length : null;
        const last = [...aligned.values.me].reverse().find((value) => value !== null);
        const lines: LineSeries[] = [];
        if (aligned.dates.length > 1) {
            lines.push({ id: 'league', name: t('pro.fantasy.season.leagueAvg'), color: 'rgb(var(--muted))', dashed: true, points: aligned.dates.map((_, i) => ({ x: i, y: aligned.values.league[i] })) });
        }
        lines.push({
            id: 'me',
            name: t('pro.fantasy.season.you'),
            color: 'rgb(var(--pro-fantasy))',
            width: 3,
            endDot: true,
            endLabel: last !== undefined && last !== null ? fmtPts(last) : undefined,
            points: aligned.dates.map((_, i) => ({ x: i, y: aligned.values.me[i] }))
        });
        const avg = daily.length ? daily.reduce((sum, item) => sum + item.total, 0) / daily.length : null;
        const step = aligned.dates.length > 8 ? Math.ceil(aligned.dates.length / 6) : 1;
        const ticks = [
            ...aligned.dates.map((date, i) => ({ value: i, label: String(Number(date.slice(8))) })).filter((_, i) => i % step === 0 || i === aligned.dates.length - 1),
            ...(todayX !== null ? [{ value: todayX, label: t('games.today').toLowerCase(), strong: true }] : [])
        ];
        return { lines, ticks, todayX, max: Math.max(1, todayX !== null ? todayX + 0.5 : aligned.dates.length - 1), avg, single: aligned.dates.length === 1 };
    }, [profile, season.data, today, t]);

    const pro = profile?.pro;
    const best = profile?.season.best;
    const bestDay = best ? played.find((day) => day.date === best.date) : undefined;
    const top = mine?.rank ? topPercent(mine.rank, total) : null;
    const summary = chart.lines
        .map((line) => `${line.name}: ${line.points.filter((point) => point.y !== null).map((point) => fmtPts(point.y)).join(', ')}`)
        .join('. ');

    return (
        <BottomSheet open onClose={onClose} title={t('pro.fantasy.season.title', { season: seasonName })} tall>
            <div className="flex flex-col gap-4 pb-6">
                {fan.isPending || season.isPending ? (
                    <div className="flex flex-col gap-3" aria-busy="true">
                        <Skeleton className="h-5 w-48 rounded-full" />
                        <Skeleton className="h-[200px] rounded-card" />
                        <Skeleton className="h-[180px] rounded-card" />
                    </div>
                ) : fan.isError && !profile ? (
                    <ErrorState error={fan.error} onRetry={() => fan.refetch()} />
                ) : !profile || !profile.season.days ? (
                    <ProNote tone="pending" title={t('pro.fantasy.season.emptyTitle')}>
                        {t('pro.fantasy.season.empty')}
                    </ProNote>
                ) : (
                    <>
                        <p className="-mt-1 text-[13px] text-muted">
                            {t('pro.fantasy.season.sub', { count: profile.season.days, pts: fmtPts(profile.season.points), team: fmtPts(team), picks: fmtPts(picks) })}
                        </p>
                        <section aria-labelledby="fantasy-pro-season-chart" className="flex flex-col gap-2 rounded-card bg-surface p-4 shadow-card">
                            <ModuleHeader id="fantasy-pro-season-chart" title={t('pro.fantasy.season.chartTitle')} aside={t('pro.fantasy.season.chartAside')} />
                            <LineChart
                                series={chart.lines}
                                label={t('pro.fantasy.season.chartLabel', { list: summary })}
                                height={170}
                                formatY={(value) => fmtPts(value)}
                                xTicks={chart.ticks}
                                xDomain={[0, chart.max]}
                                xBand={chart.todayX !== null ? { from: chart.todayX - 0.4, to: chart.todayX + 0.4 } : undefined}
                                reference={chart.single && chart.avg !== null ? { y: chart.avg, label: t('pro.fantasy.season.avgShort', { pts: fmtPts(chart.avg) }) } : undefined}
                            />
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-semibold text-muted">
                                <span className="flex items-center gap-1.5">
                                    <span className="h-[3px] w-4 rounded-full bg-[rgb(var(--pro-fantasy))]" aria-hidden="true" />
                                    {t('pro.fantasy.season.you')}
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <span className="w-4 border-t-2 border-dashed border-muted" aria-hidden="true" />
                                    {t('pro.fantasy.season.leagueAvg')}
                                    {chart.avg !== null && <b className="text-ink">{fmtPts(chart.avg)}</b>}
                                </span>
                            </div>
                            {projection !== null && <p className="m-0 text-[11px] text-muted">{t('pro.fantasy.season.todayProj', { pts: fmtPts(projection) })}</p>}
                        </section>
                        <div className="grid grid-cols-2 gap-2">
                            <StatTile
                                countTo={best?.points ?? 0}
                                format={(value) => fmtPts(value)}
                                unit={t('pro.fantasy.pts')}
                                label={t('pro.fantasy.season.bestDay')}
                                sub={best ? `${shortDayName(best.date, lang)}${bestDay ? ` · ${t('pro.fantasy.summary.split', { team: fmtPts(bestDay.team), picks: fmtPts(bestDay.picks) })}` : ''}` : undefined}
                            />
                            <StatTile
                                {...(pro?.picks.pct !== null && pro?.picks.pct !== undefined ? { countTo: pro.picks.pct, format: (value: number) => `${Math.round(value)}%` } : { value: '—' })}
                                label={t('pro.fantasy.season.picks')}
                                sub={pro?.picks.made ? t('pro.fantasy.season.picksSub', { won: pro.picks.won, count: pro.picks.made }) : t('pro.fantasy.season.picksNone')}
                            />
                            <StatTile
                                {...(pro?.captain.pct !== null && pro?.captain.pct !== undefined ? { countTo: pro.captain.pct, format: (value: number) => `${Math.round(value)}%` } : { value: '—' })}
                                tone={pro?.captain.pct !== null && pro?.captain.pct !== undefined && pro.captain.pct < 50 ? 'down' : 'default'}
                                label={t('pro.fantasy.season.captain')}
                                sub={pro?.captain.days ? t('pro.fantasy.season.captainSub', { best: pro.captain.best, count: pro.captain.days }) : t('pro.fantasy.season.captainNone')}
                            />
                            <StatTile
                                value={mine?.rank ? ordinal(mine.rank, lang) : '—'}
                                label={t('pro.fantasy.season.rank')}
                                sub={mine?.rank ? `${t('pro.fantasy.summary.ofFans', { count: total })}${top !== null ? ` · ${t('pro.fantasy.summary.top', { pct: top })}` : ''}` : t('pro.fantasy.summary.noRank')}
                            />
                        </div>
                        {pro?.average !== null && pro?.average !== undefined && profile.season.days > 1 && (
                            <p className="text-xs text-muted">{t('pro.fantasy.season.average', { pts: fmtPts(pro.average) })}</p>
                        )}
                    </>
                )}
            </div>
        </BottomSheet>
    );
};
