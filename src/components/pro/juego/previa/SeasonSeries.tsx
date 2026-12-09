import React from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail } from '../../../../types';
import type { CalendarGame, ProPhaseId, SeasonCalendar } from '../../../../types/pro-liga';
import type { StatsTeam } from '../../../../lib/stats';
import { formatShortDate, formatTime } from '../../../../lib/format';
import { seriesBetween } from '../../../../lib/pro/liga';
import { dayText, ordinal, seasonSeries, venueByName, type PreviaVenue } from '../../../../lib/pro/previa-final';
import { TeamLogo } from '../../../ui/TeamLogo';
import { Enter, GradientCard, ProSection, TeamChip } from '../../kit';

// Serie particular de la temporada: cómo va entre los dos, una fila de mini marcadores (los jugados, hoy y el
// próximo), cuántos faltan y cómo quedó la de la temporada pasada.

interface SeasonSeriesProps {
    game: GameDetail;
    calendar: SeasonCalendar;
    previous?: SeasonCalendar;
    phase: ProPhaseId;
    venues: PreviaVenue[] | null;
    seasonLabel: string;
    previousLabel: string | null;
}

const shortVenue = (name: string) => name.replace(/^Estadio\s+/i, '');

const MiniGame: React.FC<{ item: CalendarGame; number: number; today: boolean; teams: Record<string, StatsTeam>; timeZone: string; index: number; venue: string }> = ({ item, number, today, teams, timeZone, index, venue }) => {
    const { t, i18n } = useTranslation();
    const final = item.state === 'final' && item.away.score !== null && item.home.score !== null;
    const line = (side: 'away' | 'home') => {
        const team = teams[item[side].id];
        const won = final && item[side].isWinner;
        return (
            <div className="flex items-center gap-1.5">
                {team && <TeamLogo team={team} size={20} />}
                <span className={`flex-1 text-[13px] font-extrabold ${final && !won ? 'text-muted' : ''}`}>{team?.abbrev ?? item[side].id}</span>
                <span aria-hidden={!final} className={`font-condensed text-lg font-extrabold tabular-nums ${won ? '' : 'text-muted'}`}>
                    {final ? item[side].score : '–'}
                </span>
            </div>
        );
    };
    const body = (
        <div className="flex h-full flex-col gap-2 px-3 py-2.5">
            <div className="flex items-start justify-between gap-1.5">
                <span className="min-w-0 text-[11px] font-extrabold uppercase leading-4 tracking-[0.6px] text-muted">{t('pro.previa.series.nth', { n: ordinal(number, i18n.language), num: number })}</span>
                {today && <span className="shrink-0 rounded-full bg-live px-1.5 text-[10px] font-black leading-4 tracking-[0.4px] text-[#14151a]">{t('pro.previa.series.today')}</span>}
            </div>
            {line('away')}
            {line('home')}
            <span className="flex flex-col text-[11px] leading-snug text-muted">
                <span className="first-letter:uppercase">
                    {final ? (
                        t('pro.previa.series.final', { date: formatShortDate(item.date, i18n.language, timeZone) })
                    ) : today ? (
                        t('pro.previa.series.todayAt', { time: formatTime(item.date, i18n.language, timeZone) })
                    ) : (
                        <>
                            <span className="whitespace-nowrap">{formatShortDate(item.date, i18n.language, timeZone)}</span>
                            {' · '}
                            <span className="whitespace-nowrap">{formatTime(item.date, i18n.language, timeZone)}</span>
                        </>
                    )}
                </span>
                <span className="break-words">{shortVenue(venue)}</span>
            </span>
        </div>
    );
    return (
        <Enter index={index} step={80} className="min-w-0">
            {today ? (
                <GradientCard radius="tile" innerClassName="" className="h-full">
                    {body}
                </GradientCard>
            ) : (
                <div className="h-full rounded-2xl bg-raised">{body}</div>
            )}
        </Enter>
    );
};

export const SeasonSeries: React.FC<SeasonSeriesProps> = ({ game, calendar, previous, phase, venues, seasonLabel, previousLabel }) => {
    const { t, i18n } = useTranslation();
    const a = game.away.id;
    const b = game.home.id;
    const series = seasonSeries(seriesBetween(calendar, a, b, phase), a, b, game.gamePk);
    const timeZone = calendar.timeZone;
    const leader = series.leaderId === a ? game.away : series.leaderId === b ? game.home : null;
    const wins = [series.wins[a] ?? 0, series.wins[b] ?? 0].sort((x, y) => y - x);
    const nextPlace = series.next ? venueByName(venues, series.next.venue)?.city ?? shortVenue(series.next.venue) : null;
    const nextDate = series.next ? dayText(series.next.date, i18n.language, timeZone) : null;
    const lastGame = series.later[series.later.length - 1] ?? null;
    const calendarEnd = calendar.games[calendar.games.length - 1]?.date ?? null;
    const lastSeason = previous?.headToHead[phase]?.[a]?.[b] ?? null;

    // Mini marcadores: los dos últimos jugados, el de hoy y el próximo
    const shown: { item: CalendarGame; number: number; today: boolean }[] = [];
    series.games.forEach((item, position) => {
        const isToday = item.gamePk === game.gamePk;
        const keep = isToday || item === series.next || (item.state === 'final' && series.played.indexOf(item) >= series.played.length - 2);
        if (keep) shown.push({ item, number: position + 1, today: isToday });
    });

    let sentence: string;
    if (!series.played.length && series.index === 1) sentence = t('pro.previa.series.first');
    else if (series.index) sentence = t('pro.previa.series.nthToday', { n: ordinal(series.index, i18n.language) });
    else sentence = '';
    if (series.next && nextDate) sentence += ` ${series.index === 1 && !series.played.length ? t('pro.previa.series.secondAt', { date: nextDate, place: nextPlace }) : t('pro.previa.series.nextAt', { date: nextDate, place: nextPlace })}`;

    return (
        <ProSection title={t('pro.previa.series.title')} aside={seasonLabel} headerOutside>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {leader && <TeamChip team={leader} logo="start" size="sm" />}
                <span className="font-condensed text-[34px] font-extrabold leading-none tabular-nums">{`${wins[0]}-${wins[1]}`}</span>
                <span className="text-[15px] font-extrabold tracking-[-0.3px]">{t('pro.previa.series.inSeason')}</span>
            </div>
            {sentence && <p className="mb-3 mt-1.5 text-[13px] leading-snug text-muted">{sentence.trim()}</p>}

            {shown.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                    {shown.map((entry, index) => (
                        <MiniGame
                            key={entry.item.gamePk}
                            item={entry.item}
                            number={entry.number}
                            today={entry.today}
                            teams={calendar.teams}
                            timeZone={timeZone}
                            index={index + 1}
                            venue={venueByName(venues, entry.item.venue)?.name ?? entry.item.venue}
                        />
                    ))}
                </div>
            )}

            {series.later.length > 0 && lastGame && (
                <Enter index={shown.length + 1} step={80} className="mt-2 flex flex-col gap-1 rounded-2xl border-[1.5px] border-dashed border-line/20 px-3 py-2.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.6px] text-muted">{t('pro.previa.series.more', { count: series.later.length })}</span>
                    <span className="text-[11px] leading-snug text-muted">
                        {t('pro.previa.series.moreUntil', { date: formatShortDate(lastGame.date, i18n.language, timeZone) })}
                        {calendarEnd && ` · ${t('pro.previa.series.loadedUntil', { date: formatShortDate(calendarEnd, i18n.language, timeZone) })}`}
                    </span>
                </Enter>
            )}

            {lastSeason && previousLabel && (
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/10 pt-3">
                    <span className="text-xs font-semibold text-muted">{t('pro.previa.series.lastSeason', { season: previousLabel })}</span>
                    <span className="whitespace-nowrap font-condensed text-base font-extrabold tabular-nums">
                        {lastSeason.wins === lastSeason.losses
                            ? t('pro.previa.series.lastTied', { wins: lastSeason.wins, losses: lastSeason.losses })
                            : `${lastSeason.wins > lastSeason.losses ? game.away.abbrev : game.home.abbrev} ${Math.max(lastSeason.wins, lastSeason.losses)}-${Math.min(lastSeason.wins, lastSeason.losses)}`}
                    </span>
                </div>
            )}
        </ProSection>
    );
};
