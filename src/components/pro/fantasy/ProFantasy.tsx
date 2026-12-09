import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BarChart3, ChevronRight, Share2, Users } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import type { LeagueId } from '../../../types';
import { ErrorState, OfflineState, Skeleton, waitingForNetwork } from '../../ui/States';
import { PlayerSheet } from '../../stats/PlayerSheet';
import { ProNote, ProSegmented, ScreenTitle, segmentedPanelProps, useNow } from '../kit';
import { formatLongDate } from '../../../lib/format';
import { useSession } from '../../../lib/account';
import { useFanProfile } from '../../../lib/fans';
import { entryKey, gameStarted, history, pickPoints, playerScore, teamPoints, useFantasyDay, useFantasyStore, type DayEntry, type FantasyDay, type FantasyPlayer } from '../../../lib/fantasy';
import { useFantasyForm, useFantasySeasonPro, useFantasyStats, useProStandings } from '../../../lib/pro/liga';
import { projectionOf, standingRows, startersOf, teamFormOf, useFantasyLineups, useLeaguesPro, useSaveStatus, useScoutSeason } from '../../../lib/pro/fantasy';
import type { OpenFan } from '../../fantasy/FanSearch';
import { ProFans } from '../fanaticos/ProFans';
import { DaySummary, type PrevInfo, type RankInfo } from './DaySummary';
import { TeamGrid } from './TeamGrid';
import { LiveNow } from './LiveNow';
import { ReplayYesterday } from './ReplayYesterday';
import { Scouting } from './Scouting';
import { Picks } from './Picks';
import { TablePro, shortDayName } from './TablePro';
import { IdealDay } from './IdealDay';
import { SeasonSheet } from './SeasonSheet';
import { LeaguesSheet } from './LeaguesSheet';
import { SHARE_SITE, ShareFantasy } from './ShareFantasy';
import { fmtPts } from './bits';

export type FantasyTab = 'team' | 'picks' | 'table' | 'fans';

const DAY_MS = 86400000;
const shift = (day: string, days: number) => new Date(Date.parse(`${day}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

export interface ProFantasyProps {
    league: LeagueId;
    query: UseQueryResult<FantasyDay, Error>;
    /** Día elegido (undefined = hoy) */
    date: string | undefined;
    onDate: (date: string | undefined) => void;
    today: string | null;
    tab: FantasyTab;
    onTab: (tab: FantasyTab) => void;
    entry: DayEntry;
    onOpenFan: OpenFan;
}

const entryTotals = (day: FantasyDay | undefined, entry: DayEntry | undefined) => {
    if (!day || !entry || (!entry.lineup.length && !Object.keys(entry.picks).length)) return null;
    const team = entry.result?.team ?? teamPoints(day, entry);
    const picks = entry.result?.picks ?? pickPoints(day, entry);
    return { team, picks, total: Math.round((team + picks) * 10) / 10 };
};

// Fantasy en modo PRO: el mismo juego (las mismas reglas y el mismo guardado) con más datos para decidir y seguirlo.
// La página (FantasyPage) maneja el día, la pestaña, el guardado y el perfil de un fanático; aquí se pinta todo.
export const ProFantasy: React.FC<ProFantasyProps> = ({ league, query, date, onDate, today, tab, onTab, entry, onOpenFan }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const session = useSession();
    const userId = session?.user.id ?? '';
    const store = useFantasyStore();
    const now = useNow(30000);
    const day = query.data;
    const isToday = !date || date === today;

    // Los tres días de arriba (ayer, hoy, mañana) y el anterior al día elegido
    const prevKey = today ? shift(today, -1) : undefined;
    const nextKey = today ? shift(today, 1) : undefined;
    const yesterdayQuery = useFantasyDay(league, prevKey);
    const todayQuery = useFantasyDay(league, undefined);
    const tomorrowQuery = useFantasyDay(league, nextKey);
    const beforeQuery = useFantasyDay(league, day ? shift(day.date, -1) : prevKey);
    const before = beforeQuery.data && day && beforeQuery.data.date === shift(day.date, -1) ? beforeQuery.data : undefined;
    const beforeEntry = before ? store[entryKey(league, before.date)] : undefined;

    // Datos PRO
    const scout = useScoutSeason(league);
    const stats = useFantasyStats(league, day?.date, !!day);
    const form = useFantasyForm(league, day?.date, !!day);
    const lineups = useFantasyLineups(league, day?.date, !!day);
    const standings = useProStandings(league);
    const season = useFantasySeasonPro(league);
    const mineRow = season.data?.ranking.find((row) => row.userId === userId);
    const alone = useFantasySeasonPro(league, userId ? [userId] : undefined, !!season.data && !mineRow && season.data.ranking.length >= 200);
    const myRow = mineRow ?? alone.data?.ranking.find((row) => row.userId === userId);
    const leaguesQuery = useLeaguesPro(userId);
    const leagues = leaguesQuery.data ?? [];
    const profile = useFanProfile(userId || null, league);
    const past = useMemo(() => history(store, league), [store, league]);
    const seasonTotals = profile.data?.season ?? { points: Math.round(past.reduce((sum, item) => sum + item.points, 0) * 10) / 10, days: past.length };
    const saveStatus = useSaveStatus(league, day?.date, entry, userId, today);

    const projection = useMemo(() => (day ? projectionOf(day, entry, (id) => scout.rows.get(id)?.ppg ?? null) : { byId: {}, total: 0, known: 0, count: 0 }), [day, entry, scout.rows]);
    const forms = useMemo(() => teamFormOf(standingRows(standings.data)), [standings.data]);
    const starters = useMemo(() => startersOf(lineups.data), [lineups.data]);
    const lineupGames = useMemo(() => new Set((lineups.data?.games ?? []).filter((game) => game.away || game.home).map((game) => game.gamePk)), [lineups.data]);

    const [role, setRole] = useState<'B' | 'P'>('B');
    const [replacing, setReplacing] = useState<FantasyPlayer | null>(null);
    const [info, setInfo] = useState<FantasyPlayer | null>(null);
    const [sheet, setSheet] = useState<'season' | 'leagues' | 'share' | null>(null);

    const goPick = () => requestAnimationFrame(() => document.getElementById('fantasy-pro-pick')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    const pick = (next: 'B' | 'P') => {
        setRole(next);
        setReplacing(null);
        goPick();
    };
    const change = (player: FantasyPlayer) => {
        setRole(player.role);
        setReplacing(player);
        goPick();
    };

    const dayName = (key: string) => (key === today ? t('games.today') : key < (today ?? '') ? t('games.yesterday') : t('games.tomorrow'));
    const pills = [
        { key: prevKey, data: yesterdayQuery.data },
        { key: today ?? undefined, data: todayQuery.data },
        { key: nextKey, data: tomorrowQuery.data }
    ].filter((item): item is { key: string; data: FantasyDay | undefined } => !!item.key);
    const pillSub = (key: string, data: FantasyDay | undefined) => {
        const name = shortDayName(key, lang);
        const totals = entryTotals(data, store[entryKey(league, key)]);
        if (totals && data?.games.some((game) => game.state !== 'preview')) return t('pro.fantasy.days.pts', { day: name, pts: fmtPts(totals.total) });
        if (data) return t('pro.fantasy.days.games', { day: name, count: data.games.length });
        return name;
    };

    const rank: RankInfo | null = myRow?.rank
        ? { rank: myRow.rank, total: season.data?.total ?? 0, toLeader: Math.max(0, (season.data?.ranking[0]?.points ?? myRow.points) - myRow.points) }
        : null;
    const prevTotals = entryTotals(before, beforeEntry);
    const prev: PrevInfo | null =
        before && prevTotals && before.games.some((game) => game.state !== 'preview')
            ? { label: `${before.date === prevKey ? t('games.yesterday') : ''}${before.date === prevKey ? ' · ' : ''}${shortDayName(before.date, lang)}`, ...prevTotals }
            : null;

    // Compartir: las 6 fotos del día elegido con sus puntos
    const lineupPlayers = day ? entry.lineup.map((id) => day.players.find((player) => player.id === id)).filter((player): player is FantasyPlayer => !!player) : [];
    const shareData =
        day && lineupPlayers.length
            ? {
                  title: 'El Play Fantasy',
                  subtitle: t('pro.fantasy.share.subtitle', { day: formatLongDate(day.date, lang).replace(/^(\p{L}+),(?= \d)/u, '$1').replace(/^\p{L}/u, (c) => c.toUpperCase()) }),
                  league: t(`leagues.${league}.name`),
                  slots: lineupPlayers.map((player) => {
                      const team = day.teams[player.teamId];
                      const game = day.games.find((item) => item.gamePk === player.gamePk);
                      return {
                          id: player.id,
                          name: player.name,
                          teamId: player.teamId,
                          teamLogo: team?.logo ?? null,
                          teamColor: team?.color ?? '#20232c',
                          points: game && gameStarted(game, now) ? playerScore(entry, player) : null,
                          captain: entry.captain === player.id
                      };
                  }),
                  total: fmtPts(teamPoints(day, entry) + pickPoints(day, entry)),
                  unit: t('pro.fantasy.pts'),
                  split: t('pro.fantasy.summary.split', { team: fmtPts(teamPoints(day, entry)), picks: fmtPts(pickPoints(day, entry)) }),
                  rank: rank ? t('pro.fantasy.share.rank', { rank: rank.rank, total: rank.total }) : null,
                  site: SHARE_SITE
              }
            : null;

    const finished = !!day && day.games.length > 0 && day.games.every((game) => game.state === 'final');
    const prevFinished = !!before && before.games.length > 0 && before.games.every((game) => game.state === 'final') && !!beforeEntry?.lineup.length;
    const myLeague = leagues[0];

    return (
        <div className="flex flex-col gap-4 px-4 pt-5">
            <ScreenTitle
                eyebrow={<span className="first-letter:uppercase">{day ? formatLongDate(day.date, lang) : t(`leagues.${league}.name`)}</span>}
                title={t('fantasy.title')}
                actions={
                    <>
                        <button type="button" onClick={() => setSheet('season')} aria-label={t('pro.fantasy.season.open')} className="flex h-11 w-11 items-center justify-center rounded-full bg-surface shadow-card">
                            <BarChart3 className="h-5 w-5" aria-hidden="true" />
                        </button>
                        {shareData && (
                            <button type="button" onClick={() => setSheet('share')} aria-label={t('pro.fantasy.share.open')} className="flex h-11 w-11 items-center justify-center rounded-full bg-surface shadow-card">
                                <Share2 className="h-5 w-5" aria-hidden="true" />
                            </button>
                        )}
                    </>
                }
            />

            {pills.length > 0 && (
                <div className="grid grid-cols-3 gap-2" role="tablist" aria-label={t('games.selectDate')}>
                    {pills.map(({ key, data }) => {
                        const active = (date ?? today) === key;
                        return (
                            <button
                                key={key}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => onDate(key === today ? undefined : key)}
                                className={`flex min-h-[56px] min-w-0 flex-col items-center justify-center rounded-2xl px-1 transition-colors ${active ? 'bg-ink text-bg' : 'bg-surface text-ink shadow-card'}`}
                            >
                                <span className="text-sm font-extrabold">{dayName(key)}</span>
                                <span className={`max-w-full truncate text-[11px] ${active ? 'opacity-80' : 'text-muted'}`}>{pillSub(key, data)}</span>
                            </button>
                        );
                    })}
                </div>
            )}

            <ProSegmented<FantasyTab>
                value={tab}
                onChange={onTab}
                label={t('fantasy.sections')}
                idPrefix="fantasy-pro-tab"
                track="surface"
                options={[
                    { value: 'team', label: t('fantasy.myTeam') },
                    { value: 'picks', label: t('fantasy.picks') },
                    { value: 'table', label: t('fantasy.table') },
                    { value: 'fans', label: t('fantasy.fans.tab') }
                ]}
            />

            <div {...segmentedPanelProps('fantasy-pro-tab', tab)} className="flex flex-col gap-6">
                {tab === 'fans' ? (
                    <ProFans league={league} userId={userId} leagues={leagues} onOpen={onOpenFan} onOpenLeagues={() => setSheet('leagues')} />
                ) : waitingForNetwork(query) ? (
                    <OfflineState />
                ) : query.isPending ? (
                    <div className="flex flex-col gap-3" aria-busy="true">
                        <Skeleton className="h-[300px] rounded-card" />
                        <div className="grid grid-cols-2 gap-2.5">
                            {[0, 1, 2, 3].map((index) => (
                                <Skeleton key={index} className="h-[200px] rounded-2xl" />
                            ))}
                        </div>
                    </div>
                ) : query.isError && !day ? (
                    <ErrorState error={query.error} onRetry={() => query.refetch()} />
                ) : !day ? null : !day.games.length && tab !== 'table' ? (
                    <ProNote tone="neutral" title={t('fantasy.noGames')}>
                        {t('fantasy.noGamesHint')}
                    </ProNote>
                ) : tab === 'team' ? (
                    <>
                        <DaySummary
                            day={day}
                            entry={entry}
                            dayName={isToday ? t('games.today').toLowerCase() : shortDayName(day.date, lang)}
                            team={teamPoints(day, entry)}
                            picks={pickPoints(day, entry)}
                            projection={projection}
                            rank={rank}
                            rankPending={season.isPending}
                            prev={prev}
                            season={seasonTotals}
                            saveStatus={saveStatus}
                            onOpenSeason={() => setSheet('season')}
                        />
                        <TeamGrid
                            league={league}
                            day={day}
                            entry={entry}
                            prevDay={before}
                            projection={projection}
                            scout={scout.rows}
                            form={form.data?.players}
                            now={now}
                            onPick={pick}
                            onChange={change}
                            onInfo={setInfo}
                        />
                        {isToday && !day.games.some((game) => game.state === 'live') && prevFinished && before && beforeEntry && <ReplayYesterday day={before} entry={beforeEntry} />}
                        <LiveNow league={league} day={day} entry={entry} userId={userId} />
                        {finished ? (
                            <IdealDay day={day} entry={entry} title={t('pro.fantasy.ideal.eyebrowDay')} dateName={shortDayName(day.date, lang)} onInfo={setInfo} />
                        ) : (
                            <Scouting
                                day={day}
                                entry={entry}
                                role={role}
                                onRole={(next) => {
                                    setRole(next);
                                    if (replacing && replacing.role !== next) setReplacing(null);
                                }}
                                replacing={replacing}
                                onCancelReplace={() => setReplacing(null)}
                                scout={scout}
                                form={form.data?.players}
                                stats={stats.data}
                                starters={starters}
                                lineupGames={lineupGames}
                                now={now}
                                onInfo={setInfo}
                            />
                        )}
                        <button type="button" onClick={() => setSheet('leagues')} className="flex min-h-[64px] items-center gap-3 rounded-card bg-surface px-3.5 py-3 text-left shadow-card">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent/[0.16] text-accent-ink" aria-hidden="true">
                                <Users className="h-5 w-5" />
                            </span>
                            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                <span className="text-sm font-extrabold">{t('pro.fantasy.leagues.title')}</span>
                                <span className="truncate text-[11px] text-muted">
                                    {myLeague ? t('pro.fantasy.leagues.row', { name: myLeague.name, count: myLeague.members.length }) : leaguesQuery.isPending ? '' : t('pro.fantasy.leagues.rowNone')}
                                </span>
                            </span>
                            <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                        </button>
                        {!finished && prevFinished && before && beforeEntry && (
                            <IdealDay day={before} entry={beforeEntry} title={t('pro.fantasy.ideal.eyebrowYesterday')} dateName={shortDayName(before.date, lang)} onInfo={setInfo} />
                        )}
                    </>
                ) : tab === 'picks' ? (
                    <Picks day={day} entry={entry} prevDay={before} prevEntry={beforeEntry} prevName={before ? shortDayName(before.date, lang) : undefined} forms={forms} stats={stats.data} now={now} />
                ) : (
                    <TablePro league={league} day={day} userId={userId} leagues={leagues} onOpen={onOpenFan} onOpenLeagues={() => setSheet('leagues')} />
                )}
            </div>

            {info && day && <PlayerSheet id={info.id} name={info.name} team={day.teams[info.teamId] ? { id: day.teams[info.teamId].id, logo: day.teams[info.teamId].logo, color: day.teams[info.teamId].color } : null} onClose={() => setInfo(null)} />}
            {sheet === 'season' && userId && <SeasonSheet league={league} userId={userId} today={today} projection={isToday && projection.known ? projection.total : null} onClose={() => setSheet(null)} />}
            {sheet === 'leagues' && userId && day && (
                <LeaguesSheet league={league} userId={userId} day={day} leagues={leagues} loading={leaguesQuery.isPending} error={leaguesQuery.error} onRetry={() => leaguesQuery.refetch()} onClose={() => setSheet(null)} />
            )}
            {sheet === 'share' && shareData && day && <ShareFantasy data={shareData} teams={day.teams} fileName={`el-play-fantasy-${day.date}.png`} onClose={() => setSheet(null)} />}
        </div>
    );
};
