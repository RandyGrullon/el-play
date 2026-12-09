// Calendario completo de la temporada (de MLB) en una hoja: cada día con sus juegos, el resultado de los terminados
// y la hora de los que faltan. Si hay un equipo filtrado en la portada, solo sus juegos. Abre en el día de hoy.
// Si el servidor todavía no tiene el calendario PRO, sale la semana del calendario del Lite con su nota honesta.
import React, { useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { LeagueId, ScheduleGame } from '../../../types';
import type { CalendarGame } from '../../../types/pro-liga';
import type { StatsTeam } from '../../../lib/stats';
import { formatLongDate, formatTime, seasonLabel } from '../../../lib/format';
import { useProCalendar } from '../../../lib/pro/liga';
import { isPermanent, toCalendarGame } from '../../../lib/pro/portada';
import { BottomSheet } from '../../ui/BottomSheet';
import { ErrorState } from '../../ui/States';
import { TeamLogo } from '../../ui/TeamLogo';
import { ProNote } from '../kit';

// Una línea del juego: logo, nombre y carreras (si ya se jugó o se está jugando)
const TeamLine: React.FC<{ team?: StatsTeam; side: CalendarGame['away']; showScore: boolean; dim: boolean }> = ({ team, side, showScore, dim }) =>
    team ? (
        <span className="flex items-center gap-2">
            <TeamLogo team={team} size={20} />
            <span className={`flex-1 truncate text-[13px] font-bold ${dim ? 'text-muted' : ''}`}>{team.name}</span>
            {showScore && <span className="font-condensed text-base font-extrabold tabular-nums">{side.score ?? 0}</span>}
        </span>
    ) : null;

interface CalendarSheetProps {
    open: boolean;
    onClose: () => void;
    league: LeagueId;
    team: number | null;
    today: string;
    timeZone: string;
    /** Juegos del calendario del Lite (respaldo mientras el servidor no tenga el de la temporada) */
    fallback: ScheduleGame[];
}

export const CalendarSheet: React.FC<CalendarSheetProps> = ({ open, onClose, league, team, today, timeZone, fallback }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const calendar = useProCalendar(league, undefined, open);
    const missing = !calendar.data && isPermanent(calendar.error);
    const todayRef = useRef<HTMLLIElement>(null);

    // Equipos y juegos: los del calendario PRO o, si no hay, los de la semana del Lite
    const source = useMemo(() => {
        if (calendar.data) return { teams: calendar.data.teams as Record<string, StatsTeam>, games: calendar.data.games };
        const teams: Record<string, StatsTeam> = {};
        for (const game of fallback) for (const side of [game.away, game.home]) teams[side.id] = { id: side.id, abbrev: side.abbrev, name: side.name, color: side.color, logo: side.logo };
        return { teams, games: [...fallback].sort((a, b) => a.date.localeCompare(b.date)).map((game) => toCalendarGame(game, timeZone)) };
    }, [calendar.data, fallback, timeZone]);

    const days = useMemo(() => {
        const map = new Map<string, CalendarGame[]>();
        for (const game of source.games) {
            if (team !== null && game.away.id !== team && game.home.id !== team) continue;
            const day = game.day || new Date(game.date).toLocaleDateString('en-CA', { timeZone });
            map.set(day, [...(map.get(day) ?? []), game]);
        }
        return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
    }, [source, team, timeZone]);
    const anchor = days.find(([day]) => day >= today)?.[0] ?? days[days.length - 1]?.[0];

    // Abre en hoy (o en el próximo día con juegos)
    useEffect(() => {
        if (open && anchor) todayRef.current?.scrollIntoView?.({ block: 'start' });
    }, [open, anchor]);

    const teams = source.teams;
    const title = calendar.data ? t('pro.portada.calendar.title', { season: seasonLabel(calendar.data.season, league) }) : t('pro.portada.calendar.titleShort');
    const filtered = team !== null ? teams[team]?.abbrev : null;
    const pending = calendar.isPending && calendar.fetchStatus !== 'idle' && !missing;

    return (
        <BottomSheet open={open} onClose={onClose} title={title} tall>
            {filtered && <p className="mb-2 text-xs font-semibold text-muted">{t('pro.portada.calendar.filtered', { team: filtered })}</p>}
            {missing && fallback.length > 0 && (
                <ProNote tone="pending" className="mb-3">
                    {t('pro.portada.calendar.partial')}
                </ProNote>
            )}
            {pending ? (
                <div className="space-y-2" aria-hidden="true">
                    {[0, 1, 2, 3, 4].map((index) => (
                        <div key={index} className="skeleton h-14 rounded-2xl" />
                    ))}
                </div>
            ) : calendar.isError && !calendar.data && !missing ? (
                <ErrorState error={calendar.error} onRetry={() => calendar.refetch()} />
            ) : !days.length ? (
                <p className="py-6 text-center text-sm text-muted">{t('pro.portada.calendar.empty')}</p>
            ) : (
                <ol className="flex flex-col gap-4 pb-2">
                    {days.map(([day, games]) => (
                        <li key={day} ref={day === anchor ? todayRef : undefined} className="scroll-mt-2">
                            <h3 className="sticky top-0 z-[1] bg-bg py-1.5 text-[11px] font-extrabold uppercase tracking-[1.4px] text-muted">
                                {day === today ? `${t('games.today')} · ` : ''}
                                {formatLongDate(day, lang)}
                            </h3>
                            <ul className="overflow-hidden rounded-2xl bg-surface shadow-card">
                                {games.map((game, index) => {
                                    const away = teams[game.away.id];
                                    const home = teams[game.home.id];
                                    const done = game.state === 'final';
                                    const off = game.state === 'postponed' || game.state === 'cancelled';
                                    const status = off
                                        ? t(`pro.portada.calendar.${game.state}`)
                                        : game.state === 'live'
                                          ? t('pro.portada.calendar.live')
                                          : done
                                            ? t('pro.portada.calendar.final')
                                            : game.startTimeTBD
                                              ? t('pro.portada.preview.tbd')
                                              : formatTime(game.date, lang, timeZone);
                                    const score = done || game.state === 'live' ? `${away?.abbrev ?? ''} ${game.away.score ?? 0}, ${home?.abbrev ?? ''} ${game.home.score ?? 0}` : null;
                                    return (
                                        <li key={game.gamePk} className={index ? 'border-t border-line/10' : ''}>
                                            <Link
                                                to={`/juego/${game.gamePk}`}
                                                onClick={onClose}
                                                className="flex min-h-[52px] items-center gap-3 px-3.5 py-2"
                                                aria-label={[t('pro.portada.agenda.aria', { away: away?.name ?? '', home: home?.name ?? '', time: status, venue: game.venue }), score].filter(Boolean).join(' · ')}
                                            >
                                                <span className={`w-[68px] shrink-0 text-xs font-extrabold ${game.state === 'live' || off ? 'text-[rgb(var(--pro-live))]' : done ? 'text-muted' : ''}`}>{status}</span>
                                                <span className="flex min-w-0 flex-1 flex-col gap-1">
                                                    <TeamLine team={away} side={game.away} showScore={done || game.state === 'live'} dim={done && !game.away.isWinner} />
                                                    <TeamLine team={home} side={game.home} showScore={done || game.state === 'live'} dim={done && !game.home.isWinner} />
                                                </span>
                                            </Link>
                                        </li>
                                    );
                                })}
                            </ul>
                        </li>
                    ))}
                </ol>
            )}
        </BottomSheet>
    );
};
