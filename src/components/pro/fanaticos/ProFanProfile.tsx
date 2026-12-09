import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Crown, EyeOff, GitCompare, Lock, Share2, Trophy, X } from 'lucide-react';
import type { LeagueId } from '../../../types';
import { BottomSheet } from '../../ui/BottomSheet';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { TeamLogo } from '../../ui/TeamLogo';
import { ErrorState, OfflineState, Skeleton, waitingForNetwork } from '../../ui/States';
import { PlayerSheet } from '../../stats/PlayerSheet';
import { CountUp, Enter, GradientCard, GrowBar, LineChart, ModuleHeader, ProNote, ProSegmented, StatTile, segmentedPanelProps, teamInk, useInView, useMotion, type LineSeries } from '../kit';
import { formatLongDate, formatTime, localeFor, todayKey } from '../../../lib/format';
import { useSession } from '../../../lib/account';
import { RULES, useFantasyDay, useFantasyStore, entryKey, type DayEntry, type FantasyDay, type FantasyPlayer } from '../../../lib/fantasy';
import { useFanPro, useFantasySeasonPro, useFantasyStats } from '../../../lib/pro/liga';
import { alignSeries, compareLineups, idealTeam, pointParts, rankIn, round1, surname, topPercent, useFanDetail, type FanDetail, type FanDetailDay, type FanLineupItem, type LineupItem } from '../../../lib/pro/fantasy';
import { FanAvatar } from '../../fantasy/FanProfile';
import { PlayerCard } from '../fantasy/TeamGrid';
import { Num, PartChips, animateNode, fmtPts, fmtSignedPts, ordinal } from '../fantasy/bits';
import { shortDayName } from '../fantasy/TablePro';
import { FanSeasonStats } from '../fantasy/SeasonSheet';
import type { KpiKey } from '../../fantasy/SeasonView';

/** En el perfil, los números de la temporada que la cabecera no dice (como el Lite y la app) */
const PROFILE_KPIS: KpiKey[] = ['avg', 'streak', 'longest'];

interface ProFanProfileProps {
    userId: string;
    league: LeagueId;
    onClose: () => void;
    knownName?: string | null;
    onOpen?: (userId: string, name?: string | null) => void;
}

/** «Viernes 16 de octubre» (sin la coma del formato largo) */
const longDay = (date: string, lang: string) =>
    formatLongDate(date, lang)
        .replace(/^(\p{L}+),(?= \d)/u, '$1')
        .replace(/^\p{L}/u, (c) => c.toUpperCase());
/** «Viernes 16» */
const weekdayDay = (date: string, lang: string) => {
    const noon = new Date(`${date}T12:00:00Z`);
    return `${noon.toLocaleDateString(localeFor(lang), { weekday: 'long', timeZone: 'UTC' }).replace(/^\p{L}/u, (c) => c.toUpperCase())} ${noon.getUTCDate()}`;
};
const monthYear = (iso: string, lang: string) => new Date(iso).toLocaleDateString(localeFor(lang), { month: 'short', year: 'numeric' });

/** «67%» al contar */
const pctText = (value: number) => `${Math.round(value)}%`;

const asItem = (item: FanLineupItem): LineupItem => ({ id: item.id, name: item.name, teamId: item.teamId, points: item.points, score: item.score, captain: item.captain });

// Perfil PRO de un fanático (hoja): su puesto y percentil, su temporada en tiles y en línea contra ti y la liga, su
// equipo de hoy (oculto hasta que empiece cada juego), «Comparar conmigo», sus peloteros y capitán más usados y sus días.
export const ProFanProfile: React.FC<ProFanProfileProps> = ({ userId, league, onClose, knownName = null }) => {
    const { t } = useTranslation();
    const session = useSession();
    const me = session?.user.id ?? null;
    const own = me === userId;
    const fan = useFanPro(userId, league);
    const detail = useFanDetail(userId, league);
    const myFan = useFanPro(me, league, !own && !!me);
    const myDetail = useFanDetail(me, league, !own && !!me);
    const season = useFantasySeasonPro(league);
    const todayQuery = useFantasyDay(league);
    const today = todayQuery.data?.date ?? todayKey();
    const profile = fan.data;

    const rows = useMemo(() => [...(season.data?.ranking ?? [])].sort((a, b) => b.points - a.points), [season.data]);
    const inTop = rows.find((row) => row.userId === userId);
    const alone = useFantasySeasonPro(league, [userId], !!season.data && !inTop && rows.length >= 200);
    const place = inTop ?? alone.data?.ranking.find((row) => row.userId === userId);
    const total = season.data?.total ?? rows.length;
    const index = rows.findIndex((row) => row.userId === userId);
    const name = (own ? session?.name : null) || profile?.name || place?.name || knownName || null;
    const title = own ? name || t('fantasy.you') : name || t('fantasy.fans.anonymous');
    const mineRow = me ? rows.find((row) => row.userId === me) : undefined;
    const lastFinal = detail.data?.days.find((day) => day.final && day.started && day.date < today) ?? detail.data?.days.find((day) => day.final && day.started);
    const compareRef = useRef<HTMLElement>(null);

    const share = async () => {
        const url = `${window.location.origin}/fantasy?fan=${userId}`;
        try {
            if (navigator.share) await navigator.share({ title: `${title} · El Play Fantasy`, url });
            else await navigator.clipboard.writeText(url);
        } catch {
            /* el usuario cerró la lista de apps */
        }
    };

    return (
        <BottomSheet open onClose={onClose} title={title} tall>
            <div className="flex flex-col gap-5 pb-6">
                <Header
                    title={title}
                    name={name}
                    own={own}
                    rank={place?.rank ?? null}
                    total={total}
                    above={index > 0 ? rows[index - 1].points : null}
                    second={index === 0 && rows[1] ? rows[1].points : null}
                    points={place?.points ?? profile?.season.points ?? null}
                    createdAt={profile?.pro.createdAt ?? null}
                    topCaptain={profile?.pro.topCaptain?.name ?? null}
                    loading={fan.isPending && !name}
                    onCompare={own || !me ? undefined : () => compareRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                    onShare={share}
                />

                {waitingForNetwork(fan) ? (
                    <OfflineState />
                ) : fan.isPending ? (
                    <div className="flex flex-col gap-3" aria-busy="true">
                        <Skeleton className="h-[260px] rounded-card" />
                        <Skeleton className="h-[220px] rounded-card" />
                    </div>
                ) : fan.isError && !profile ? (
                    <ErrorState error={fan.error} onRetry={() => fan.refetch()} />
                ) : profile ? (
                    <>
                        <SeasonBlock
                            league={league}
                            profile={profile}
                            detail={detail.data}
                            own={own}
                            myPoints={!own ? mineRow?.points ?? myFan.data?.season.points ?? null : null}
                            daily={season.data?.daily ?? []}
                            lastFinal={lastFinal}
                            today={today}
                            todayDay={todayQuery.data}
                        />
                        <SeasonChart
                            name={title}
                            own={own}
                            series={profile.pro.series}
                            mine={!own ? myFan.data?.pro.series ?? null : null}
                            daily={season.data?.daily ?? []}
                            today={today}
                            todayDay={todayQuery.data}
                        />
                        {/* Su temporada entera (v3): capitán, pronósticos, los que más usó y los logros */}
                        <FanSeasonStats userId={userId} league={league} own={own} profile={profile} kpis={PROFILE_KPIS} titled />
                        <TodayTeam league={league} userId={userId} own={own} detail={detail.data} detailPending={detail.isPending} todayDay={todayQuery.data} today={today} />
                        {!own && me && (
                            <section ref={compareRef} className="scroll-mt-4">
                                <CompareBlock name={title} theirs={detail.data} mine={myDetail.data} pending={detail.isPending || myDetail.isPending} myName={session?.name ?? null} />
                            </section>
                        )}
                        <UsageBlock detail={detail.data} pending={detail.isPending} seasonPoints={profile.season.points} days={profile.season.days} />
                        <DaysBlock league={league} detail={detail.data} pending={detail.isPending} error={detail.error} onRetry={() => detail.refetch()} today={today} todayDay={todayQuery.data} />
                    </>
                ) : null}
            </div>
        </BottomSheet>
    );
};

// ---------------------------------------------------------------- cabecera

interface HeaderProps {
    title: string;
    name: string | null;
    own: boolean;
    rank: number | null;
    total: number;
    above: number | null;
    second: number | null;
    points: number | null;
    createdAt: string | null;
    topCaptain: string | null;
    loading: boolean;
    onCompare?: () => void;
    onShare: () => void;
}

const Header: React.FC<HeaderProps> = ({ title, name, own, rank, total, above, second, points, createdAt, topCaptain, loading, onCompare, onShare }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const motion = useMotion();
    const ring = useRef<HTMLSpanElement>(null);
    // El anillo del degradado gira una vez al abrir el perfil
    useLayoutEffect(() => {
        animateNode(ring.current, motion, [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 900 });
    }, [motion]);
    const top = topPercent(rank, total);
    const gap = rank === 1 && second !== null && points !== null ? { value: round1(points - second), label: t('pro.fanaticos.header.overSecond') } : above !== null && points !== null ? { value: round1(points - above), label: t('pro.fanaticos.header.toAbove') } : null;
    return (
        <GradientCard innerClassName="flex flex-col gap-3.5 p-4" className="shadow-float">
            <div className="flex items-start gap-3.5">
                <span className="relative shrink-0">
                    <span ref={ring} aria-hidden="true" className="absolute -inset-[5px] rounded-full bg-[image:conic-gradient(from_0deg,rgb(var(--pro-grad-1)),rgb(var(--pro-grad-2)),rgb(var(--pro-grad-3)),rgb(var(--pro-grad-1)))]" />
                    <span className="relative block rounded-full bg-surface p-[3px]">
                        <FanAvatar name={own ? name || title : name} size={76} />
                    </span>
                    {rank !== null && (
                        <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-surface px-2 py-0.5 font-condensed text-sm font-extrabold shadow-card" aria-hidden="true">
                            {ordinal(rank, lang)}
                        </span>
                    )}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    {loading ? (
                        <span className="skeleton block h-7 w-36 max-w-full rounded-full" aria-hidden="true" />
                    ) : (
                        <h3 className="m-0 text-[24px] font-black leading-[1.05] tracking-[-0.5px] [overflow-wrap:anywhere]">{title}</h3>
                    )}
                    {createdAt && (
                        <span className="flex items-center gap-1.5 text-xs text-muted">
                            <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            {t('pro.fanaticos.header.since', { date: monthYear(createdAt, lang) })}
                        </span>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                        {rank === 1 && (
                            <span className="inline-flex h-6 items-center gap-1 rounded-full bg-raised px-2 text-[11px] font-bold">
                                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                                {t('pro.fanaticos.header.leader')}
                            </span>
                        )}
                        {topCaptain && (
                            <span className="inline-flex min-h-6 max-w-full items-center gap-1 rounded-[12px] bg-[rgb(var(--gold)/0.16)] px-2 py-0.5 text-[11px] font-bold leading-tight text-[rgb(var(--gold))]">
                                <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>{t('pro.fanaticos.header.captain', { name: surname(topCaptain) })}</span>
                            </span>
                        )}
                    </div>
                </div>
            </div>
            {rank !== null && (
                <dl className="grid grid-cols-3 divide-x divide-line/10 rounded-2xl bg-raised py-2.5">
                    <div className="flex min-w-0 flex-col px-2.5">
                        <dt className="sr-only">{t('pro.fanaticos.header.rank')}</dt>
                        <dd className="m-0">
                            <Num className="text-[26px]">{ordinal(rank, lang)}</Num>
                        </dd>
                        <dd className="m-0 text-[11px] leading-tight text-muted">{t('pro.fanaticos.header.ofFans', { count: total })}</dd>
                    </div>
                    <div className="flex min-w-0 flex-col px-2.5">
                        <dt className="sr-only">{t('pro.fanaticos.header.percentile')}</dt>
                        <dd className="m-0 flex items-baseline gap-1">
                            <span className="text-xs font-extrabold text-[rgb(var(--pro-up))]">{t('pro.fanaticos.header.top')}</span>
                            <Num className="text-[26px] text-[rgb(var(--pro-up))]">{top !== null ? `${top}%` : '—'}</Num>
                        </dd>
                        <dd className="m-0 text-[11px] leading-tight text-muted">{t('pro.fanaticos.header.percentile')}</dd>
                    </div>
                    <div className="flex min-w-0 flex-col px-2.5">
                        <dt className="sr-only">{gap?.label ?? ''}</dt>
                        <dd className="m-0">
                            <Num className="text-[26px]">{gap ? fmtSignedPts(gap.value) : '—'}</Num>
                        </dd>
                        <dd className="m-0 text-[11px] leading-tight text-muted">{gap?.label ?? t('pro.fanaticos.header.alone')}</dd>
                    </div>
                </dl>
            )}
            <div className="flex gap-2">
                {onCompare && (
                    <button type="button" onClick={onCompare} className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-ink px-4 text-sm font-extrabold text-bg">
                        <GitCompare className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{t('pro.fanaticos.compare.button')}</span>
                    </button>
                )}
                <button type="button" onClick={onShare} aria-label={t('pro.fanaticos.header.share')} className={`flex h-12 items-center justify-center rounded-full bg-raised ${onCompare ? 'w-12' : 'flex-1 gap-2 px-4 text-sm font-bold'}`}>
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    {!onCompare && <span>{t('pro.fanaticos.header.share')}</span>}
                </button>
            </div>
        </GradientCard>
    );
};

// ---------------------------------------------------------------- su temporada en tiles

interface SeasonBlockProps {
    league: LeagueId;
    profile: NonNullable<ReturnType<typeof useFanPro>['data']>;
    detail?: FanDetail;
    own: boolean;
    myPoints: number | null;
    daily: { date: string; average: number }[];
    lastFinal?: FanDetailDay;
    today: string;
    todayDay?: FantasyDay;
}

const SeasonBlock: React.FC<SeasonBlockProps> = ({ league, profile, detail, own, myPoints, daily, lastFinal, today, todayDay }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const pro = profile.pro;
    const days = profile.season.days;
    const points = profile.season.points;
    const dates = new Set(pro.series.map((item) => item.date));
    const avgSum = daily.filter((item) => dates.has(item.date)).reduce((sum, item) => sum + item.average, 0);
    const lastDay = useFantasyDay(league, lastFinal?.date);
    const stats = useFantasyStats(league, lastFinal?.date, !!lastFinal);
    const ideal = useMemo(() => (lastDay.data && lastFinal && lastDay.data.date === lastFinal.date ? idealTeam(lastDay.data) : null), [lastDay.data, lastFinal]);
    const best = lastFinal?.lineup.length ? [...lastFinal.lineup].sort((a, b) => b.points - a.points)[0] : null;
    const dayRank = lastFinal && stats.data?.scores.length ? rankIn(stats.data.scores, lastFinal.total) : null;
    const pendingToday = !!todayDay && todayDay.date === today && todayDay.games.some((game) => game.state !== 'final');
    const teams = detail?.teams ?? {};
    const lastName = lastFinal ? shortDayName(lastFinal.date, lang) : '';

    return (
        <section aria-labelledby="fanaticos-season" className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card">
            <ModuleHeader id="fanaticos-season" title={own ? t('pro.fanaticos.season.titleOwn') : t('pro.fanaticos.season.title')} aside={t('fantasy.fans.days', { count: days })} />
            <div className="flex items-end justify-between gap-3 rounded-2xl bg-[linear-gradient(135deg,rgb(var(--pro-grad-1)/0.16),rgb(var(--pro-grad-3)/0.14))] p-3.5">
                <div className="flex min-w-0 flex-col gap-1">
                    <span className="text-[11px] font-extrabold uppercase tracking-[1px] text-muted">{t('pro.fanaticos.season.points')}</span>
                    <span className="flex items-baseline gap-1">
                        <Num className="text-[48px] min-[360px]:text-[56px]">
                            <CountUp value={points} format={(value) => fmtPts(value)} />
                        </Num>
                        <span className="text-sm font-bold text-muted">{t('pro.fantasy.pts')}</span>
                    </span>
                    {pendingToday && <span className="text-xs text-muted">{t('pro.fanaticos.season.todayPending')}</span>}
                </div>
                <dl className="flex shrink-0 flex-col items-end gap-1.5 text-right">
                    {myPoints !== null && (
                        <div>
                            <dt className="text-[10px] font-bold text-muted">{t('pro.fanaticos.season.vsYou')}</dt>
                            <dd className={`m-0 font-condensed text-xl font-extrabold tabular-nums ${points - myPoints >= 0 ? 'text-[rgb(var(--pro-up))]' : 'text-[rgb(var(--pro-down))]'}`}>{fmtSignedPts(points - myPoints)}</dd>
                        </div>
                    )}
                    {daily.length > 0 && (
                        <div>
                            <dt className="text-[10px] font-bold text-muted">{t('pro.fanaticos.season.vsLeague')}</dt>
                            <dd className={`m-0 font-condensed text-xl font-extrabold tabular-nums ${points - avgSum >= 0 ? 'text-[rgb(var(--pro-up))]' : 'text-[rgb(var(--pro-down))]'}`}>{fmtSignedPts(points - avgSum)}</dd>
                        </div>
                    )}
                </dl>
            </div>
            <div className="grid grid-cols-2 gap-2">
                <StatTile
                    {...(pro.picks.pct !== null ? { countTo: pro.picks.pct, format: pctText } : { value: '—' })}
                    label={t('pro.fantasy.season.picks')}
                    sub={
                        <span className="flex flex-col gap-1">
                            <span>{pro.picks.made ? t('pro.fantasy.season.picksSub', { won: pro.picks.won, count: pro.picks.made }) : t('pro.fantasy.season.picksNone')}</span>
                            {lastFinal && lastFinal.pickList.length > 0 && (
                                <span className="flex flex-wrap gap-1">
                                    {lastFinal.pickList.map((item) => (
                                        <span
                                            key={item.gamePk}
                                            className={`inline-flex h-5 items-center rounded-full px-1.5 text-[10px] font-extrabold ${item.result === 'win' ? 'bg-[rgb(var(--pro-up)/0.15)] text-[rgb(var(--pro-up))]' : item.result === 'loss' ? 'bg-[rgb(var(--pro-down)/0.15)] text-[rgb(var(--pro-down))] line-through' : 'bg-bg text-muted'}`}
                                        >
                                            {teams[item.teamId]?.abbrev ?? item.teamId}
                                            <span className="sr-only">{item.result === 'win' ? t('pro.fanaticos.days.hit') : item.result === 'loss' ? t('pro.fanaticos.days.miss') : ''}</span>
                                        </span>
                                    ))}
                                </span>
                            )}
                        </span>
                    }
                />
                <StatTile
                    {...(pro.captain.pct !== null ? { countTo: pro.captain.pct, format: pctText } : { value: '—' })}
                    tone={pro.captain.pct !== null && pro.captain.pct < 50 ? 'down' : 'default'}
                    label={t('pro.fanaticos.season.captain')}
                    sub={pro.captain.days ? t('pro.fanaticos.season.captainSub', { best: pro.captain.best, count: pro.captain.days, name: best ? surname(best.name) : '—', pts: best ? fmtPts(best.points) : '' }) : t('pro.fantasy.season.captainNone')}
                />
                <StatTile
                    {...(ideal && lastFinal && ideal.total > 0 ? { countTo: (lastFinal.team / ideal.total) * 100, format: pctText } : { value: '—' })}
                    label={t('pro.fanaticos.season.ideal')}
                    sub={ideal && lastFinal ? t('pro.fanaticos.season.idealSub', { team: fmtPts(lastFinal.team), ideal: fmtPts(ideal.total), day: lastName }) : t('pro.fanaticos.season.idealNone')}
                />
                <StatTile
                    value={dayRank !== null ? ordinal(dayRank, lang) : '—'}
                    label={t('pro.fanaticos.season.dayRank')}
                    sub={dayRank !== null && lastFinal ? t('pro.fanaticos.season.dayRankSub', { day: weekdayDay(lastFinal.date, lang), count: stats.data?.scores.length ?? 0 }) : t('pro.fanaticos.season.dayRankNone')}
                />
            </div>
            {days <= 1 ? (
                <div className="flex items-center gap-3 rounded-2xl bg-raised px-3.5 py-3">
                    <span className="w-24 shrink-0 text-[11px] font-extrabold uppercase leading-tight tracking-[0.8px]">{t('pro.fanaticos.season.avgBest')}</span>
                    <span className="text-xs leading-snug text-muted">{t('pro.fanaticos.season.avgBestOne')}</span>
                </div>
            ) : (
                <div className="grid grid-cols-2 gap-2">
                    <StatTile countTo={pro.average ?? 0} format={(value) => fmtPts(value)} unit={t('pro.fantasy.pts')} label={t('pro.fanaticos.season.average')} />
                    <StatTile
                        countTo={profile.season.best?.points ?? 0}
                        format={(value) => fmtPts(value)}
                        unit={t('pro.fantasy.pts')}
                        label={t('pro.fantasy.season.bestDay')}
                        sub={profile.season.best ? shortDayName(profile.season.best.date, lang) : undefined}
                    />
                </div>
            )}
        </section>
    );
};

// ---------------------------------------------------------------- la temporada día a día

interface SeasonChartProps {
    name: string;
    own: boolean;
    series: { date: string; total: number }[];
    mine: { date: string; total: number }[] | null;
    daily: { date: string; average: number }[];
    today: string;
    todayDay?: FantasyDay;
}

const SeasonChart: React.FC<SeasonChartProps> = ({ name, own, series, mine, daily, today, todayDay }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const [mode, setMode] = useState<'cumulative' | 'daily'>('cumulative');
    const [hidden, setHidden] = useState<Set<string>>(new Set());
    const sources: Record<string, { date: string; total: number }[]> = { fan: series, league: daily.map((item) => ({ date: item.date, total: item.average })) };
    if (mine) sources.me = mine;
    const aligned = alignSeries(sources, mode);
    const cumulative = mode === 'cumulative';
    // Con «Acumulado» todas salen de 0 en «Inicio»
    const offset = cumulative ? 1 : 0;
    const pendingToday = !!todayDay && todayDay.date === today && !aligned.dates.includes(today) && todayDay.games.length > 0;
    const lastX = aligned.dates.length - 1 + offset;
    const todayX = pendingToday ? lastX + 1 : null;
    const first = todayDay?.games.map((game) => game.date).sort()[0];
    const meta = [
        { id: 'fan', name: own ? t('pro.fantasy.season.you') : name, color: 'rgb(var(--pro-fantasy))', width: 3 },
        ...(mine ? [{ id: 'me', name: t('pro.fantasy.season.you'), color: 'rgb(var(--accent))', width: 2 }] : []),
        { id: 'league', name: t('pro.fanaticos.chart.league'), color: 'rgb(var(--muted))', width: 2, dashed: true }
    ];
    const lines: LineSeries[] = meta
        .filter((item) => !hidden.has(item.id))
        .map((item) => ({
            id: item.id,
            name: item.name,
            color: item.color,
            width: item.width,
            dashed: item.dashed,
            endDot: !item.dashed,
            points: [...(cumulative ? [{ x: 0, y: 0 }] : []), ...aligned.dates.map((_, i) => ({ x: i + offset, y: aligned.values[item.id][i] }))]
        }));
    const ticks = [
        ...(cumulative ? [{ value: 0, label: t('pro.fanaticos.chart.start') }] : []),
        ...aligned.dates.map((date, i) => ({ value: i + offset, label: date === today ? t('games.today') : shortDayName(date, lang).replace(/^\p{L}/u, (c) => c.toUpperCase()) })),
        ...(todayX !== null ? [{ value: todayX, label: t('games.today'), strong: true }] : [])
    ].filter((_, i, list) => list.length <= 6 || i === 0 || i === list.length - 1 || i % Math.ceil(list.length / 5) === 0);
    const summary = lines.map((line) => `${line.name}: ${line.points.filter((point) => point.y !== null).map((point) => fmtPts(point.y)).join(', ')}`).join('. ');
    const toggle = (id: string) =>
        setHidden((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else if (meta.length - next.size > 1) next.add(id);
            return next;
        });

    if (!aligned.dates.length) return null;
    return (
        <section aria-labelledby="fanaticos-chart" className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card">
            <ModuleHeader id="fanaticos-chart" title={t('pro.fanaticos.chart.title')} />
            <ProSegmented<'cumulative' | 'daily'>
                value={mode}
                onChange={setMode}
                label={t('pro.fanaticos.chart.mode')}
                idPrefix="fanaticos-chart"
                options={[
                    { value: 'cumulative', label: t('pro.fanaticos.chart.cumulative') },
                    { value: 'daily', label: t('pro.fanaticos.chart.daily') }
                ]}
            />
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('pro.fanaticos.chart.legend')}>
                {meta.map((item) => (
                    <button
                        key={item.id}
                        type="button"
                        aria-pressed={!hidden.has(item.id)}
                        onClick={() => toggle(item.id)}
                        className={`inline-flex h-11 items-center gap-2 rounded-full px-3 text-xs font-bold ${hidden.has(item.id) ? 'border border-dashed border-line/25 text-muted' : 'bg-raised text-ink'}`}
                    >
                        <span aria-hidden="true" className={`w-4 ${item.dashed ? 'border-t-2 border-dashed' : 'h-[3px] rounded-full'}`} style={item.dashed ? { borderColor: item.color } : { background: item.color }} />
                        <span className="max-w-[120px] truncate">{item.name}</span>
                    </button>
                ))}
            </div>
            <div {...segmentedPanelProps('fanaticos-chart', mode)}>
                <LineChart
                    series={lines}
                    label={t('pro.fanaticos.chart.label', { list: summary })}
                    height={190}
                    xDomain={[0, Math.max(1, todayX !== null ? todayX + 0.5 : lastX)]}
                    xTicks={ticks}
                    formatY={(value) => fmtPts(value)}
                    xBand={todayX !== null ? { from: todayX - 0.45, to: todayX + 0.45 } : undefined}
                />
            </div>
            <p className="text-xs leading-snug text-muted">
                {t('pro.fanaticos.chart.note', { count: aligned.dates.length })}
                {todayX !== null && first ? ` ${t('pro.fanaticos.chart.today', { time: formatTime(first, lang) })}` : ''}
            </p>
        </section>
    );
};

// ---------------------------------------------------------------- su equipo de hoy

interface TodayTeamProps {
    league: LeagueId;
    userId: string;
    own: boolean;
    detail?: FanDetail;
    detailPending: boolean;
    todayDay?: FantasyDay;
    today: string;
}

const TodayTeam: React.FC<TodayTeamProps> = ({ league, own, detail, detailPending, todayDay, today }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const store = useFantasyStore();
    const [info, setInfo] = useState<FantasyPlayer | null>(null);
    if (!todayDay || todayDay.date !== today) return null;
    const day = detail?.days.find((item) => item.date === today);
    // La propia cuenta ve su equipo de este teléfono; los demás, solo lo que ya empezó (lo dice el servidor)
    const ownEntry: DayEntry | undefined = own ? store[entryKey(league, today)] : undefined;
    const visible = own ? (ownEntry?.lineup ?? []) : (day?.lineup.map((item) => item.id) ?? []);
    const players = visible.map((id) => todayDay.players.find((player) => player.id === id)).filter((player): player is FantasyPlayer => !!player);
    const captain = own ? ownEntry?.captain ?? null : day?.lineup.find((item) => item.captain)?.id ?? null;
    const entry: DayEntry = { lineup: players.map((player) => player.id), captain, picks: {}, savedAt: 0 };
    const hidden = own ? 0 : day?.hidden ?? 0;
    const count = players.length + hidden;
    const first = todayDay.games.filter((game) => game.state === 'preview').map((game) => game.date).sort()[0];
    // Cupos escondidos: lo que falta de 5 bateadores y 1 lanzador (solo si el equipo está completo)
    const shownB = players.filter((player) => player.role === 'B').length;
    const hiddenRoles = count === RULES.batters + RULES.pitchers ? [...Array(RULES.batters - shownB).fill('B'), ...Array(Math.max(0, hidden - (RULES.batters - shownB))).fill('P')] : Array(hidden).fill(null);

    return (
        <section aria-labelledby="fanaticos-today" className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card">
            <ModuleHeader id="fanaticos-today" title={own ? t('fantasy.fans.yourTeamToday') : t('fantasy.fans.teamToday')} aside={shortDayName(today, lang).replace(/^\p{L}/u, (c) => c.toUpperCase())} />
            {detailPending && !own ? (
                <Skeleton className="h-[160px] rounded-2xl" />
            ) : !count ? (
                <p className="text-sm text-muted">{own ? t('fantasy.fans.noTeamTodayOwn') : t('fantasy.fans.noTeamToday')}</p>
            ) : (
                <>
                    {hidden > 0 && (
                        <div className="flex flex-col gap-3 rounded-2xl bg-raised p-3.5">
                            <div className="flex items-start gap-3">
                                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-surface text-muted" aria-hidden="true">
                                    <EyeOff className="h-5 w-5" />
                                </span>
                                <div className="flex min-w-0 flex-col gap-1">
                                    <p className="m-0 text-[15px] font-extrabold leading-tight">{t('pro.fanaticos.today.hiddenTitle')}</p>
                                    <p className="m-0 text-[13px] leading-snug text-muted">{t('pro.fanaticos.today.hiddenText')}</p>
                                </div>
                            </div>
                            <ul className="flex flex-wrap gap-1.5" aria-label={t('pro.fanaticos.today.slots', { count: hidden })}>
                                {hiddenRoles.map((role, index) => (
                                    <li key={index} className="flex flex-col items-center gap-1">
                                        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-line/15 bg-[repeating-linear-gradient(135deg,rgb(var(--line)/0.05)_0_4px,transparent_4px_8px)] text-muted">
                                            <Lock className="h-4 w-4" aria-hidden="true" />
                                        </span>
                                        {role && <span className="text-[10px] font-extrabold text-muted">{role === 'P' ? t('pro.fanaticos.today.pit') : t('pro.fanaticos.today.bat')}</span>}
                                        <span className="sr-only">{t('pro.fanaticos.today.slotHidden', { n: index + 1 })}</span>
                                    </li>
                                ))}
                            </ul>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-bold">{t('pro.fanaticos.today.visible', { shown: players.length, count })}</span>
                                {first && <span className="text-muted">{t('pro.fanaticos.today.first', { time: formatTime(first, lang) })}</span>}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {day?.captainHidden && (
                                    <span className="inline-flex h-6 items-center gap-1 rounded-full bg-[rgb(var(--gold)/0.16)] px-2 text-[11px] font-bold text-[rgb(var(--gold))]">
                                        <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                                        {t('pro.fanaticos.today.captainHidden')}
                                    </span>
                                )}
                                {(day?.picksHidden ?? 0) > 0 && (
                                    <span className="inline-flex h-6 items-center gap-1 rounded-full bg-surface px-2 text-[11px] font-bold text-muted">
                                        <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                                        {t('pro.fanaticos.today.picksHidden')}
                                    </span>
                                )}
                            </div>
                        </div>
                    )}
                    {players.length > 0 && (
                        <div className="grid grid-cols-2 gap-2.5">
                            {players.map((player, index) => (
                                <Enter key={player.id} index={index} className="h-full">
                                    <PlayerCard day={todayDay} entry={entry} player={player} projected={null} now={Date.now()} onChange={() => undefined} onInfo={setInfo} onAnnounce={() => undefined} readOnly />
                                </Enter>
                            ))}
                        </div>
                    )}
                    {hidden > 0 && (
                        <div className="flex flex-col gap-2">
                            <p className="m-0 text-[13px] text-muted">{t('pro.fanaticos.today.games')}</p>
                            <ul className="flex flex-col divide-y divide-line/10">
                                {todayDay.games.map((game) => (
                                    <li key={game.gamePk} className="flex items-center gap-3 py-2.5">
                                        <span className="grid h-8 w-[84px] shrink-0 grid-cols-2 overflow-hidden rounded-lg text-[11px] font-extrabold">
                                            {[game.away, game.home].map((side) => (
                                                <span key={side.id} className="flex items-center justify-center" style={{ background: side.color, color: teamInk(side.color) }}>
                                                    {side.abbrev}
                                                </span>
                                            ))}
                                        </span>
                                        <span className="flex min-w-0 flex-1 flex-col">
                                            <span className="truncate text-sm font-bold">{t('pro.fanaticos.today.match', { away: game.away.abbrev, home: game.home.abbrev })}</span>
                                            <span className="truncate text-xs text-muted">{game.venue}</span>
                                        </span>
                                        <span className="flex shrink-0 flex-col items-end">
                                            <span className="text-sm font-bold">{formatTime(game.date, lang)}</span>
                                            <span className="text-[11px] font-semibold text-muted">{game.state === 'preview' ? t('pro.fanaticos.today.toStart') : game.state === 'live' ? t('fantasy.liveNow') : t('fantasy.final')}</span>
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </>
            )}
            {info && <PlayerSheet id={info.id} name={info.name} team={todayDay.teams[info.teamId] ? { id: todayDay.teams[info.teamId].id, logo: todayDay.teams[info.teamId].logo, color: todayDay.teams[info.teamId].color } : null} onClose={() => setInfo(null)} />}
        </section>
    );
};

// ---------------------------------------------------------------- comparar conmigo

interface CompareBlockProps {
    name: string;
    myName: string | null;
    theirs?: FanDetail;
    mine?: FanDetail;
    pending: boolean;
}

const DiffChip: React.FC<{ diff: number }> = ({ diff }) => {
    const { t } = useTranslation();
    if (diff === 0) {
        return (
            <span className="inline-flex h-8 min-w-[56px] items-center justify-center rounded-full bg-raised px-2 text-sm font-extrabold text-muted">
                <span aria-hidden="true">=</span>
                <span className="sr-only">{t('pro.fanaticos.compare.tie')}</span>
            </span>
        );
    }
    const left = diff > 0;
    return (
        <span className={`inline-flex h-8 min-w-[56px] items-center justify-center gap-0.5 rounded-full px-2 font-condensed text-base font-extrabold tabular-nums ${left ? 'bg-[rgb(var(--pro-fantasy)/0.16)] text-[rgb(var(--pro-fantasy))]' : 'bg-accent/[0.16] text-accent-ink'}`}>
            {left ? <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            <span aria-hidden="true">{fmtPts(Math.abs(diff))}</span>
            {!left ? <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            <span className="sr-only">{left ? t('pro.fanaticos.compare.theyWin', { pts: fmtPts(Math.abs(diff)) }) : t('pro.fanaticos.compare.youWin', { pts: fmtPts(Math.abs(diff)) })}</span>
        </span>
    );
};

const Side: React.FC<{ item: LineupItem | null; team?: { id: number; logo: string; color: string }; align: 'left' | 'right' }> = ({ item, team, align }) => {
    const { t } = useTranslation();
    if (!item) return <span />;
    return (
        <span className={`flex min-w-0 items-center gap-2 ${align === 'right' ? 'flex-row-reverse text-right' : ''}`}>
            <span className="relative shrink-0">
                <PlayerPhoto personId={item.id} name={item.name} size={40} team={team ?? null} />
                {item.captain && <Crown className={`absolute -top-1.5 h-3.5 w-3.5 text-[rgb(var(--gold))] ${align === 'right' ? '-right-1' : '-left-1'}`} aria-label={t('fantasy.captain')} />}
            </span>
            <span className="flex min-w-0 flex-col">
                <span className="truncate text-[13px] font-bold">{surname(item.name)}</span>
                <span className={`flex items-baseline gap-1 ${align === 'right' ? 'justify-end' : ''}`}>
                    <Num className={`text-lg ${item.score < 0 ? 'text-[rgb(var(--pro-down))]' : ''}`}>{fmtPts(item.score)}</Num>
                    {item.captain && <span className="text-[10px] font-extrabold text-[rgb(var(--gold))]">×{RULES.captain}</span>}
                </span>
            </span>
        </span>
    );
};

const CompareBlock: React.FC<CompareBlockProps> = ({ name, myName, theirs, mine, pending }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const mineDays = new Map((mine?.days ?? []).filter((day) => day.started).map((day) => [day.date, day]));
    const theirDay = (theirs?.days ?? []).find((day) => day.started && mineDays.has(day.date));
    const myDay = theirDay ? mineDays.get(theirDay.date) : undefined;
    const teams = { ...(mine?.teams ?? {}), ...(theirs?.teams ?? {}) };
    const header = (
        <ModuleHeader id="fanaticos-compare" title={t('pro.fanaticos.compare.title')} aside={theirDay ? shortDayName(theirDay.date, lang).replace(/^\p{L}/u, (c) => c.toUpperCase()) : undefined} />
    );
    if (pending) {
        return (
            <div aria-labelledby="fanaticos-compare" className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card">
                {header}
                <Skeleton className="h-[200px] rounded-2xl" />
            </div>
        );
    }
    if (!theirDay || !myDay) {
        return (
            <div aria-labelledby="fanaticos-compare" className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card">
                {header}
                <ProNote tone="pending">{t('pro.fanaticos.compare.none')}</ProNote>
            </div>
        );
    }
    const { common, pairs } = compareLineups(theirDay.lineup.map(asItem), myDay.lineup.map(asItem));
    const diff = round1(theirDay.total - myDay.total);
    const share = theirDay.total + myDay.total > 0 ? Math.max(0.04, Math.min(0.96, Math.max(0, theirDay.total) / (Math.max(0, theirDay.total) + Math.max(0, myDay.total) || 1))) : 0.5;
    const picksTheirs = { pts: theirDay.picks, won: theirDay.pickList.filter((item) => item.result === 'win').length, made: theirDay.pickList.filter((item) => item.result !== 'pending').length };
    const picksMine = { pts: myDay.picks, won: myDay.pickList.filter((item) => item.result === 'win').length, made: myDay.pickList.filter((item) => item.result !== 'pending').length };
    // Dónde se sacaron la diferencia: las tres filas que más pesan a favor del que va arriba
    const reasons = [...common, ...pairs]
        .filter((row) => (diff >= 0 ? row.diff > 0 : row.diff < 0))
        .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
        .slice(0, 3)
        .map((row) => {
            const pts = fmtSignedPts(Math.abs(row.diff));
            if (row.kind === 'common') return t('pro.fanaticos.compare.reasonCaptain', { name: surname((diff >= 0 ? row.left : row.right).name), pts });
            const winner = diff >= 0 ? row.left : row.right;
            const loser = diff >= 0 ? row.right : row.left;
            return loser
                ? t(diff >= 0 ? 'pro.fanaticos.compare.reasonPairTheirs' : 'pro.fanaticos.compare.reasonPairMine', { name: surname(winner!.name), other: surname(loser.name), pts })
                : t('pro.fanaticos.compare.reasonAlone', { name: surname(winner!.name), pts });
        });
    const list = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} ${t('pro.fantasy.and')} ${items[items.length - 1]}` : items[0] ?? '');
    const picksText = picksTheirs.pts === picksMine.pts ? t('pro.fanaticos.compare.picksTie') : t(picksTheirs.pts > picksMine.pts ? 'pro.fanaticos.compare.picksTheirs' : 'pro.fanaticos.compare.picksMine', { pts: fmtPts(Math.abs(picksTheirs.pts - picksMine.pts)) });
    let row = 0;

    return (
        <div aria-labelledby="fanaticos-compare" className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card">
            {header}
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
                <span className="flex min-w-0 flex-col gap-1">
                    <FanAvatar name={name} size={32} />
                    <span className="truncate text-xs font-bold">{name}</span>
                    <Num className="text-[34px]">{fmtPts(theirDay.total)}</Num>
                </span>
                <span className="flex flex-col items-center pb-1.5">
                    <Num className={`text-2xl ${diff >= 0 ? 'text-[rgb(var(--pro-fantasy))]' : 'text-accent-ink'}`}>{fmtSignedPts(Math.abs(diff))}</Num>
                    <span className="text-[11px] text-muted">{diff === 0 ? t('pro.fanaticos.compare.tie') : diff > 0 ? t('pro.fanaticos.compare.theirFavor') : t('pro.fanaticos.compare.yourFavor')}</span>
                </span>
                <span className="flex min-w-0 flex-col items-end gap-1 text-right">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-[11px] font-extrabold text-white" aria-hidden="true">
                        {t('fantasy.you')}
                    </span>
                    <span className="truncate text-xs font-bold">{myName || t('fantasy.you')}</span>
                    <Num className="text-[34px]">{fmtPts(myDay.total)}</Num>
                </span>
            </div>
            <div className="flex h-2.5 gap-[3px]" aria-hidden="true">
                <span className="block" style={{ width: `${share * 100}%` }}>
                    <GrowBar value={1} color="var(--pro-gradient)" track={false} className="h-2.5" />
                </span>
                <span className="block flex-1">
                    <GrowBar value={1} color="rgb(var(--accent))" origin="right" track={false} className="h-2.5" />
                </span>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] text-[10px] font-extrabold uppercase tracking-[1px] text-muted">
                <span>{t('pro.fanaticos.compare.theirs')}</span>
                <span className="text-center">{t('pro.fanaticos.compare.diff')}</span>
                <span className="text-right">{t('pro.fanaticos.compare.yours')}</span>
            </div>
            {common.length > 0 && <p className="m-0 text-center text-[10px] font-extrabold uppercase tracking-[1px] text-muted">{t('pro.fanaticos.compare.common', { count: common.length })}</p>}
            <ul className="flex flex-col">
                {common.map((item) => (
                    <Enter as="li" key={`c${item.left?.id}`} index={row++} step={60} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-t border-line/10 py-2">
                        <Side item={item.left} team={teams[item.left!.teamId]} align="left" />
                        <DiffChip diff={item.diff} />
                        <Side item={item.right} team={teams[item.right!.teamId]} align="right" />
                    </Enter>
                ))}
            </ul>
            {pairs.length > 0 && <p className="m-0 text-center text-[10px] font-extrabold uppercase tracking-[1px] text-muted">{t('pro.fanaticos.compare.pairs')}</p>}
            <ul className="flex flex-col">
                {pairs.map((item, index) => (
                    <Enter as="li" key={`p${index}`} index={row++} step={60} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-t border-line/10 py-2">
                        <Side item={item.left} team={item.left ? teams[item.left.teamId] : undefined} align="left" />
                        <DiffChip diff={item.diff} />
                        <Side item={item.right} team={item.right ? teams[item.right.teamId] : undefined} align="right" />
                    </Enter>
                ))}
                <li className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-t border-line/10 py-2">
                    <span className="flex flex-col">
                        <span className="text-[13px] font-bold">{t('fantasy.picks')}</span>
                        <span className="text-xs text-muted">
                            <b className="font-condensed text-base text-ink">{fmtSignedPts(picksTheirs.pts)}</b> {t('pro.fanaticos.compare.picksOf', { won: picksTheirs.won, count: picksTheirs.made })}
                        </span>
                    </span>
                    <DiffChip diff={round1(picksTheirs.pts - picksMine.pts)} />
                    <span className="flex flex-col items-end text-right">
                        <span className="text-[13px] font-bold">{t('fantasy.picks')}</span>
                        <span className="text-xs text-muted">
                            <b className="font-condensed text-base text-ink">{fmtSignedPts(picksMine.pts)}</b> {t('pro.fanaticos.compare.picksOf', { won: picksMine.won, count: picksMine.made })}
                        </span>
                    </span>
                </li>
            </ul>
            {diff !== 0 && reasons.length > 0 && (
                <p className="m-0 rounded-2xl bg-raised px-3.5 py-3 text-[13px] leading-snug">
                    <b>{t(diff > 0 ? 'pro.fanaticos.compare.summaryTheirs' : 'pro.fanaticos.compare.summaryMine', { pts: fmtPts(Math.abs(diff)), count: reasons.length })}</b> {list(reasons)}. {picksText}
                </p>
            )}
            {(theirDay.hidden > 0 || myDay.hidden > 0) && <p className="m-0 text-[11px] text-muted">{t('pro.fanaticos.compare.partial')}</p>}
        </div>
    );
};

// ---------------------------------------------------------------- peloteros más usados y capitán

const UsageBlock: React.FC<{ detail?: FanDetail; pending: boolean; seasonPoints: number; days: number }> = ({ detail, pending, seasonPoints, days }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const [ref, seen] = useInView<HTMLDivElement>();
    const [info, setInfo] = useState<{ id: number; name: string; teamId: number } | null>(null);
    if (pending) return <Skeleton className="h-[260px] rounded-card" />;
    if (!detail || !detail.players.length) return null;
    const teams = detail.teams;
    const totalDays = detail.days.filter((day) => day.started).length;
    const parts = [...detail.byTeam.filter((item) => item.points > 0).map((item) => ({ id: `t${item.teamId}`, teamId: item.teamId, points: item.points })), ...(detail.picks.points > 0 ? [{ id: 'picks', teamId: null as number | null, points: detail.picks.points }] : [])];
    const sum = parts.reduce((acc, item) => acc + item.points, 0) || 1;
    const captain = detail.captains[0];
    const captainPlayer = captain ? detail.players.find((player) => player.id === captain.id) : undefined;
    // El último día con este capitán: su línea y el mejor de ese día
    const captainDay = captain ? detail.days.find((day) => day.final && day.lineup.some((item) => item.id === captain.id && item.captain)) : undefined;
    const captainItem = captainDay?.lineup.find((item) => item.id === captain?.id);
    const bestThatDay = captainDay ? [...captainDay.lineup].sort((a, b) => b.points - a.points)[0] : undefined;
    const lost = captainItem && bestThatDay && bestThatDay.id !== captainItem.id ? round1((bestThatDay.points - captainItem.points) * (RULES.captain - 1)) : 0;
    const top = detail.players.slice(0, 6);
    const summary = parts.map((item) => `${item.teamId ? teams[item.teamId]?.abbrev ?? '' : t('fantasy.picks')} ${fmtPts(item.points)}`).join(', ');

    return (
        <section aria-labelledby="fanaticos-usage" className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card">
            <ModuleHeader id="fanaticos-usage" title={t('pro.fanaticos.usage.title')} />
            <div ref={ref} className="flex flex-col gap-2">
                <p className="m-0 text-[13px] font-bold">{t('pro.fanaticos.usage.where', { pts: fmtPts(seasonPoints) })}</p>
                <div role="img" aria-label={t('pro.fanaticos.usage.barLabel', { list: summary })} className="flex h-3 gap-[3px] overflow-hidden rounded-full">
                    {parts.map((item, index) => (
                        <span key={item.id} className="block min-w-[4px]" style={{ width: `${(item.points / sum) * 100}%` }}>
                            <GrowBar
                                value={1}
                                index={index}
                                seen={seen}
                                track={false}
                                className="h-3"
                                color={item.teamId ? teams[item.teamId]?.color ?? 'rgb(var(--muted))' : 'repeating-linear-gradient(135deg, rgb(var(--muted) / 0.55) 0 4px, rgb(var(--muted) / 0.25) 4px 8px)'}
                            />
                        </span>
                    ))}
                </div>
                <ul className="flex flex-wrap gap-x-3 gap-y-1">
                    {parts.map((item) => (
                        <li key={item.id} className="flex items-center gap-1.5 text-xs font-semibold">
                            {item.teamId && teams[item.teamId] ? <TeamLogo team={{ ...teams[item.teamId], name: teams[item.teamId].abbrev }} size={16} /> : <span className="h-3 w-3 rounded-full bg-[repeating-linear-gradient(135deg,rgb(var(--muted)/0.55)_0_3px,rgb(var(--muted)/0.25)_3px_6px)]" aria-hidden="true" />}
                            <span>{item.teamId ? teams[item.teamId]?.abbrev : t('fantasy.picks')}</span>
                            <span className="tabular-nums text-muted">{fmtPts(item.points)}</span>
                        </li>
                    ))}
                </ul>
            </div>
            {captain && captainPlayer && (
                <div className="flex flex-col gap-2.5 rounded-2xl bg-[rgb(var(--gold)/0.08)] p-3.5 shadow-[inset_0_0_0_1.5px_rgb(var(--gold)/0.55)]">
                    <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[1.2px] text-[rgb(var(--gold))]">
                        <Crown className="h-4 w-4" aria-hidden="true" />
                        {t('pro.fanaticos.usage.captain')}
                    </span>
                    <button type="button" onClick={() => setInfo({ id: captain.id, name: captain.name, teamId: captain.teamId })} className="flex items-center gap-3 text-left" aria-label={t('statsPage.viewPlayer', { name: captain.name })}>
                        <PlayerPhoto personId={captain.id} name={captain.name} size={52} team={teams[captain.teamId] ?? null} />
                        <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-[17px] font-black tracking-[-0.3px]">{captain.name}</span>
                            <span className="text-xs text-muted">{t('pro.fanaticos.usage.captainSub', { team: teams[captain.teamId]?.abbrev ?? '', pos: captain.pos, days: captain.days, count: totalDays })}</span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end">
                            <Num className="text-[28px] text-[rgb(var(--gold))]">{fmtSignedPts(captain.bonus)}</Num>
                            <span className="text-[11px] font-bold text-muted">{t('pro.fanaticos.usage.crown')}</span>
                        </span>
                    </button>
                    {captainItem && (
                        <p className="m-0 text-[13px] leading-snug text-muted">
                            {fmtPts(captainItem.points)} × {RULES.captain} = {fmtPts(captainItem.score)}.{' '}
                            {lost > 0 && bestThatDay
                                ? t('pro.fanaticos.usage.better', { day: shortDayName(captainDay!.date, lang), name: surname(bestThatDay.name), pts: fmtPts(bestThatDay.points), lost: fmtPts(lost) })
                                : t('pro.fanaticos.usage.wasBest')}
                        </p>
                    )}
                </div>
            )}
            <ul className="grid grid-cols-2 gap-2 min-[360px]:grid-cols-3">
                {top.map((player, index) => {
                    const team = teams[player.teamId];
                    const share = seasonPoints > 0 ? Math.max(0, player.points / seasonPoints) : 0;
                    return (
                        <Enter as="li" key={player.id} index={index}>
                            <button type="button" onClick={() => setInfo({ id: player.id, name: player.name, teamId: player.teamId })} className="flex w-full flex-col gap-1.5 rounded-2xl bg-raised p-2.5 text-left" aria-label={`${player.name}: ${fmtPts(player.points)} ${t('pro.fantasy.pts')}, ${t('pro.fanaticos.usage.daysOf', { days: player.days, count: totalDays })}, ${Math.round(share * 100)}%`}>
                                <span className="relative self-start">
                                    <PlayerPhoto personId={player.id} name={player.name} size={36} team={team ?? null} />
                                    {player.captainDays > 0 && <Crown className="absolute -left-1 -top-1.5 h-3.5 w-3.5 text-[rgb(var(--gold))]" aria-hidden="true" />}
                                </span>
                                <Num className="text-[26px]">{fmtPts(player.points)}</Num>
                                <span className="truncate text-xs font-bold">{surname(player.name)}</span>
                                <span className="flex items-center justify-between gap-1 text-[10px] text-muted">
                                    <span>{t('pro.fanaticos.usage.daysOf', { days: player.days, count: totalDays })}</span>
                                    <span className="tabular-nums">{Math.round(share * 100)}%</span>
                                </span>
                                <GrowBar value={share} color={team?.color} index={index} className="h-1" />
                            </button>
                        </Enter>
                    );
                })}
            </ul>
            {days <= 1 && <p className="m-0 text-xs leading-snug text-muted">{t('pro.fanaticos.usage.firstDay', { pts: fmtPts(seasonPoints) })}</p>}
            {info && <PlayerSheet id={info.id} name={info.name} team={teams[info.teamId] ?? null} onClose={() => setInfo(null)} />}
        </section>
    );
};

// ---------------------------------------------------------------- sus días

interface DaysBlockProps {
    league: LeagueId;
    detail?: FanDetail;
    pending: boolean;
    error: unknown;
    onRetry: () => void;
    today: string;
    todayDay?: FantasyDay;
}

const DaysBlock: React.FC<DaysBlockProps> = ({ league, detail, pending, error, onRetry, today, todayDay }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    if (pending) return <Skeleton className="h-[220px] rounded-card" />;
    if (error && !detail) return <ErrorState error={error} onRetry={onRetry} compact />;
    if (!detail) return null;
    const todayItem = detail.days.find((day) => day.date === today);
    const past = detail.days.filter((day) => day.date !== today && day.started);
    const first = todayDay?.games.filter((game) => game.state === 'preview').map((game) => game.date).sort()[0];
    const scoring = todayDay?.scoring;
    return (
        <section aria-labelledby="fanaticos-days" className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card">
            <ModuleHeader id="fanaticos-days" title={t('pro.fanaticos.days.title')} />
            {todayItem && !todayItem.final && (
                <div className="flex items-center gap-3 rounded-2xl border border-dashed border-line/25 px-3.5 py-3">
                    <Clock className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                    <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-sm font-extrabold">{t('pro.fanaticos.days.today', { day: shortDayName(today, lang) })}</span>
                        <span className="text-xs text-muted">{todayItem.started ? t('pro.fanaticos.days.todayLive', { pts: fmtPts(todayItem.total) }) : first ? t('pro.fanaticos.days.todayLater', { time: formatTime(first, lang) }) : t('pro.fanaticos.days.todayWait')}</span>
                    </span>
                    <Num className="text-xl text-muted">{todayItem.started ? fmtPts(todayItem.total) : '—'}</Num>
                </div>
            )}
            {past.length ? (
                <ul className="flex flex-col gap-2.5">
                    {past.map((day, index) => (
                        <DayCard key={day.date} league={league} day={day} teams={detail.teams} scoring={scoring} open={index === 0} />
                    ))}
                </ul>
            ) : (
                <p className="m-0 text-sm text-muted">{t('fantasy.fans.noPastDays')}</p>
            )}
            <p className="m-0 text-[11px] leading-snug text-muted">{t('pro.fanaticos.days.legend', { pts: RULES.pick })}</p>
        </section>
    );
};

const DayCard: React.FC<{ league: LeagueId; day: FanDetailDay; teams: FanDetail['teams']; scoring?: FantasyDay['scoring']; open: boolean }> = ({ league, day, teams, scoring, open: initial }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const [open, setOpen] = useState(initial);
    const stats = useFantasyStats(league, day.date, open && day.started);
    const rank = stats.data?.scores.length ? rankIn(stats.data.scores, day.total) : null;
    const id = `fanaticos-day-${day.date}`;
    const ordered = [...day.lineup].sort((a, b) => b.score - a.score || a.id - b.id);
    return (
        <li className="rounded-2xl bg-raised">
            <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-controls={id} className="flex w-full items-center gap-3 px-3.5 py-3 text-left">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-[15px] font-extrabold">{longDay(day.date, lang)}</span>
                    <span className="text-xs text-muted">
                        {rank !== null ? `${t('pro.fanaticos.days.rank', { rank: ordinal(rank, lang) })} · ` : ''}
                        {t('pro.fanaticos.days.count', { players: day.lineup.length + day.hidden, picks: day.pickList.length + day.picksHidden })}
                    </span>
                </span>
                <span className="flex shrink-0 items-baseline gap-1">
                    <Num className="text-[28px]">{fmtPts(day.total)}</Num>
                    <span className="text-xs text-muted">{t('pro.fantasy.pts')}</span>
                </span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {open && (
                <div id={id} className="flex flex-col gap-3 px-3.5 pb-3.5">
                    {day.pickList.length > 0 && (
                        <ul className="grid grid-cols-3 gap-1.5">
                            {day.pickList.map((pick) => {
                                const game = day.games.find((item) => item.gamePk === pick.gamePk);
                                if (!game) return null;
                                const away = teams[game.away.id];
                                const home = teams[game.home.id];
                                const pickedHome = pick.teamId === game.home.id;
                                return (
                                    <li key={pick.gamePk} className="flex flex-col items-center gap-1 rounded-xl bg-surface p-1.5">
                                        <span className="grid h-6 w-full grid-cols-2 overflow-hidden rounded-full text-[10px] font-extrabold text-white">
                                            {[away, home].map((team, side) => (
                                                <span key={side} className={`flex items-center justify-center gap-0.5 ${(side === 1) === pickedHome ? '' : 'opacity-60'}`} style={{ background: team?.color ?? '#64748b' }}>
                                                    {(side === 1) === pickedHome && (pick.result === 'win' ? <Check className="h-3 w-3" aria-hidden="true" /> : pick.result === 'loss' ? <X className="h-3 w-3" aria-hidden="true" /> : null)}
                                                    {team?.abbrev}
                                                </span>
                                            ))}
                                        </span>
                                        <span className="flex items-baseline gap-1">
                                            <Num className="text-base">{`${game.away.score ?? 0}-${game.home.score ?? 0}`}</Num>
                                            <span className={`text-[11px] font-extrabold ${pick.result === 'win' ? 'text-[rgb(var(--pro-up))]' : pick.result === 'loss' ? 'text-[rgb(var(--pro-down))]' : 'text-muted'}`}>{pick.result === 'win' ? `+${RULES.pick}` : pick.result === 'loss' ? '0' : '…'}</span>
                                        </span>
                                        <span className="sr-only">
                                            {t('pro.fanaticos.days.pickLabel', { away: away?.abbrev, home: home?.abbrev, score: `${game.away.score ?? 0}-${game.home.score ?? 0}`, team: teams[pick.teamId]?.abbrev, result: pick.result === 'win' ? t('pro.fanaticos.days.hit') : pick.result === 'loss' ? t('pro.fanaticos.days.miss') : t('pro.fanaticos.days.pending') })}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                    <ul className="flex flex-col divide-y divide-line/10">
                        {ordered.map((item) => {
                            const team = teams[item.teamId];
                            const parts = scoring ? pointParts({ role: item.role, line: item.line }, scoring) : [];
                            const line = item.line ? (item.role === 'P' ? `${item.line.ip} IP` : `${item.line.h}-${item.line.ab}`) : '';
                            return (
                                <li key={item.id} className="flex gap-2.5 py-2.5">
                                    <PlayerPhoto personId={item.id} name={item.name} size={36} team={team ?? null} />
                                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                                        <span className="flex items-center gap-1.5 text-[13px]">
                                            <b className="truncate">{surname(item.name)}</b>
                                            {item.captain && <Crown className="h-3.5 w-3.5 shrink-0 text-[rgb(var(--gold))]" aria-label={t('fantasy.captain')} />}
                                            <span className="truncate text-xs text-muted">
                                                {team?.abbrev}
                                                {line ? ` · ${line}` : ''}
                                            </span>
                                        </span>
                                        <PartChips
                                            parts={parts}
                                            variant="plus"
                                            extra={
                                                item.captain ? (
                                                    <li className="inline-flex h-[22px] items-center rounded-full bg-[rgb(var(--gold)/0.16)] px-2 text-[10px] font-bold text-[rgb(var(--gold))]">
                                                        {fmtPts(item.points)} ×{RULES.captain}
                                                    </li>
                                                ) : undefined
                                            }
                                        />
                                    </div>
                                    <Num className={`shrink-0 text-xl ${item.captain ? 'text-[rgb(var(--gold))]' : ''} ${item.score < 0 ? 'text-[rgb(var(--pro-down))]' : ''}`}>{fmtPts(item.score)}</Num>
                                </li>
                            );
                        })}
                    </ul>
                    {day.hidden > 0 && <p className="m-0 text-[11px] text-muted">{t('pro.fanaticos.days.hidden', { count: day.hidden })}</p>}
                </div>
            )}
        </li>
    );
};
