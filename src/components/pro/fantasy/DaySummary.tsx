import React, { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCheck, ChevronRight, Clock, CloudOff, ShieldCheck, UploadCloud } from 'lucide-react';
import { CountUp, Gauge, GradientCard, useNow } from '../kit';
import { formatTime } from '../../../lib/format';
import { RULES, gameStarted, type DayEntry, type FantasyDay } from '../../../lib/fantasy';
import { lockGroups, nextGame, surname, topPercent, type Projection, type SaveStatus } from '../../../lib/pro/fantasy';
import { Num, fmtPts, ordinal, type T } from './bits';

export interface RankInfo {
    rank: number;
    total: number;
    toLeader: number;
}

export interface PrevInfo {
    label: string;
    total: number;
    team: number;
    picks: number;
}

interface DaySummaryProps {
    day: FantasyDay;
    entry: DayEntry;
    /** «hoy» o «vie 16» */
    dayName: string;
    team: number;
    picks: number;
    projection: Projection;
    rank: RankInfo | null;
    rankPending: boolean;
    prev: PrevInfo | null;
    season: { points: number; days: number };
    saveStatus: SaveStatus;
    onOpenSeason: () => void;
}

/** «A esa hora se cierran Núñez y Mejía. Celestino, a las 6:00; Tapia, Lester y Lake, a las 7:30.» */
const lockText = (day: FantasyDay, entry: DayEntry, firstAt: number, lang: string, t: T, now: number) => {
    const groups = lockGroups(day, entry, now);
    if (!entry.lineup.length) return t('pro.fantasy.summary.lockEmpty');
    if (!groups.length) return null;
    const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} ${t('pro.fantasy.and')} ${names[names.length - 1]}` : names[0]);
    const first = groups.filter((group) => group.at === firstAt);
    const rest = groups.filter((group) => group.at !== firstAt);
    const parts: string[] = [];
    if (first.length) parts.push(t('pro.fantasy.summary.lockFirst', { count: first.flatMap((g) => g.players).length, names: list(first.flatMap((g) => g.players).map((p) => surname(p.name))) }));
    if (rest.length) {
        const later = rest.map((group) => t('pro.fantasy.summary.lockAt', { names: list(group.players.map((p) => surname(p.name))), time: formatTime(new Date(group.at).toISOString(), lang) }));
        const text = later.join('; ');
        // «7:30 p. m.» ya termina en punto
        parts.push(text.endsWith('.') ? text : `${text}.`);
    }
    return parts.join(' ');
};

// En 320 px el anillo se achica para que quepan los dos tiles al lado
const NARROW = '(max-width: 359px)';
const useNarrow = () =>
    useSyncExternalStore(
        (callback) => {
            const list = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(NARROW) : null;
            list?.addEventListener?.('change', callback);
            return () => list?.removeEventListener?.('change', callback);
        },
        () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(NARROW).matches : false),
        () => false
    );

const SAVE: Record<Exclude<SaveStatus, 'empty' | 'closed'>, { Icon: typeof CheckCheck; tone: string; key: string }> = {
    saved: { Icon: CheckCheck, tone: 'text-[rgb(var(--pro-up))]', key: 'saved' },
    saving: { Icon: UploadCloud, tone: 'text-muted', key: 'saving' },
    pending: { Icon: UploadCloud, tone: 'text-[rgb(var(--pro-warn))]', key: 'pending' },
    offline: { Icon: CloudOff, tone: 'text-[rgb(var(--pro-warn))]', key: 'offline' }
};

// «Tu día»: anillo real contra proyectado, puesto en la tabla de la temporada, el día anterior, la cuenta regresiva
// al primer cierre y si lo de este teléfono ya está en la cuenta.
export const DaySummary: React.FC<DaySummaryProps> = ({ day, entry, dayName, team, picks, projection, rank, rankPending, prev, season, saveStatus, onOpenSeason }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const now = useNow(30000);
    const players = entry.lineup.map((id) => day.players.find((player) => player.id === id)).filter(Boolean);
    const missing = RULES.batters + RULES.pitchers - players.length;
    const next = nextGame(day, now);
    const until = next ? Math.max(0, Date.parse(next.date) - now) : 0;
    const hours = Math.floor(until / 3600000);
    const minutes = Math.floor((until % 3600000) / 60000);
    const top = rank ? topPercent(rank.rank, rank.total) : null;
    const save = saveStatus !== 'empty' && saveStatus !== 'closed' ? SAVE[saveStatus] : null;
    const id = 'fantasy-pro-summary';
    const real = Math.round((team + picks) * 10) / 10;
    const narrow = useNarrow();

    return (
        <GradientCard role="region" aria-labelledby={id} className="shadow-float" innerClassName="flex flex-col gap-3.5 p-4">
            <div className="flex items-center justify-between gap-2">
                <h2 id={id} className="m-0 truncate text-[11px] font-extrabold uppercase tracking-[1.4px] text-muted">
                    {t('pro.fantasy.summary.title', { day: dayName })}
                </h2>
                {players.length > 0 &&
                    (missing <= 0 ? (
                        <span className="inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[rgb(var(--pro-up)/0.14)] px-2 text-[11px] font-bold text-[rgb(var(--pro-up))]">
                            <ShieldCheck className="h-[13px] w-[13px]" aria-hidden="true" />
                            {t('pro.fantasy.summary.complete')}
                        </span>
                    ) : (
                        <span className="inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full bg-[rgb(var(--pro-warn)/0.14)] px-2 text-[11px] font-bold text-[rgb(var(--pro-warn))]">
                            {t('pro.fantasy.summary.missing', { count: missing })}
                        </span>
                    ))}
            </div>

            <div className="flex items-center gap-3 min-[360px]:gap-3.5">
                <Gauge
                    value={team}
                    max={projection.total > 0 ? projection.total : Math.max(team, 1)}
                    size={narrow ? 100 : 120}
                    thickness={narrow ? 9 : 11}
                    color="rgb(var(--pro-fantasy))"
                    label={projection.known ? t('pro.fantasy.summary.ringLabel', { real: fmtPts(team), proj: fmtPts(projection.total) }) : t('pro.fantasy.summary.ringLabelNoProj', { real: fmtPts(team) })}
                >
                    <span className="text-[10px] font-extrabold tracking-[1.2px] text-muted">{t('pro.fantasy.summary.real')}</span>
                    <Num className={`mt-0.5 ${narrow ? 'text-[30px]' : 'text-[36px]'}`}>
                        <CountUp value={team} format={(value) => fmtPts(value)} />
                    </Num>
                    {projection.known > 0 ? (
                        <span className="mt-0.5 text-[11px] font-semibold text-muted">
                            {t('pro.fantasy.summary.of')} <Num className="text-[15px] text-ink">{fmtPts(projection.total)}</Num> {t('pro.fantasy.summary.proj')}
                        </span>
                    ) : (
                        <span className="mt-0.5 max-w-[80px] text-[10px] font-semibold leading-tight text-muted">{players.length ? t('pro.fantasy.summary.noProj') : t('pro.fantasy.summary.build')}</span>
                    )}
                </Gauge>

                <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex min-w-0 flex-col gap-0.5 rounded-2xl bg-raised px-3 py-2.5">
                        <span className="text-[11px] font-extrabold uppercase leading-tight tracking-[1px] text-muted">{t('pro.fantasy.summary.rank')}</span>
                        {rank ? (
                            <>
                                <span className="flex flex-wrap items-baseline gap-x-1">
                                    <Num className="text-[28px]">{ordinal(rank.rank, lang)}</Num>
                                    <span className="text-xs text-muted">{t('pro.fantasy.summary.ofFans', { count: rank.total })}</span>
                                </span>
                                <span className="text-[11px] leading-snug text-muted">
                                    {top !== null && t('pro.fantasy.summary.top', { pct: top })}
                                    {rank.toLeader > 0 ? ` · ${t('pro.fantasy.summary.toLeader', { pts: fmtPts(rank.toLeader) })}` : ` · ${t('pro.fantasy.summary.leader')}`}
                                </span>
                            </>
                        ) : rankPending ? (
                            <span className="skeleton mt-1 h-6 w-20 rounded-full" aria-hidden="true" />
                        ) : (
                            <span className="text-xs leading-snug text-muted">{t('pro.fantasy.summary.noRank')}</span>
                        )}
                    </div>
                    <div className="flex min-w-0 flex-col gap-0.5 rounded-2xl bg-raised px-3 py-2.5">
                        {prev ? (
                            <>
                                <span className="text-[11px] font-extrabold uppercase leading-tight tracking-[1px] text-muted">{prev.label}</span>
                                <span className="flex items-baseline gap-1">
                                    <Num className="text-[28px]">
                                        <CountUp value={prev.total} format={(value) => fmtPts(value)} />
                                    </Num>
                                    <span className="text-xs text-muted">{t('pro.fantasy.pts')}</span>
                                </span>
                                <span className="text-[11px] leading-snug text-muted">{t('pro.fantasy.summary.split', { team: fmtPts(prev.team), picks: fmtPts(prev.picks) })}</span>
                            </>
                        ) : (
                            <>
                                <span className="truncate text-[11px] font-extrabold uppercase tracking-[1px] text-muted">{t('pro.fantasy.summary.season')}</span>
                                <span className="flex items-baseline gap-1">
                                    <Num className="text-[28px]">{fmtPts(season.points)}</Num>
                                    <span className="text-xs text-muted">{t('pro.fantasy.pts')}</span>
                                </span>
                                <span className="text-[11px] leading-snug text-muted">{t('pro.fantasy.summary.seasonDays', { count: season.days })}</span>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {picks > 0 && <p className="-mt-1 text-xs font-semibold text-muted">{t('pro.fantasy.summary.withPicks', { total: fmtPts(real), picks: fmtPts(picks) })}</p>}

            {next && (
                <div className="flex flex-col gap-2 rounded-2xl bg-raised px-3.5 py-3">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-col gap-0.5">
                            <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase leading-tight tracking-[1px] text-muted">
                                <Clock className="h-[13px] w-[13px] shrink-0" aria-hidden="true" />
                                <span>{day.games.some((game) => gameStarted(game, now)) ? t('pro.fantasy.summary.nextLock') : t('pro.fantasy.summary.firstLock')}</span>
                            </span>
                            <span className="text-sm font-bold leading-snug">
                                {t('pro.fantasy.summary.game', { away: next.away.abbrev, home: next.home.abbrev, time: formatTime(next.date, lang) })}
                            </span>
                        </div>
                        <span role="timer" aria-label={t('pro.fantasy.summary.countdown', { hours, minutes })} className="flex shrink-0 items-baseline gap-0.5 whitespace-nowrap">
                            {hours > 0 && (
                                <>
                                    <Num className="text-[30px]">{hours}</Num>
                                    <span className="text-[15px] font-bold text-muted">h</span>
                                </>
                            )}
                            <Num className={`text-[30px] ${hours > 0 ? 'ml-1.5' : ''}`}>{minutes}</Num>
                            <span className="text-[15px] font-bold text-muted">min</span>
                        </span>
                    </div>
                    {lockText(day, entry, Date.parse(next.date), lang, t, now) && <p className="m-0 text-[11px] leading-[1.45] text-muted">{lockText(day, entry, Date.parse(next.date), lang, t, now)}</p>}
                </div>
            )}

            <div className="flex items-center justify-between gap-2">
                {save ? (
                    <span className={`flex min-w-0 items-center gap-1.5 text-xs font-semibold ${save.tone}`} role="status">
                        <save.Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="min-w-0">{t(`pro.fantasy.save.${save.key}`)}</span>
                    </span>
                ) : (
                    <span className="text-xs text-muted">{saveStatus === 'closed' ? t('pro.fantasy.save.closed') : ''}</span>
                )}
                <button type="button" onClick={onOpenSeason} className="-mr-2 flex min-h-[44px] shrink-0 items-center gap-0.5 rounded-full px-2 text-xs font-bold text-accent-ink hover:bg-accent/10">
                    {t('pro.fantasy.season.open')}
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
            </div>
        </GradientCard>
    );
};
