import React from 'react';
import { useTranslation } from 'react-i18next';
import { Cloud, Hourglass, MapPin, Play, ShieldCheck, Timer, Users, Wind } from 'lucide-react';
import type { GameDetail } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import type { SeasonCalendar } from '../../../../types/pro-liga';
import { formatShortDate, formatTime } from '../../../../lib/format';
import { seriesBetween } from '../../../../lib/pro/liga';
import { clock, seasonSeries, skyKey, toKmh, windKind } from '../../../../lib/pro/previa-final';
import { TeamLogo } from '../../../ui/TeamLogo';
import { GradientCard, shortName, toCelsius } from '../../kit';

// Cabecera del final (debajo del marcador): chapa de serie y ficha del juego con duración (contra la liga),
// primer pitcheo, demora, clima, viento, árbitros y retos ABS. Sin asistencia: en LIDOM MLB siempre manda 0.

const Fact: React.FC<{ icon: React.ReactNode; label: string; children: React.ReactNode; wide?: boolean }> = ({ icon, label, children, wide }) => (
    <div className={`min-w-0 ${wide ? 'col-span-2' : ''}`}>
        <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[1.2px] text-muted">
            {icon}
            {label}
        </p>
        <p className="mt-0.5 text-xs font-bold leading-snug">{children}</p>
    </div>
);

const OFFICIAL_KEYS: Record<string, string> = { 'Home Plate': 'hp', 'First Base': '1b', 'Second Base': '2b', 'Third Base': '3b' };

export const GameFacts: React.FC<{ game: GameDetail; pro?: GamePro; calendar?: SeasonCalendar }> = ({ game, pro, calendar }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const icon = 'h-3 w-3 shrink-0';

    // Serie: la de la postemporada si es al mejor de N; si no, la particular de la temporada
    const playoff = pro?.schedule?.series ?? game.series ?? null;
    const isPlayoff = !!playoff && !!playoff.total && playoff.total > 1;
    const phase = game.league === 'lidom' ? (game.gameType === 'L' ? 'roundRobin' : game.gameType === 'W' ? 'final' : 'regular') : undefined;
    const season = calendar ? seasonSeries(seriesBetween(calendar, game.away.id, game.home.id, phase), game.away.id, game.home.id, game.gamePk) : null;
    const leaderId = isPlayoff ? playoff!.leaderId : season?.leaderId ?? null;
    const leader = leaderId === game.away.id ? game.away : leaderId === game.home.id ? game.home : null;
    const other = leader ? (leader === game.away ? game.home : game.away) : null;
    const wins = isPlayoff ? [playoff!.wins, playoff!.losses] : season ? [season.wins[leader?.id ?? game.away.id] ?? 0, season.wins[other?.id ?? game.home.id] ?? 0] : null;
    const next = season?.next ?? null;
    let seriesLine: string | null = null;
    if (wins && leader && other) seriesLine = `${leader.abbrev} ${wins[0]}-${wins[1]} ${other.abbrev}`;
    else if (wins) seriesLine = t('pro.final.facts.tied', { wins: wins[0], losses: wins[1] });
    let seriesSub: string | null = null;
    if (isPlayoff && leader) seriesSub = playoff!.over ? t('pro.kit.game.seriesWon', { team: leader.abbrev, wins: playoff!.wins, losses: playoff!.losses }) : t('pro.kit.game.seriesLead', { team: leader.abbrev, wins: playoff!.wins, losses: playoff!.losses });
    else if (season && leader && season.played.length === 1) seriesSub = t('pro.final.facts.firstWin', { team: leader.abbrev });
    else if (season && season.played.length) seriesSub = t('pro.final.facts.played', { count: season.played.length });

    // Ficha
    const info = pro?.game;
    const weather = info?.weather ?? null;
    const celsius = weather?.tempC ?? toCelsius(game.weather?.temp);
    const sky = skyKey(weather?.condition ?? game.weather?.condition);
    const wind = weather?.wind ?? null;
    const kind = windKind(wind?.text);
    const kmh = toKmh(wind?.mph);
    const windText = kind.kind ? t(`pro.previa.park.wind.${kind.kind}`, { field: kind.field ? t(`pro.previa.park.field.${kind.field}`) : '' }) : wind?.text;
    const duration = clock(info?.durationMin);
    const leaguePace = pro?.leaguePace?.minutesPerGame && pro.leaguePace.games > 0 ? clock(pro.leaguePace.minutesPerGame) : null;
    const delay = info?.delayMin ? clock(info.delayMin) : null;
    const officials = (info?.officials ?? []).filter((official) => OFFICIAL_KEYS[official.type]);
    const plate = officials.find((official) => official.type === 'Home Plate');
    const abs = pro?.abs;

    return (
        <div className="flex flex-col gap-2.5">
            {seriesLine && (
                <GradientCard radius="tile" innerClassName="flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-3">
                    <span className="flex shrink-0 items-center">
                        <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-white">
                            <TeamLogo team={game.away} size={24} />
                        </span>
                        <span className="-ml-2 flex h-[30px] w-[30px] items-center justify-center rounded-full bg-white ring-2 ring-surface">
                            <TeamLogo team={game.home} size={24} />
                        </span>
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-[10px] font-extrabold uppercase tracking-[1.2px] text-muted">{isPlayoff ? playoff!.name || t('pro.final.facts.series') : t('pro.previa.series.title')}</p>
                        <p className="mt-0.5 whitespace-nowrap text-[15px] font-extrabold tracking-[-0.3px]">{seriesLine}</p>
                        {seriesSub && <p className="truncate text-[11px] font-semibold text-muted">{seriesSub}</p>}
                    </div>
                    {next && (
                        <div className="flex basis-full items-baseline justify-between gap-2 border-t border-line/10 pt-2 min-[360px]:block min-[360px]:basis-auto min-[360px]:border-0 min-[360px]:pt-0 min-[360px]:text-right">
                            <p className="text-[10px] font-extrabold uppercase tracking-[1.2px] text-muted">{t('pro.final.facts.next')}</p>
                            <p className="mt-0.5 whitespace-nowrap text-xs font-bold first-letter:uppercase">{`${formatShortDate(next.date, lang, calendar?.timeZone)} · ${formatTime(next.date, lang, calendar?.timeZone)}`}</p>
                        </div>
                    )}
                </GradientCard>
            )}

            <div role="group" aria-label={t('pro.kit.game.info')} className="grid grid-cols-3 gap-x-2.5 gap-y-2 rounded-2xl bg-raised px-3 py-2.5">
                <Fact icon={<MapPin className={icon} aria-hidden="true" />} label={t('pro.final.facts.venue')} wide>
                    {info?.venue.name ?? game.venue}
                </Fact>
                <Fact icon={<Cloud className={icon} aria-hidden="true" />} label={t('pro.final.facts.weather')}>
                    {celsius !== null && celsius !== undefined ? `${celsius} °C` : '—'}
                    {sky && <span className="font-semibold text-muted"> {t(`pro.previa.park.sky.${sky}`).toLowerCase()}</span>}
                </Fact>
                {duration && (
                    <Fact icon={<Timer className={icon} aria-hidden="true" />} label={t('pro.final.facts.duration')}>
                        {duration}
                        {leaguePace && <span className="font-semibold text-muted"> {t('pro.final.facts.league', { time: leaguePace })}</span>}
                    </Fact>
                )}
                {info?.firstPitch && (
                    <Fact icon={<Play className={icon} aria-hidden="true" />} label={t('pro.final.facts.firstPitch')}>
                        {formatTime(info.firstPitch, lang)}
                    </Fact>
                )}
                {delay && (
                    <Fact icon={<Hourglass className={icon} aria-hidden="true" />} label={t('pro.final.facts.delay')}>
                        {delay}
                    </Fact>
                )}
                {wind && (
                    <Fact icon={<Wind className={icon} aria-hidden="true" />} label={t('pro.final.facts.wind')} wide>
                        {kmh !== null ? `${kmh} km/h` : ''}
                        {windText ? ` ${windText}` : ''}
                    </Fact>
                )}
                {abs && (
                    <Fact icon={<ShieldCheck className={icon} aria-hidden="true" />} label={t('pro.final.facts.abs')} wide={!wind}>
                        {t('pro.final.facts.absLine', { away: game.away.abbrev, awayOk: abs.away.ok, awayTotal: abs.away.ok + abs.away.fail, home: game.home.abbrev, homeOk: abs.home.ok, homeTotal: abs.home.ok + abs.home.fail })}
                    </Fact>
                )}
                {plate && (
                    <div className="col-span-3 min-w-0 border-t border-dashed border-line/15 pt-2">
                        <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[1.2px] text-muted">
                            <Users className={icon} aria-hidden="true" />
                            {t('pro.final.facts.umpires')}
                        </p>
                        <p className="mt-0.5 text-xs font-bold leading-snug">
                            {officials.map((official, index) => (
                                <span key={official.id}>
                                    {index > 0 && <span className="text-muted"> · </span>}
                                    <span className="font-semibold text-muted">{t(`pro.final.facts.official.${OFFICIAL_KEYS[official.type]}`)} </span>
                                    {official.type === 'Home Plate' ? official.name : shortName(official.name)}
                                </span>
                            ))}
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
};
