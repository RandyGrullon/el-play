import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { LeagueId } from '../../../types';
import { TeamLogo } from '../../ui/TeamLogo';
import { LiveDot, ModuleHeader, Odometer, teamInk, useFlip } from '../kit';
import { inningName } from '../../../lib/baseball';
import type { DayEntry, FantasyDay } from '../../../lib/fantasy';
import { dayRanking, useDayRivals } from '../../../lib/pro/fantasy';
import { fanLabel } from '../../fantasy/FanProfile';
import { MoveMark, Num, fmtPts, ordinal } from './bits';

interface LiveNowProps {
    league: LeagueId;
    day: FantasyDay;
    entry: DayEntry;
    userId: string;
}

// En vivo: el marcador de cada juego donde tienes peloteros (se relee cada 20 s con el día) y tu puesto en la tabla
// del día con el de arriba, con flechas cuando cambia entre lecturas.
export const LiveNow: React.FC<LiveNowProps> = ({ league, day, entry, userId }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const mine = new Set(entry.lineup.map((id) => day.players.find((player) => player.id === id)?.gamePk).filter(Boolean));
    const live = day.games.filter((game) => game.state === 'live' && mine.has(game.gamePk));
    const started = day.games.some((game) => game.state !== 'preview');
    const rivals = useDayRivals(league, day.date, undefined, live.length > 0, started && entry.lineup.length > 0);
    const rows = useMemo(() => (rivals.data ? dayRanking(day, rivals.data) : []), [day, rivals.data]);
    const index = rows.findIndex((row) => row.userId === userId);
    const shown = index < 0 ? [] : index === 0 ? rows.slice(0, 2) : rows.slice(index - 1, index + 1);
    // Flechas: lo que cambió el puesto desde la lectura anterior (no al montar)
    const previous = useRef(new Map<string, number>());
    const [moves, setMoves] = useState(new Map<string, number>());
    useEffect(() => {
        if (!rows.length) return;
        const next = new Map<string, number>();
        for (const row of rows) {
            const before = previous.current.get(row.userId);
            if (before !== undefined && before !== row.rank) next.set(row.userId, before - row.rank);
        }
        if (previous.current.size) setMoves(next);
        previous.current = new Map(rows.map((row) => [row.userId, row.rank]));
    }, [rows]);
    const flip = useFlip<HTMLLIElement>(shown.map((row) => row.userId).join());

    if (!live.length && !(started && shown.length)) return null;

    return (
        <section aria-labelledby="fantasy-pro-live" className="flex flex-col gap-3 rounded-card bg-surface p-3.5 shadow-card">
            <div className="flex items-center gap-2">
                {live.length > 0 && <LiveDot tone="live" pulse />}
                <ModuleHeader id="fantasy-pro-live" title={live.length ? t('pro.fantasy.live.title') : t('pro.fantasy.live.titleDay')} aside={live.length ? t('pro.fantasy.live.every') : undefined} className="flex-1" />
            </div>
            {live.map((game) => (
                <div key={game.gamePk} role="img" aria-label={t('pro.fantasy.live.scoreLabel', { away: game.away.name, awayRuns: game.away.score ?? 0, home: game.home.name, homeRuns: game.home.score ?? 0, inning: inningName(game.live ? { n: game.live.inning, isTop: game.live.isTop, state: game.live.inningState } : null, lang) })} className="flex flex-col gap-1.5">
                    <div className="grid h-12 grid-cols-2 overflow-hidden rounded-2xl">
                        {(['away', 'home'] as const).map((side) => {
                            const team = game[side];
                            const ink = teamInk(team.color);
                            return (
                                <div key={side} className={`flex items-center gap-2 px-3 ${side === 'home' ? 'flex-row-reverse' : ''}`} style={{ backgroundColor: team.color, color: ink }}>
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white">
                                        <TeamLogo team={team} size={22} />
                                    </span>
                                    <span className="text-sm font-extrabold">{team.abbrev}</span>
                                    <Odometer value={team.score ?? 0} className={`font-condensed text-[28px] font-extrabold leading-none ${side === 'home' ? 'mr-auto' : 'ml-auto'}`} />
                                </div>
                            );
                        })}
                    </div>
                    <span className="text-center text-[11px] font-bold text-muted">
                        {t('pro.fantasy.live.status', { away: game.away.abbrev, home: game.home.abbrev, inning: inningName(game.live ? { n: game.live.inning, isTop: game.live.isTop, state: game.live.inningState } : null, lang), count: game.live?.outs ?? 0 })}
                    </span>
                </div>
            ))}
            {shown.length > 0 && (
                <div className="flex flex-col gap-1.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-[1.4px] text-muted">{t('pro.fantasy.live.dayRank')}</span>
                    <ol className="flex flex-col gap-1">
                        {shown.map((row) => {
                            const own = row.userId === userId;
                            return (
                                <li
                                    key={row.userId}
                                    ref={flip(row.userId)}
                                    className={`grid h-10 grid-cols-[44px_22px_minmax(0,1fr)_60px] items-center gap-1.5 rounded-2xl px-2.5 ${own ? 'bg-accent/[0.12] shadow-[inset_3px_0_0_rgb(var(--pro-grad-2))]' : 'bg-raised'}`}
                                >
                                    <span className="text-xs font-bold tabular-nums">{ordinal(row.rank, lang)}</span>
                                    <MoveMark move={moves.get(row.userId) ?? 0} />
                                    <span className={`truncate text-[13px] ${own ? 'font-extrabold' : 'font-semibold'}`}>{fanLabel(t, row.name, own)}</span>
                                    <Num className="text-right text-base">{fmtPts(row.points)}</Num>
                                </li>
                            );
                        })}
                    </ol>
                </div>
            )}
        </section>
    );
};
