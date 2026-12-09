import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import type { LeagueId } from '../../../types';
import { useSchedule } from '../../../lib/queries';
import { dayKey, formatTime, todayKey } from '../../../lib/format';
import { teamInk } from '../kit';
import { TeamLogo } from '../../ui/TeamLogo';

// «Hoy juega»: el juego de hoy del equipo del pelotero (el calendario que ya tiene la app). Si no juega hoy, no sale.
export const TodayGame: React.FC<{ league: LeagueId; teamId: number | null; onOpen: () => void }> = ({ league, teamId, onOpen }) => {
    const { t, i18n } = useTranslation();
    const schedule = useSchedule(league);
    if (!teamId || !schedule.data) return null;
    const timeZone = schedule.data.timeZone;
    const today = todayKey(timeZone);
    const game = schedule.data.games.find((item) => (item.away.id === teamId || item.home.id === teamId) && dayKey(item.date, timeZone) === today);
    if (!game) return null;
    const home = game.home.id === teamId;
    const mine = home ? game.home : game.away;
    const rival = home ? game.away : game.home;
    const status =
        game.state === 'live'
            ? t('pro.ficha.today.live', { away: game.away.abbrev, awayRuns: game.away.score ?? 0, home: game.home.abbrev, homeRuns: game.home.score ?? 0 })
            : game.state === 'final'
              ? t('pro.ficha.today.final', { away: game.away.abbrev, awayRuns: game.away.score ?? 0, home: game.home.abbrev, homeRuns: game.home.score ?? 0 })
              : game.startTimeTBD
                ? t('pro.ficha.today.tbd')
                : formatTime(game.date, i18n.language, timeZone);
    const half = (team: typeof mine, logo: 'start' | 'end') => (
        <span className={`flex h-full flex-1 items-center gap-1.5 ${logo === 'end' ? 'justify-end pl-4 pr-2' : 'pl-2 pr-4'}`} style={{ backgroundColor: team.color, color: teamInk(team.color) }}>
            {logo === 'start' && <TeamLogo team={team} size={24} />}
            <span className="hidden text-[14px] font-black min-[360px]:inline">{team.abbrev}</span>
            {logo === 'end' && <TeamLogo team={team} size={24} />}
        </span>
    );
    return (
        <Link
            to={`/juego/${game.gamePk}`}
            onClick={onOpen}
            className="flex min-h-[64px] items-center gap-3 overflow-hidden rounded-card bg-surface pr-3 shadow-card ring-1 ring-inset ring-line/[0.06]"
            aria-label={t('pro.ficha.today.aria', { team: mine.abbrev, rival: rival.abbrev, where: home ? t('pro.ficha.today.vs') : t('pro.ficha.today.at'), status, venue: game.venue })}
        >
            <span className="relative flex h-[64px] w-[112px] shrink-0 items-stretch min-[360px]:w-[176px]" aria-hidden="true">
                {half(mine, 'start')}
                {half(rival, 'end')}
                <span className="absolute left-1/2 top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#14151a] text-[11px] font-extrabold text-white">
                    {home ? t('pro.ficha.today.vs') : t('pro.ficha.today.at')}
                </span>
            </span>
            <span className="min-w-0 flex-1" aria-hidden="true">
                <span className="block text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">{game.state === 'final' ? t('pro.ficha.today.played') : t('pro.ficha.today.title')}</span>
                <span className={`block truncate text-[16px] font-extrabold ${game.state === 'live' ? 'text-[rgb(var(--pro-live))]' : ''}`}>{status}</span>
                <span className="block truncate text-[12px] text-muted">{game.venue}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
        </Link>
    );
};
