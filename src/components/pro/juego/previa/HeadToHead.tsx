import React from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail } from '../../../../types';
import type { FormGame, ProStandingRow, SplitType } from '../../../../types/pro-liga';
import {
    betterSide,
    fmtPct3,
    headToHeadRows,
    leagueRunsPerGame,
    ordinal,
    parseStreak,
    perGame,
    pythagorean,
    winPct,
    type WinLoss
} from '../../../../lib/pro/previa-final';
import { Chip, FormDots, Gauge, GrowBar, ProNote, ProSection, TeamChip, fmtSigned, readableInk, useInView } from '../../kit';
import { MirrorLine, MirrorValue, ToneChip, verdictOf } from './shared';

// Cara a cara en espejo con los colores de cada equipo: récord, posición, racha, casa y gira, diferencial,
// carreras por juego en barras desde el centro, récord pitagórico y los récords por situación de MLB.

const SPLITS: SplitType[] = ['left', 'right', 'day', 'night', 'winners'];

const record = (value: WinLoss | null | undefined) => (value ? `${value.wins}-${value.losses}` : '—');

interface HeadToHeadProps {
    game: GameDetail;
    rows: ProStandingRow[];
    seasonLabel: string;
    dayNight: 'day' | 'night' | null;
    /** Últimos 10 de cada equipo (del calendario), del más reciente al más viejo */
    form?: Record<string, FormGame[]>;
}

export const HeadToHead: React.FC<HeadToHeadProps> = ({ game, rows, seasonLabel, dayNight, form }) => {
    const { t, i18n } = useTranslation();
    const [barsRef, seen] = useInView<HTMLDivElement>();
    const away = rows.find((row) => row.team.id === game.away.id);
    const home = rows.find((row) => row.team.id === game.home.id);
    const A = game.away;
    const H = game.home;

    if (!away || !home) {
        return (
            <ProSection title={t('pro.previa.h2h.title')} aside={seasonLabel} headerOutside>
                <ProNote tone="neutral">{t('pro.previa.h2h.missing')}</ProNote>
            </ProSection>
        );
    }

    const verdict = (better: ReturnType<typeof betterSide>) => verdictOf(better, A.abbrev, H.abbrev, t('pro.previa.h2h.even'), (team) => t('pro.previa.h2h.ahead', { team }));
    const gamesOf = (row: ProStandingRow) => row.wins + row.losses;
    const pctAway = winPct(away);
    const pctHome = winPct(home);
    const recordBest = betterSide(pctAway, pctHome);
    const rankBest = betterSide(away.rank, home.rank, true);
    const diffAway = away.pro.runDiff ?? (away.runsScored != null && away.runsAllowed != null ? away.runsScored - away.runsAllowed : null);
    const diffHome = home.pro.runDiff ?? (home.runsScored != null && home.runsAllowed != null ? home.runsScored - home.runsAllowed : null);
    const diffBest = betterSide(diffAway, diffHome);
    const streakAway = parseStreak(away.streak);
    const streakHome = parseStreak(home.streak);
    const scoredAway = perGame(away.runsScored, gamesOf(away));
    const scoredHome = perGame(home.runsScored, gamesOf(home));
    const allowedAway = perGame(away.runsAllowed, gamesOf(away));
    const allowedHome = perGame(home.runsAllowed, gamesOf(home));
    const leagueAvg = leagueRunsPerGame(rows);
    const scale = Math.max(1, scoredAway ?? 0, scoredHome ?? 0, allowedAway ?? 0, allowedHome ?? 0, leagueAvg ?? 0) * 1.1;
    const pythAway = pythagorean(away.runsScored, away.runsAllowed);
    const pythHome = pythagorean(home.runsScored, home.runsAllowed);
    const minGames = Math.min(gamesOf(away), gamesOf(home));
    const homeAway = (row: ProStandingRow) => ({ home: row.home ?? row.pro.splits.home ?? null, away: row.away ?? row.pro.splits.away ?? null });
    const splits = SPLITS.filter((key) => away.pro.splits[key] || home.pro.splits[key]);
    // Filas con dato de MLB: las que no llegan (casa y gira, diferencial, carreras) no salen
    const show = headToHeadRows(
        { ...homeAway(away), diff: diffAway, scored: scoredAway, allowed: allowedAway },
        { ...homeAway(home), diff: diffHome, scored: scoredHome, allowed: allowedHome }
    );

    const streakChip = (streak: ReturnType<typeof parseStreak>) =>
        streak ? (
            <ToneChip tone={streak.type === 'W' ? 'up' : 'down'} className="font-condensed text-base">
                {`${t(`pro.previa.h2h.streak${streak.type}`)}${streak.count}`}
            </ToneChip>
        ) : (
            <span className="text-muted">—</span>
        );
    const todayPill = (team: GameDetail['away'], key: 'todayAway' | 'todayHome') => (
        <span className="whitespace-nowrap rounded-full px-1.5 py-0.5 text-[10px] font-extrabold min-[360px]:px-2" style={{ backgroundColor: team.color, color: readableInk(team.color) }}>
            {t(`pro.previa.h2h.${key}`)}
        </span>
    );

    const runsRow = (label: React.ReactNode, left: number | null, right: number | null, lowerIsBetter: boolean, index: number) => {
        const best = betterSide(left, right, lowerIsBetter);
        return (
            <div className="flex flex-col gap-2">
                <span className="text-center text-[11px] font-bold uppercase tracking-[0.6px] text-muted">{label}</span>
                <div className="grid grid-cols-[36px_minmax(0,1fr)_36px] items-center gap-2">
                    <span className={`font-condensed text-lg font-extrabold leading-none tabular-nums ${best === 'left' ? 'text-ink' : 'text-muted'}`}>{left === null ? '—' : left.toFixed(1)}</span>
                    <div className="relative grid h-3.5 grid-cols-2 items-center">
                        <GrowBar value={left === null ? 0 : left / scale} color={A.color} origin="right" index={index} seen={seen} track={false} className="h-3.5 rounded-l-full rounded-r-sm" />
                        <GrowBar value={right === null ? 0 : right / scale} color={H.color} origin="left" index={index} seen={seen} track={false} className="h-3.5 rounded-l-sm rounded-r-full" />
                        <span aria-hidden="true" className="absolute -bottom-[3px] -top-[3px] left-1/2 -ml-px w-0.5 rounded-sm bg-ink" />
                        {leagueAvg !== null && (
                            <>
                                <span aria-hidden="true" className="absolute -bottom-[3px] -top-[3px] border-l border-dashed border-muted" style={{ left: `${50 - (leagueAvg / scale) * 50}%` }} />
                                <span aria-hidden="true" className="absolute -bottom-[3px] -top-[3px] border-l border-dashed border-muted" style={{ left: `${50 + (leagueAvg / scale) * 50}%` }} />
                            </>
                        )}
                    </div>
                    <span className={`text-right font-condensed text-lg font-extrabold leading-none tabular-nums ${best === 'right' ? 'text-ink' : 'text-muted'}`}>{right === null ? '—' : right.toFixed(1)}</span>
                </div>
            </div>
        );
    };

    const pyth = (team: GameDetail['away'], value: number | null, row: ProStandingRow) => (
        <div className="flex min-w-0 items-center gap-2.5">
            <Gauge value={value ?? 0} max={1} size={64} thickness={7} color={team.color} label={t('pro.previa.h2h.pythagAria', { team: team.abbrev, value: fmtPct3(value) })}>
                <span className="font-condensed text-base font-extrabold">{fmtPct3(value)}</span>
            </Gauge>
            <div className="min-w-0">
                <p className="text-[13px] font-extrabold">{team.abbrev}</p>
                <p className="text-[11px] text-muted">{t('pro.previa.h2h.real', { pct: fmtPct3(winPct(row)) })}</p>
                {row.pro.expected && <p className="text-[11px] text-muted">{t('pro.previa.h2h.expected', { record: record(row.pro.expected) })}</p>}
            </div>
        </div>
    );

    return (
        <ProSection title={t('pro.previa.h2h.title')} aside={seasonLabel} headerOutside>
            <div className="flex items-center justify-between">
                <TeamChip team={A} logo="start" />
                <span className="text-[11px] font-extrabold tracking-[1.4px] text-muted">VS</span>
                <TeamChip team={H} logo="end" />
            </div>

            <div className="mt-3">
                <MirrorLine
                    label={t('pro.previa.h2h.record')}
                    verdict={verdict(recordBest)}
                    left={
                        <>
                            <MirrorValue best={recordBest === 'left'} color={A.color}>
                                {record(away)}
                            </MirrorValue>
                            <span className="text-[11px] font-semibold text-muted">{fmtPct3(pctAway)}</span>
                        </>
                    }
                    right={
                        <>
                            <span className="text-[11px] font-semibold text-muted">{fmtPct3(pctHome)}</span>
                            <MirrorValue best={recordBest === 'right'} color={H.color}>
                                {record(home)}
                            </MirrorValue>
                        </>
                    }
                />
                <MirrorLine
                    label={t('pro.previa.h2h.rank')}
                    verdict={verdict(rankBest)}
                    left={
                        <>
                            <MirrorValue best={rankBest === 'left'} color={A.color}>
                                {ordinal(away.rank, i18n.language)}
                            </MirrorValue>
                            <span className="whitespace-nowrap text-[11px] font-semibold text-muted">{t('pro.previa.h2h.of', { total: rows.length })}</span>
                        </>
                    }
                    right={
                        <>
                            <span className="whitespace-nowrap text-[11px] font-semibold text-muted">{t('pro.previa.h2h.of', { total: rows.length })}</span>
                            <MirrorValue best={rankBest === 'right'} color={H.color}>
                                {ordinal(home.rank, i18n.language)}
                            </MirrorValue>
                        </>
                    }
                />
                {(streakAway || streakHome) && <MirrorLine label={t('pro.previa.h2h.streak')} left={streakChip(streakAway)} right={streakChip(streakHome)} />}
                {form && (
                    <div className="border-t border-line/10 py-2">
                        <p className="text-center text-[11px] font-bold uppercase tracking-[0.6px] text-muted">{t('pro.previa.h2h.last10')}</p>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                            {[A, H].map((team) => {
                                const results = (form[team.id] ?? []).slice(0, 10).map((item) => (item.isWin ? 'W' : 'L') as 'W' | 'L');
                                const wins = results.filter((result) => result === 'W').length;
                                const label = results.length ? t('pro.previa.h2h.last10Aria', { team: team.abbrev, wins, losses: results.length - wins, count: results.length }) : t('pro.previa.form.none', { team: team.abbrev });
                                return <FormDots key={team.id} results={results} label={label} />;
                            })}
                        </div>
                    </div>
                )}
                {show.homeAway && (
                    <MirrorLine
                        className="min-h-[60px]"
                        label={t('pro.previa.h2h.homeAway')}
                        left={
                            <span className="flex flex-col items-start gap-1">
                                <span className="flex items-baseline gap-1.5 font-condensed text-xl font-extrabold leading-none tabular-nums">
                                    <span className="text-muted">{record(homeAway(away).home)}</span>
                                    <span aria-hidden="true" className="text-faint">
                                        ·
                                    </span>
                                    <span>{record(homeAway(away).away)}</span>
                                </span>
                                {todayPill(A, 'todayAway')}
                            </span>
                        }
                        right={
                            <span className="flex flex-col items-end gap-1">
                                <span className="flex items-baseline gap-1.5 font-condensed text-xl font-extrabold leading-none tabular-nums">
                                    <span>{record(homeAway(home).home)}</span>
                                    <span aria-hidden="true" className="text-faint">
                                        ·
                                    </span>
                                    <span className="text-muted">{record(homeAway(home).away)}</span>
                                </span>
                                {todayPill(H, 'todayHome')}
                            </span>
                        }
                    />
                )}
                {show.diff && (
                    <MirrorLine
                        label={t('pro.previa.h2h.diff')}
                        verdict={verdict(diffBest)}
                        left={
                            <MirrorValue best={diffBest === 'left'} color={A.color}>
                                {diffAway === null ? '—' : fmtSigned(diffAway)}
                            </MirrorValue>
                        }
                        right={
                            <MirrorValue best={diffBest === 'right'} color={H.color}>
                                {diffHome === null ? '—' : fmtSigned(diffHome)}
                            </MirrorValue>
                        }
                    />
                )}
            </div>

            {(show.scored || show.allowed) && (
                <div
                    ref={barsRef}
                    role="img"
                    aria-label={t('pro.previa.h2h.runsAria', {
                        away: A.abbrev,
                        home: H.abbrev,
                        scoredAway: scoredAway?.toFixed(1) ?? '—',
                        scoredHome: scoredHome?.toFixed(1) ?? '—',
                        allowedAway: allowedAway?.toFixed(1) ?? '—',
                        allowedHome: allowedHome?.toFixed(1) ?? '—',
                        league: leagueAvg?.toFixed(1) ?? '—'
                    })}
                    className="mt-3 flex flex-col gap-3.5 border-t border-line/10 pt-3.5"
                >
                    {show.scored && runsRow(t('pro.previa.h2h.scored'), scoredAway, scoredHome, false, 1)}
                    {show.allowed &&
                        runsRow(
                            <>
                                {t('pro.previa.h2h.allowed')}
                                <span className="font-semibold normal-case tracking-normal"> · {t('pro.previa.h2h.lowerBetter')}</span>
                            </>,
                            allowedAway,
                            allowedHome,
                            true,
                            2
                        )}
                    {leagueAvg !== null && (
                        <span className="flex items-center justify-center gap-1.5 text-[11px] text-muted">
                            <span aria-hidden="true" className="w-3 border-t border-dashed border-muted" />
                            {t('pro.previa.h2h.leagueAvg', { value: leagueAvg.toFixed(1) })}
                        </span>
                    )}
                </div>
            )}

            {(pythAway !== null || pythHome !== null) && (
                <div className="mt-4 border-t border-line/10 pt-3.5">
                    <span className="text-[11px] font-bold uppercase tracking-[0.6px] text-muted">{t('pro.previa.h2h.pythag')}</span>
                    <div className="mt-2.5 grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                        {pyth(A, pythAway, away)}
                        {pyth(H, pythHome, home)}
                    </div>
                    <p className="mt-2.5 text-xs leading-snug text-muted">
                        {t('pro.previa.h2h.pythagNote')}
                        {minGames < 10 && ` ${t('pro.previa.h2h.pythagNoise', { count: minGames })}`}
                    </p>
                </div>
            )}

            {splits.length > 0 && (
                <div className="mt-4 border-t border-line/10 pt-3.5">
                    <div className="grid grid-cols-[minmax(0,1fr)_minmax(120px,164px)_minmax(0,1fr)] items-center pb-1.5">
                        <span className="text-xs font-extrabold">{A.abbrev}</span>
                        <span className="text-center text-[11px] font-bold uppercase tracking-[0.6px] text-muted">{t('pro.previa.h2h.situations')}</span>
                        <span className="text-right text-xs font-extrabold">{H.abbrev}</span>
                    </div>
                    {splits.map((key) => {
                        const left = away.pro.splits[key] ?? null;
                        const right = home.pro.splits[key] ?? null;
                        const best = betterSide(winPct(left), winPct(right));
                        const today = (key === 'day' || key === 'night') && dayNight === key;
                        return (
                            <div key={key} className="grid min-h-10 grid-cols-[minmax(0,1fr)_minmax(120px,164px)_minmax(0,1fr)] items-center border-t border-line/10">
                                <span className={`font-condensed text-base font-extrabold tabular-nums ${best === 'left' ? 'text-ink' : 'text-muted'}`}>{record(left)}</span>
                                <span className="flex items-center justify-center gap-1.5 text-center text-xs font-semibold leading-tight text-muted">
                                    {t(`pro.previa.h2h.split.${key}`)}
                                    {today && <Chip tone="accent" className="!h-5 !px-1.5 text-[10px]">{t('pro.previa.h2h.today')}</Chip>}
                                </span>
                                <span className={`text-right font-condensed text-base font-extrabold tabular-nums ${best === 'right' ? 'text-ink' : 'text-muted'}`}>{record(right)}</span>
                            </div>
                        );
                    })}
                    <p className="mt-2 text-[11px] leading-snug text-muted">{t('pro.previa.h2h.splitsNote')}</p>
                </div>
            )}
        </ProSection>
    );
};

