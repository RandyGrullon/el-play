// Agenda de un día que viene: hora, los dos logos, «Toros en Estrellas» y el estadio. Cada fila abre la previa.
import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ScheduleGame, ScheduleTeam } from '../../../types';
import { formatTime } from '../../../lib/format';
import { isNotPlayed, stateName } from '../../../lib/baseball';
import { usePrefetchGame } from '../../../lib/queries';
import { teamDisplayName } from '../../../lib/teams';
import { TeamLogo } from '../../ui/TeamLogo';
import { teamShort } from './shared';

interface AgendaListProps {
    games: ScheduleGame[];
    timeZone: string;
}

export const AgendaList: React.FC<AgendaListProps> = ({ games, timeZone }) => {
    const { t, i18n } = useTranslation();
    const prefetch = usePrefetchGame();
    const lang = i18n.language;
    const short = (team: ScheduleTeam, league: string) => teamShort(team, league, lang);
    return (
        <ul className="overflow-hidden rounded-card bg-surface shadow-card">
            {games.map((game, index) => {
                const notPlayed = isNotPlayed(game.detailedState);
                const time = notPlayed ? stateName(game.detailedState, lang) : game.startTimeTBD ? t('pro.portada.preview.tbd') : formatTime(game.date, lang, timeZone);
                return (
                    <li key={game.gamePk} className={index > 0 ? 'border-t border-line/10' : ''}>
                        <Link
                            to={`/juego/${game.gamePk}`}
                            onMouseEnter={() => prefetch(game.gamePk)}
                            onFocus={() => prefetch(game.gamePk)}
                            className="flex min-h-[60px] items-center gap-3 px-4 py-2.5"
                            aria-label={t('pro.portada.agenda.aria', { away: teamDisplayName(game.away, lang), home: teamDisplayName(game.home, lang), time, venue: game.venue })}
                        >
                            <span className={`w-[68px] shrink-0 text-[13px] font-extrabold ${notPlayed ? 'text-[rgb(var(--pro-live))]' : ''}`}>{time}</span>
                            <span className="flex shrink-0 -space-x-1.5" aria-hidden="true">
                                <span className="rounded-full bg-surface p-px">
                                    <TeamLogo team={game.away} size={28} />
                                </span>
                                <span className="rounded-full bg-surface p-px">
                                    <TeamLogo team={game.home} size={28} />
                                </span>
                            </span>
                            <span className="flex min-w-0 flex-col">
                                <span className="truncate text-sm font-extrabold">
                                    {short(game.away, game.league)} <span className="font-semibold text-muted">{t('pro.portada.agenda.at')}</span> {short(game.home, game.league)}
                                </span>
                                <span className="truncate text-xs font-semibold text-muted">{game.venue}</span>
                            </span>
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
};
