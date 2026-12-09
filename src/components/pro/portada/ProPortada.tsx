// Portada de Juegos en modo PRO (diseño aprobado «pro-portada»). Orden:
// 1) fecha, «Actualizado hace…» y el título que abre la hoja de ligas; 2) pizarra de la jornada y avance de la
// temporada; 3) termómetro de la liga; 4) chips de días; 5) juegos en vivo arriba del feed; 6) por empezar (el primero
// cara a cara); 7) finales (la destacada con vaivén y jugada del juego); 8) lo mejor de la jornada; 9) calendario
// completo. Fuera de temporada, una cuenta regresiva. El Lite (GamesPage) no cambia: esto solo se monta en PRO.
import React, { Suspense, lazy, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, CalendarDays, CalendarX2, ChevronDown, Gamepad2 } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import type { Schedule, ScheduleGame, StandingRow } from '../../../types';
import { formatLongDate, seasonLabel } from '../../../lib/format';
import { scheduleInterval } from '../../../lib/polling';
import { useStandings } from '../../../lib/queries';
import { useProCalendar, useProSeason, useProStandings } from '../../../lib/pro/liga';
import { useLiveSlate } from '../../../lib/pro/juego';
import {
    bestOfDay,
    dayInfo,
    daySummary,
    featuredFinal,
    formFromSchedule,
    holdLive,
    isPermanent,
    lastGames,
    mergeLive,
    proDays,
    seasonProgress,
    shiftDay,
    splitDay,
    upcomingFromSchedule,
    upcomingGames,
    usePortadaGames,
    type HeldLive,
    type PortadaPerformer
} from '../../../lib/pro/portada';
import { isNotPlayed } from '../../../lib/baseball';
import { useLeague } from '../../../store/LeagueContext';
import { usePreferences } from '../../../store/preferences';
import { ErrorState, OfflineState, waitingForNetwork } from '../../ui/States';
import { PullToRefresh } from '../../common/PullToRefresh';
import { InstallBanner, InstallIconButton } from '../../install/InstallCard';
import { ProBadge } from '../ProBadge';
import { Enter, ModuleHeader, ProButton, UpdatedAgo } from '../kit';
import { AgendaList } from './AgendaList';
import { BestOfDay } from './BestOfDay';
import { CalendarSheet } from './CalendarSheet';
import { DayChipsPro } from './DayChipsPro';
import { FinalCardCompact, FinalCardFull } from './FinalCards';
import { LeagueSheetPro } from './LeagueSheetPro';
import { LiveCardPro } from './LiveCardPro';
import { OffSeason } from './OffSeason';
import { Pizarra } from './Pizarra';
import { PreviewCardCompact, PreviewCardFull, type RowsById } from './PreviewCards';
import { Termometro, type ThermoForm, type ThermoTeam } from './Termometro';
import { MUTED_STRONG, weekdayDay } from './shared';

// Solo se baja si el usuario quiere jugar mientras no hay juegos (el mismo del Lite)
const MiniGame = lazy(() => import('../../game/MiniGame'));
// La ficha se baja al tocar una figura de «Lo mejor de la jornada»
const PlayerSheet = lazy(() => import('../../stats/PlayerSheet').then((module) => ({ default: module.PlayerSheet })));

export interface ProPortadaProps {
    schedule: UseQueryResult<Schedule>;
    byDay: Record<string, ScheduleGame[]>;
    days: string[];
    today: string;
    /** Día elegido (hoy si no se eligió otro) */
    day: string;
    timeZone: string;
    onSelectDay: (day: string | null) => void;
    team: number | null;
    onSelectTeam: (team: number | null) => void;
}

type Row = StandingRow & { pro?: { runDiff: number | null } };

type PhaseData<R> = { type: 'lidom'; regular: R[]; roundRobin: R[]; final: R[]; activePhase: 'regular' | 'roundRobin' | 'final' } | { type: 'wbc'; pools: Record<string, R[]> } | { type: 'sdc'; teams: R[] };

/** Filas de posiciones de la fase en juego, en su orden (sirve igual para las PRO y las del Lite) */
const phaseRows = <R extends StandingRow>(data: PhaseData<R> | undefined): R[] => {
    if (!data) return [];
    if (data.type === 'lidom') return data[data.activePhase] ?? [];
    if (data.type === 'sdc') return data.teams;
    return Object.values(data.pools)
        .flat()
        .sort((a, b) => Number(b.pct) - Number(a.pct) || a.losses - b.losses);
};

const SKELETON_TILES = [0, 1, 2, 3];
// Sin calendario del Lite todavía: la misma lista vacía siempre (no rehace el respaldo de la hoja en cada render)
const NO_GAMES: ScheduleGame[] = [];

export const ProPortada: React.FC<ProPortadaProps> = ({ schedule, byDay, days, today, day, timeZone, onSelectDay, team, onSelectTeam }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const { activeLeague, leagueConfig } = useLeague();
    const { favoriteTeamId } = usePreferences();
    const [leaguesOpen, setLeaguesOpen] = useState(false);
    const [calendarOpen, setCalendarOpen] = useState(false);
    const [playing, setPlaying] = useState(false);
    const [player, setPlayer] = useState<{ performer: PortadaPerformer; team: ScheduleGame['away'] | null } | null>(null);

    const standings = useProStandings(activeLeague);
    // Respaldo: las posiciones del Lite (la misma consulta de la pantalla Posiciones) mientras el servidor no tenga las PRO
    const liteStandings = useStandings(activeLeague);
    const season = useProSeason(activeLeague);
    const calendar = useProCalendar(activeLeague);
    const now = Date.now();
    const yesterday = shiftDay(today, -1);
    const tomorrow = shiftDay(today, 1);
    const allGames = schedule.data?.games;

    // Filas de posiciones de la fase en juego, en su orden
    const rows = useMemo<Row[]>(() => {
        const pro = phaseRows<Row>(standings.data);
        return pro.length ? pro : phaseRows<Row>(liteStandings.data);
    }, [standings.data, liteStandings.data]);
    const rowsById: RowsById = useMemo(() => new Map(rows.map((row) => [row.team.id, row])), [rows]);

    // Equipos (logo y sigla de los rivales): los del calendario PRO o los del calendario del Lite
    const teams = useMemo(() => {
        const map = new Map<number, ThermoTeam>();
        for (const game of allGames ?? []) for (const side of [game.away, game.home]) map.set(side.id, { id: side.id, abbrev: side.abbrev, logo: side.logo, color: side.color });
        for (const item of Object.values(calendar.data?.teams ?? {})) map.set(item.id, { id: item.id, abbrev: item.abbrev, logo: item.logo, color: item.color });
        return map;
    }, [allGames, calendar.data]);
    const teamOf = (teamId: number) => teams.get(teamId);
    // Forma de cada equipo: la de toda la temporada (calendario PRO) o, si no llega, la de la semana del Lite (parcial)
    const formOf = (teamId: number): ThermoForm | null =>
        calendar.data
            ? { last: lastGames(calendar.data, teamId, 5), next: upcomingGames(calendar.data, teamId, now), complete: true }
            : allGames
              ? { last: formFromSchedule(allGames, teamId, timeZone).slice(0, 5), next: upcomingFromSchedule(allGames, teamId, now, timeZone), complete: false }
              : null;

    const selected = splitDay(byDay[day] ?? [], team, favoriteTeamId);
    const todaySplit = day === today ? selected : splitDay(byDay[today] ?? [], team, favoriteTeamId);
    const yesterdaySplit = splitDay(byDay[yesterday] ?? [], team, favoriteTeamId);
    // Con «Hoy» elegido y sin finales hoy, abajo salen las de ayer (como en el diseño)
    const showYesterday = day === today && selected.finals.length === 0 && yesterdaySplit.finals.length > 0;
    const finalsShown = [...selected.finals, ...(showYesterday ? yesterdaySplit.finals : [])].filter((game) => !isNotPlayed(game.detailedState));
    // Los juegos en vivo de hoy (todos, no solo los del filtro) comparten una lectura que se renueva cada 10 s,
    // y la fuente ligera de MLB (1-2 KB, cada 5 s) pone al día marcador, entrada, conteo y bases entre lecturas
    const liveAll = (byDay[today] ?? []).filter((game) => game.state === 'live').map((game) => game.gamePk);
    const livePortada = usePortadaGames(activeLeague, liveAll, true);
    const slate = useLiveSlate(activeLeague, liveAll.length > 0);
    // Cada tarjeta se queda con la lectura que va más adelante en el juego (no con la última en llegar): el marcador
    // no vuelve atrás ni repite el «+1» cuando una de las dos fuentes trae un dato viejo
    const liveIsLater = slate.dataUpdatedAt >= schedule.dataUpdatedAt;
    // Y si las dos llegan con un dato más viejo que el ya mostrado, se queda lo mostrado (holdLive)
    const shownLive = useRef(new Map<number, HeldLive>());
    const liveShown = (day === today ? selected.live : []).map((game) => {
        const held = holdLive(shownLive.current.get(game.gamePk), mergeLive(game, slate.data?.games.find((item) => item.gamePk === game.gamePk), liveIsLater), now);
        shownLive.current.set(game.gamePk, held);
        return held.game;
    });
    const updatedAt = Math.max(schedule.dataUpdatedAt, liveAll.length && slate.data ? slate.dataUpdatedAt : 0);
    const finalPortada = usePortadaGames(activeLeague, finalsShown.map((game) => game.gamePk), false);
    const summaryOf = (gamePk: number) => livePortada.data?.games[gamePk] ?? finalPortada.data?.games[gamePk] ?? null;

    const summary = daySummary(byDay, today, now);
    const progress = seasonProgress(season.data, today);
    const chipDays = useMemo(() => proDays(days, byDay, schedule.data?.startDate), [days, byDay, schedule.data?.startDate]);
    const infos = dayInfo(chipDays, byDay, team);
    const liveTeams = useMemo(() => new Set((byDay[today] ?? []).filter((game) => game.state === 'live').flatMap((game) => [game.away.id, game.home.id])), [byDay, today]);
    const leagueName = t(`leagues.${activeLeague}.name`);
    const filteredAbbrev = team !== null ? rows.find((row) => row.team.id === team)?.team.abbrev ?? (byDay[day] ?? []).flatMap((game) => [game.away, game.home]).find((item) => item.id === team)?.abbrev ?? null : null;
    const suffix = filteredAbbrev ? ` · ${filteredAbbrev}` : '';

    // Cuándo se considera viejo el dato: un minuto con juegos en vivo; si no, lo que el calendario tarda en releerse
    const staleAfter = useMemo(() => Math.max(60, Math.round((scheduleInterval(schedule.data) * 1.5) / 1000)), [schedule.data]);

    const sectionTitle = (key: string) => {
        const date = weekdayDay(key, lang);
        if (key === today) return `${t('games.today')} · ${date}`;
        if (key === yesterday) return `${t('games.yesterday')} · ${date}`;
        if (key === tomorrow) return `${t('games.tomorrow')} · ${date}`;
        return `${date.charAt(0).toUpperCase()}${date.slice(1)}`;
    };
    const countText = (split: ReturnType<typeof splitDay>, kind: 'today' | 'past' | 'future') => {
        const parts: string[] = [];
        if (kind === 'future') {
            const total = split.previews.length + split.finals.length;
            parts.push(total ? t('pro.portada.days.games', { count: total }) : t('pro.portada.days.none'));
        } else {
            // Hoy los juegos en vivo van arriba de la sección: la cuenta es de lo que hay dentro
            if (split.live.length && kind !== 'today') parts.push(t('pro.portada.feed.live', { count: split.live.length }));
            if (split.previews.length) parts.push(t('pro.portada.feed.upcoming', { count: split.previews.length }));
            if (split.finals.length) parts.push(t('pro.portada.feed.finals', { count: split.finals.length }));
            if (!parts.length) parts.push(t('pro.portada.days.none'));
        }
        return parts.join(' · ') + suffix;
    };

    const previews = (list: ScheduleGame[], full: boolean) =>
        list.map((game, index) => (
            <Enter key={game.gamePk} index={index}>
                {full && index === 0 ? (
                    <PreviewCardFull game={game} rows={rowsById} calendar={calendar.data} today={today} timeZone={timeZone} season={seasonLabel(calendar.data?.season ?? standings.data?.season ?? season.data?.season ?? Number(today.slice(0, 4)), activeLeague)} />
                ) : (
                    <PreviewCardCompact game={game} rows={rowsById} timeZone={timeZone} />
                )}
            </Enter>
        ));
    const finals = (list: ScheduleGame[], offset = 0) => {
        const featured = featuredFinal(list, favoriteTeamId);
        const ordered = featured ? [featured, ...list.filter((game) => game !== featured)] : list;
        return ordered.map((game, index) => {
            const data = summaryOf(game.gamePk);
            return (
                <Enter key={game.gamePk} index={index + offset}>
                    {game === featured ? <FinalCardFull game={game} summary={data} loading={finalPortada.isPending} timeZone={timeZone} /> : <FinalCardCompact game={game} summary={data} timeZone={timeZone} />}
                </Enter>
            );
        });
    };

    const nextDay = days.find((key) => key > day && byDay[key]?.length);
    const empty = (
        <div className="flex flex-col items-center gap-2 rounded-card bg-surface px-6 py-8 text-center shadow-card">
            <CalendarX2 className="h-8 w-8 text-faint" aria-hidden="true" />
            <p className="text-sm font-semibold">
                {team !== null && (byDay[day] ?? []).length ? t('pro.portada.feed.noneForTeam', { team: filteredAbbrev ?? '' }) : t('pro.portada.feed.dayOff', { league: leagueName })}
            </p>
            {nextDay && (
                <button type="button" onClick={() => onSelectDay(nextDay)} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-accent-ink">
                    {t('games.nextDay', { date: formatLongDate(nextDay, lang) })}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
            )}
        </div>
    );

    // Lo mejor de la jornada: hoy si ya hay finales; si no, la de ayer (con «Hoy» elegido); en un día pasado, ese día
    const bestDay = day === today ? (selected.finals.length ? today : showYesterday ? yesterday : null) : day < today ? day : null;
    const bestGames = bestDay ? finalsShown.filter((game) => (byDay[bestDay] ?? []).includes(game)) : [];
    const best = bestDay ? bestOfDay(bestGames.map((game) => summaryOf(game.gamePk))).filter((item) => team === null || item.performer.teamId === team) : [];
    const bestAside = bestDay
        ? `${bestDay === today ? t('games.today').toLowerCase() : bestDay === yesterday ? t('games.yesterday').toLowerCase() : weekdayDay(bestDay, lang)} · ${t('pro.portada.days.games', { count: bestGames.length })}`
        : '';

    let feed: React.ReactNode;
    if (day === today) {
        const hasToday = selected.previews.length + selected.finals.length > 0;
        feed = (
            <>
                {liveShown.map((game, index) => (
                    <Enter key={game.gamePk} index={index}>
                        <LiveCardPro game={game} summary={summaryOf(game.gamePk)} loading={livePortada.isPending} />
                    </Enter>
                ))}
                {(hasToday || !liveShown.length) && (
                    <section aria-label={sectionTitle(today)} className="flex flex-col gap-3.5">
                        <ModuleHeader title={sectionTitle(today)} aside={countText(todaySplit, 'today')} />
                        {hasToday ? (
                            <>
                                {previews(selected.previews, true)}
                                {finals(selected.finals, selected.previews.length)}
                            </>
                        ) : (
                            empty
                        )}
                    </section>
                )}
                {showYesterday && (
                    <section aria-label={sectionTitle(yesterday)} className="flex flex-col gap-3.5">
                        <ModuleHeader title={sectionTitle(yesterday)} aside={countText(yesterdaySplit, 'past')} />
                        {finals(yesterdaySplit.finals)}
                    </section>
                )}
            </>
        );
    } else if (day < today) {
        feed = (
            <section aria-label={sectionTitle(day)} className="flex flex-col gap-3.5">
                <ModuleHeader title={sectionTitle(day)} aside={countText(selected, 'past')} />
                {selected.previews.length + selected.finals.length + selected.live.length ? (
                    <>
                        {selected.live.map((game) => (
                            <LiveCardPro key={game.gamePk} game={game} summary={summaryOf(game.gamePk)} />
                        ))}
                        {finals(selected.finals)}
                        {previews(selected.previews, false)}
                    </>
                ) : (
                    empty
                )}
            </section>
        );
    } else {
        const upcoming = [...selected.previews, ...selected.finals].sort((a, b) => a.date.localeCompare(b.date));
        feed = (
            <section aria-label={sectionTitle(day)} className="flex flex-col gap-3">
                <ModuleHeader title={sectionTitle(day)} aside={countText(selected, 'future')} />
                {upcoming.length ? (
                    <Enter>
                        <AgendaList games={upcoming} timeZone={timeZone} />
                    </Enter>
                ) : (
                    empty
                )}
            </section>
        );
    }

    const loaded = !!schedule.data;
    const inSeason = loaded && schedule.data!.games.length > 0;
    // Como en el diseño: «Hoy en LIDOM»; el Clásico y la Serie del Caribe, el nombre solo (con «Hoy en» no caben en
    // una línea). Con otro día elegido, el nombre solo
    const title = day === today && activeLeague === 'lidom' ? t('games.todayIn', { league: leagueName }) : leagueName;

    return (
        <PullToRefresh
            onRefresh={async () => {
                await Promise.all([schedule.refetch(), standings.refetch(), liteStandings.refetch(), livePortada.refetch(), calendar.refetch()]);
            }}
        >
            <div className="flex flex-col gap-4 pb-6 pt-5">
                <header className="flex flex-col gap-0.5 px-4">
                    <div className="flex items-center justify-between gap-2">
                        <p className="min-w-0 truncate text-sm font-semibold text-muted first-letter:uppercase">{formatLongDate(day, lang)}</p>
                        {schedule.dataUpdatedAt > 0 && (
                            <span className="inline-flex h-7 shrink-0 items-center rounded-full bg-raised px-[11px]" style={{ color: MUTED_STRONG }}>
                                <UpdatedAgo at={updatedAt} staleAfter={staleAfter} className="!text-inherit" />
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-2">
                        <h1 className="m-0 flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5">
                            <button
                                type="button"
                                onClick={() => setLeaguesOpen(true)}
                                aria-haspopup="dialog"
                                aria-expanded={leaguesOpen}
                                aria-label={t('pro.portada.header.chooseAria', { title })}
                                className="inline-flex min-h-12 min-w-0 items-center gap-1.5 text-left text-[clamp(28px,9vw,34px)] font-black leading-[1.1] tracking-[-0.5px]"
                            >
                                <span className="min-w-0">{title}</span>
                                <ChevronDown className="mt-1 h-[26px] w-[26px] shrink-0 text-muted" aria-hidden="true" />
                            </button>
                            <ProBadge />
                        </h1>
                        <InstallIconButton />
                    </div>
                </header>

                <InstallBanner />

                <div className="flex flex-col gap-6 px-4">
                    {waitingForNetwork(schedule) ? (
                        <OfflineState />
                    ) : schedule.isPending ? (
                        <div className="flex flex-col gap-6" aria-hidden="true">
                            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,1.45fr)] gap-2">
                                {SKELETON_TILES.map((index) => (
                                    <div key={index} className="skeleton h-[106px] rounded-2xl" />
                                ))}
                            </div>
                            <div className="skeleton h-[118px] rounded-card" />
                            <div className="skeleton h-[52px] rounded-full" />
                            <div className="skeleton h-[320px] rounded-card" />
                        </div>
                    ) : schedule.isError && !schedule.data ? (
                        <ErrorState error={schedule.error} onRetry={() => schedule.refetch()} />
                    ) : inSeason ? (
                        <>
                            <Pizarra summary={summary} progress={progress} league={activeLeague} today={today} timeZone={timeZone} />
                            {rows.length > 1 && (
                                <Termometro rows={rows} live={liveTeams} selected={team} onSelect={onSelectTeam} formOf={formOf} teamOf={teamOf} today={today} timeZone={timeZone} />
                            )}
                            <DayChipsPro days={infos} selected={day} today={today} onSelect={onSelectDay} />
                            {feed}
                            <BestOfDay items={best} games={bestGames} aside={bestAside} onOpen={(performer, playerTeam) => setPlayer({ performer, team: playerTeam })} />
                            <footer className="flex flex-col items-center gap-2.5">
                                <ProButton icon={<CalendarDays className="h-[18px] w-[18px]" aria-hidden="true" />} onClick={() => setCalendarOpen(true)} aria-haspopup="dialog">
                                    {t('pro.portada.footer.calendar')}
                                </ProButton>
                                <p className="text-center text-[11px] font-semibold text-muted">{t('pro.portada.footer.source')}</p>
                            </footer>
                        </>
                    ) : (
                        <>
                            <Enter>
                                <OffSeason
                                    league={activeLeague}
                                    leagueName={leagueName}
                                    shortName={leagueConfig.shortName}
                                    color={leagueConfig.inkLight}
                                    season={season.data}
                                    unknown={!season.data && isPermanent(season.error)}
                                    timeZone={timeZone}
                                />
                            </Enter>
                            {!playing && (
                                <ProButton className="self-start" icon={<Gamepad2 className="h-[18px] w-[18px]" aria-hidden="true" />} onClick={() => setPlaying(true)}>
                                    {t('games.playMini')}
                                </ProButton>
                            )}
                            {playing && (
                                <Suspense fallback={<div className="skeleton h-[280px] rounded-card" />}>
                                    <MiniGame leagueColor={leagueConfig.color} leagueName={leagueConfig.shortName} />
                                </Suspense>
                            )}
                        </>
                    )}
                </div>
            </div>
            <LeagueSheetPro open={leaguesOpen} onClose={() => setLeaguesOpen(false)} />
            <CalendarSheet open={calendarOpen} onClose={() => setCalendarOpen(false)} league={activeLeague} team={team} today={today} timeZone={timeZone} fallback={allGames ?? NO_GAMES} />
            {player && (
                <Suspense fallback={null}>
                    <PlayerSheet
                        id={player.performer.id}
                        name={player.performer.name}
                        team={player.team ? { id: player.team.id, logo: player.team.logo, color: player.team.color } : null}
                        onClose={() => setPlayer(null)}
                    />
                </Suspense>
            )}
        </PullToRefresh>
    );
};
