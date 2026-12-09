import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { History, RotateCcw, SkipForward } from 'lucide-react';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { TeamLogo } from '../../ui/TeamLogo';
import { Skeleton } from '../../ui/States';
import { ChipButton, ChipRow, Flash, Odometer, teamInk, useMotion } from '../kit';
import { useGame } from '../../../lib/queries';
import { useGamePro } from '../../../lib/pro/juego';
import { describePlay, inningName } from '../../../lib/baseball';
import { RULES, type DayEntry, type FantasyDay, type FantasyGame, type FantasyPlayer } from '../../../lib/fantasy';
import { replayParts, replaySteps, round1, surname } from '../../../lib/pro/fantasy';
import { FloatChip, Num, PartChips, fmtPts, fmtSignedPts } from './bits';
import { shortDayName } from './TablePro';

interface ReplayYesterdayProps {
    /** El día anterior, ya terminado */
    day: FantasyDay;
    /** Tu equipo de ese día */
    entry: DayEntry;
}

// «Repetición de ayer»: mientras no hay juegos en vivo, tus peloteros de ayer jugada a jugada con las jugadas reales
// del juego (los puntos de cada paso salen con la misma regla del box y terminan igual). Así se verá en vivo.
export const ReplayYesterday: React.FC<ReplayYesterdayProps> = ({ day, entry }) => {
    const { t, i18n } = useTranslation();
    const mine = entry.lineup.map((id) => day.players.find((player) => player.id === id)).filter((player): player is FantasyPlayer => !!player && player.played);
    // Juegos donde jugó alguno de los tuyos (primero el que tiene más)
    const games = day.games
        .filter((game) => game.state === 'final' && mine.some((player) => player.gamePk === game.gamePk))
        .sort((a, b) => mine.filter((p) => p.gamePk === b.gamePk).length - mine.filter((p) => p.gamePk === a.gamePk).length || Date.parse(a.date) - Date.parse(b.date));
    const [gamePk, setGamePk] = useState<number | null>(null);
    const game = games.find((item) => item.gamePk === gamePk) ?? games[0];
    if (!game) return null;
    return (
        <section aria-labelledby="fantasy-pro-replay" className="flex flex-col gap-3 rounded-card bg-surface p-3.5 shadow-card">
            <div className="flex flex-col gap-1">
                <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[1.4px] text-muted">
                    <History className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('pro.fantasy.replay.eyebrow')}
                </span>
                <h3 id="fantasy-pro-replay" className="m-0 text-[17px] font-extrabold tracking-[-0.3px]">
                    {t('pro.fantasy.replay.title')}
                </h3>
                <p className="m-0 text-xs leading-[1.45] text-muted">{t('pro.fantasy.replay.lead', { day: shortDayName(day.date, i18n.language) })}</p>
            </div>
            {games.length > 1 && (
                <ChipRow label={t('pro.fantasy.replay.games')} bleed={false}>
                    {games.map((item) => (
                        <ChipButton key={item.gamePk} active={item.gamePk === game.gamePk} onClick={() => setGamePk(item.gamePk)} className="px-3 text-xs">
                            {item.away.abbrev} {t('pro.fantasy.replay.at')} {item.home.abbrev}
                        </ChipButton>
                    ))}
                </ChipRow>
            )}
            <ReplayGame key={game.gamePk} day={day} game={game} entry={entry} players={mine.filter((player) => player.gamePk === game.gamePk)} />
        </section>
    );
};

const ReplayGame: React.FC<{ day: FantasyDay; game: FantasyGame; entry: DayEntry; players: FantasyPlayer[] }> = ({ day, game, entry, players }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const motion = useMotion();
    const detail = useGame(String(game.gamePk));
    const pro = useGamePro(game.gamePk);
    const ids = players.map((player) => player.id);
    const steps = useMemo(
        () => (detail.data && pro.data ? replaySteps(detail.data.atBats, pro.data.plays, detail.data.decisions, day.scoring, ids) : []),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [detail.data, pro.data, day.scoring, ids.join()]
    );
    const [index, setIndex] = useState(-1);
    if (detail.isPending || pro.isPending) return <Skeleton className="h-[260px] rounded-2xl" />;
    if (!steps.length) return <p className="m-0 text-sm text-muted">{t('pro.fantasy.replay.none')}</p>;
    const step = index >= 0 ? steps[index] : null;
    const atBat = step?.atBat;
    const done = index >= steps.length - 1;
    const score = { away: atBat?.away ?? 0, home: atBat?.home ?? 0 };
    const inning = atBat ? inningName({ n: atBat.inning, isTop: atBat.top }, lang) : null;
    const total = (id: number) => {
        const base = step?.totals[id] ?? 0;
        return entry.captain === id ? round1(base * RULES.captain) : base;
    };
    const announce = step?.changes.map((change) => {
        const player = players.find((item) => item.id === change.id);
        return `${player ? surname(player.name) : ''} ${fmtSignedPts(change.pts)}`;
    });

    return (
        <div className="flex flex-col gap-3">
            <div role="img" aria-label={t('pro.fantasy.live.scoreLabel', { away: game.away.name, awayRuns: score.away, home: game.home.name, homeRuns: score.home, inning: inning ?? t('pro.fantasy.replay.before') })} className="flex flex-col gap-1.5">
                <div className="grid h-12 grid-cols-2 overflow-hidden rounded-2xl">
                    {(['away', 'home'] as const).map((side) => {
                        const team = game[side];
                        return (
                            <div key={side} className={`flex items-center gap-2 px-3 ${side === 'home' ? 'flex-row-reverse' : ''}`} style={{ backgroundColor: team.color, color: teamInk(team.color) }}>
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white">
                                    <TeamLogo team={team} size={22} />
                                </span>
                                <span className="text-sm font-extrabold">{team.abbrev}</span>
                                <Odometer value={score[side]} className={`font-condensed text-[28px] font-extrabold leading-none ${side === 'home' ? 'mr-auto' : 'ml-auto'}`} />
                            </div>
                        );
                    })}
                </div>
                <span className="text-center text-[11px] font-bold text-muted">
                    {atBat ? t('pro.fantasy.live.status', { away: game.away.abbrev, home: game.home.abbrev, inning, count: atBat.outs ?? 0 }) : t('pro.fantasy.replay.before')}
                </span>
            </div>
            {atBat && !step?.final && <p className="m-0 rounded-2xl bg-raised px-3 py-2 text-xs leading-snug">{describePlay(atBat.desc, lang)}</p>}
            {step?.final && <p className="m-0 rounded-2xl bg-raised px-3 py-2 text-xs leading-snug">{t('pro.fantasy.replay.decisions')}</p>}
            <div className="grid grid-cols-2 gap-2.5 pt-3">
                {players.map((player) => {
                    const team = day.teams[player.teamId];
                    const color = team?.color ?? '#64748b';
                    const batting = atBat?.batter.id === player.id && !step?.final;
                    const pitching = atBat?.pitcher.id === player.id && !step?.final;
                    const change = step?.changes.find((item) => item.id === player.id);
                    const points = total(player.id);
                    const parts = replayParts(step?.parts[player.id], player.role, day.scoring);
                    return (
                        <article key={player.id} aria-label={player.name} className="relative flex flex-col rounded-2xl bg-raised">
                            {change && <FloatChip key={`${index}-${player.id}`} value={change.pts} text={`${fmtSignedPts(entry.captain === player.id ? change.pts * RULES.captain : change.pts)} ${change.keys.map((key) => t(`pro.fantasy.parts.${key}`)).join(' · ')} ${surname(player.name)}`} className="-top-3 right-2" />}
                            <div className="overflow-hidden rounded-t-2xl">
                                <div className="relative flex h-7 items-center px-2.5 text-[11px] font-extrabold tracking-[0.6px]" style={{ backgroundColor: color, color: teamInk(color) }}>
                                    {batting && motion.animate && <span aria-hidden="true" className="pro-anim-pulse pointer-events-none absolute inset-0 shadow-[inset_0_0_0_2px_currentColor]" />}
                                    <span className="relative truncate">{batting ? t('pro.fantasy.replay.batting') : pitching ? t('pro.fantasy.card.pitching') : player.role === 'P' ? t('pro.fantasy.replay.bench') : t('pro.fantasy.replay.waiting')}</span>
                                </div>
                            </div>
                            <div className="flex items-center gap-2.5 px-2.5 pt-2.5">
                                <PlayerPhoto personId={player.id} name={player.name} size={44} team={team ? { id: team.id, logo: team.logo, color: team.color } : null} className="hidden min-[360px]:inline-block" />
                                <PlayerPhoto personId={player.id} name={player.name} size={36} className="min-[360px]:hidden" />
                                <span className="flex min-w-0 flex-col gap-0.5">
                                    <span className="text-[12px] font-bold leading-[1.15] [hyphens:auto] [overflow-wrap:break-word] min-[360px]:text-[13px]">{player.name}</span>
                                    <span className="text-[11px] font-semibold text-muted">
                                        {player.role === 'P' ? t('pro.fantasy.card.posP') : player.pos} · {team?.abbrev}
                                    </span>
                                </span>
                            </div>
                            <div className="flex items-baseline gap-1.5 px-2.5 pt-2">
                                <Flash value={points} tone={change && change.pts < 0 ? 'down' : 'up'} className="px-0.5">
                                    <Num className="text-[28px]">{fmtPts(points)}</Num>
                                </Flash>
                                <span className="text-[10px] font-extrabold tracking-[0.8px] text-muted">{t('pro.fantasy.card.pts')}</span>
                                {entry.captain === player.id && <span className="text-[10px] font-extrabold text-[rgb(var(--pro-warn))]">×{RULES.captain}</span>}
                            </div>
                            <div className="min-h-[22px] px-2.5 pb-3 pt-2">
                                {parts.length ? <PartChips parts={parts} /> : <span className="inline-flex h-[22px] items-center rounded-full bg-surface px-2 text-[10px] font-bold text-muted">{t('pro.fantasy.card.noPoints')}</span>}
                            </div>
                        </article>
                    );
                })}
            </div>
            <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-muted">{index >= 0 ? t('pro.fantasy.replay.progress', { n: index + 1, count: steps.length }) : t('pro.fantasy.replay.ready', { count: steps.length })}</span>
                <button
                    type="button"
                    onClick={() => setIndex((value) => (done ? -1 : value + 1))}
                    className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-ink px-4 text-xs font-bold text-bg"
                >
                    {done ? <RotateCcw className="h-4 w-4" aria-hidden="true" /> : <SkipForward className="h-4 w-4" aria-hidden="true" />}
                    {done ? t('pro.fantasy.replay.again') : t('pro.fantasy.replay.next')}
                </button>
            </div>
            <p className="sr-only" aria-live="polite">
                {announce?.length ? announce.join(', ') : ''}
            </p>
        </div>
    );
};
