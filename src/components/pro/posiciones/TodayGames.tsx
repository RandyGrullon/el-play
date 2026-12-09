import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { CalendarGame } from '../../../types/pro-liga';
import { formatTime } from '../../../lib/format';
import { shortVenue } from '../../../lib/pro/posiciones';
import { TeamLogo } from '../../ui/TeamLogo';
import { Enter, LiveDot, teamInk } from '../kit';
import type { RaceTeam } from './RaceChart';

interface TodayGamesProps {
    games: CalendarGame[];
    teams: Record<number, RaceTeam>;
    /** Puesto de cada equipo en la fase */
    ranks: Record<number, number>;
    /** Cuántos pasan (el que va en ese puesto está «en el corte») */
    advance: number | null;
    timeZone: string;
}

// Mitad de la píldora de un juego con el color del equipo (la marca de la app: las tarjetas se parten en dos)
const Half: React.FC<{ team: RaceTeam; side: 'away' | 'home' }> = ({ team, side }) => (
    <span className={`flex h-11 min-w-0 flex-1 items-center justify-center gap-1 px-1.5 min-[360px]:justify-start ${side === 'away' ? 'rounded-l-full' : 'rounded-r-full'}`} style={{ backgroundColor: team.color, color: teamInk(team.color) }}>
        <span className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white min-[360px]:flex">
            <TeamLogo team={team} size={18} />
        </span>
        <span className="truncate text-[13px] font-black">{team.abbrev}</span>
    </span>
);

// «Hoy mueven la carrera»: los juegos de la próxima fecha con el puesto de cada equipo y si se juega el corte.
export const TodayGames: React.FC<TodayGamesProps> = ({ games, teams, ranks, advance, timeZone }) => {
    const { t, i18n } = useTranslation();
    return (
        <ul className="space-y-2">
            {games.map((game, index) => {
                const away = teams[game.away.id];
                const home = teams[game.home.id];
                if (!away || !home) return null;
                const awayRank = ranks[game.away.id];
                const homeRank = ranks[game.home.id];
                const atCut = advance !== null && (awayRank === advance || homeRank === advance);
                const time = game.startTimeTBD ? t('pro.posiciones.today.tbd') : formatTime(game.date, i18n.language, timeZone);
                const live = game.state === 'live';
                return (
                    <Enter as="li" key={game.gamePk} index={index}>
                        <Link
                            to={`/juego/${game.gamePk}`}
                            className="flex min-h-[52px] items-center gap-2 rounded-2xl min-[360px]:gap-3 py-1 pr-1 hover:bg-raised/60"
                            aria-label={t('pro.posiciones.today.aria', {
                                away: away.name,
                                home: home.name,
                                ranks: awayRank && homeRank ? t('pro.posiciones.today.vs', { a: awayRank, b: homeRank }) : '',
                                cut: atCut ? t('pro.posiciones.today.atCut') : '',
                                time: live ? t('pro.posiciones.today.live') : time,
                                venue: game.venue.replace(/^Estadio\s+/i, '')
                            })}
                        >
                            <span className="flex w-[128px] shrink-0 overflow-hidden rounded-full min-[360px]:w-[150px]" aria-hidden="true">
                                <Half team={away} side="away" />
                                <Half team={home} side="home" />
                            </span>
                            <span className="min-w-0 flex-1 leading-tight" aria-hidden="true">
                                {awayRank && homeRank ? <span className="block whitespace-nowrap text-xs font-extrabold tabular-nums min-[360px]:text-[13px]">{t('pro.posiciones.today.vs', { a: awayRank, b: homeRank })}</span> : null}
                                {atCut && <span className="block text-[11px] font-bold text-accent-ink">{t('pro.posiciones.today.atCut')}</span>}
                            </span>
                            <span className="shrink-0 text-right leading-tight" aria-hidden="true">
                                {live ? (
                                    <span className="flex items-center justify-end gap-1.5 text-sm font-extrabold text-[rgb(var(--pro-live))]">
                                        <LiveDot pulse />
                                        {t('pro.posiciones.today.live')}
                                    </span>
                                ) : (
                                    <span className="block whitespace-nowrap text-sm font-extrabold tabular-nums min-[360px]:text-[15px]">{time}</span>
                                )}
                                {/* Como el diseño: «Quisqueya», «Cibao», «Tetelo Vargas» (el nombre completo va en el aria-label) */}
                                <span className="ml-auto block max-w-[84px] truncate text-[11px] text-muted min-[360px]:max-w-[112px]">{shortVenue(game.venue)}</span>
                            </span>
                        </Link>
                    </Enter>
                );
            })}
        </ul>
    );
};
