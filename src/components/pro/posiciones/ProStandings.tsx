import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share2 } from 'lucide-react';
import type { ProPhaseId, ProStandingRow, ProStandings as ProStandingsData, SeasonCalendar } from '../../../types/pro-liga';
import { useProCalendar, useProStandings } from '../../../lib/pro/liga';
import {
    cutStatus,
    headToHeadMatrix,
    lastDayNumbers,
    marginKind,
    overFive,
    pairsPending,
    pendingGames,
    phaseProgress,
    raceModel,
    upcomingDay
} from '../../../lib/pro/posiciones';
import { formatDayNumber, formatLongDate, formatWeekday, localeFor, seasonLabel, todayKey } from '../../../lib/format';
import { useLeague } from '../../../store/LeagueContext';
import { usePreferences } from '../../../store/preferences';
import { useShare } from '../../../share/ShareSheet';
import { standingsPost } from '../../../share/subjects';
import { ErrorState, OfflineState, Skeleton, waitingForNetwork } from '../../ui/States';
import { TeamLogo } from '../../ui/TeamLogo';
import { PullToRefresh } from '../../common/PullToRefresh';
import { StatsTabs } from '../../layout/StatsTabs';
import { StandingsTable } from '../StandingsTable';
import { ChipRow, GrowBar, LiveDot, ModuleHeader, ProNote, ProSection, ScreenTitle, StatTile, fmtSigned } from '../kit';
import { RaceChart, type RaceTeam } from './RaceChart';
import { TodayGames } from './TodayGames';
import { HeadToHead } from './HeadToHead';

type LidomPhase = 'regular' | 'roundRobin' | 'final';
const LIDOM_PHASES: LidomPhase[] = ['regular', 'roundRobin', 'final'];

const teamOf = (row: ProStandingRow): RaceTeam => ({ id: row.team.id, abbrev: row.team.abbrev, name: row.team.name, color: row.team.color, logo: row.team.logo });

/** «viernes, 16 de octubre» → «viernes 16 de octubre» */
const longDay = (day: string, lang: string) => formatLongDate(day, lang).replace(',', '');
const shortDay = (day: string, lang: string) => `${formatWeekday(day, lang)} ${formatDayNumber(day)}`;
const dayMonth = (day: string, lang: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'long', timeZone: 'UTC' });
/** «17 al 24 de octubre»: el mes una sola vez si es el mismo */
const dayRangeText = (from: string, to: string, lang: string) =>
    from.slice(0, 7) === to.slice(0, 7) && !lang.startsWith('en') ? { from: formatDayNumber(from), to: dayMonth(to, lang) } : { from: dayMonth(from, lang), to: dayMonth(to, lang) };

// ---------------------------------------------------------------- fase: píldoras, nota y avance

const PhasePicker: React.FC<{ data: Extract<ProStandingsData, { type: 'lidom' }>; phase: LidomPhase; onChange: (phase: LidomPhase) => void }> = ({ data, phase, onChange }) => {
    const { t } = useTranslation();
    const info = data.pro.phases;
    const played = (id: LidomPhase) => (info ? info[id].played > 0 : data[id].some((row) => row.wins + row.losses > 0));
    const rows = data[phase];
    const perTeam = phase === 'regular' ? info?.regular.perTeam ?? data.pro.regularSeasonGames ?? null : phase === 'roundRobin' ? info?.roundRobin.perTeam ?? data.roundRobinInfo?.games ?? null : null;
    const progress = phaseProgress(rows, perTeam);
    const finalTotal = info?.final.total ?? null;
    const finalPlayed = info?.final.played ?? 0;

    return (
        <div className="space-y-2">
            <ChipRow label={t('standings.phase')}>
                {LIDOM_PHASES.map((id) => {
                    const empty = !played(id);
                    return (
                        <button
                            key={id}
                            type="button"
                            onClick={() => onChange(id)}
                            aria-pressed={phase === id}
                            aria-label={empty ? t('pro.posiciones.phaseEmpty', { phase: t(`standings.${id}`) }) : undefined}
                            className={`inline-flex h-11 shrink-0 items-center whitespace-nowrap rounded-full px-4 text-[13px] font-bold transition-colors duration-200 ${
                                phase === id ? 'bg-ink text-bg' : empty ? 'border border-dashed border-line/25 text-muted' : 'border border-line/15 text-ink hover:bg-raised'
                            }`}
                        >
                            {t(`standings.${id}`)}
                        </button>
                    );
                })}
            </ChipRow>
            <div className="flex items-center gap-3 text-[13px]">
                <p className="min-w-0 flex-1 leading-snug text-muted">
                    <b className="font-extrabold text-accent-ink">{t(`standings.${phase}`)}</b>
                    {' · '}
                    {phase === 'final'
                        ? [finalTotal ? t('pro.posiciones.progress.bestOf', { count: finalTotal }) : t('standings.finalNote'), t('pro.posiciones.progress.played', { count: finalPlayed })].join(' · ')
                        : [progress.perTeam ? t('pro.posiciones.progress.perTeam', { count: progress.perTeam }) : null, t('pro.posiciones.progress.played', { count: progress.played })].filter(Boolean).join(' · ')}
                </p>
                {phase !== 'final' && progress.share !== null && (
                    <span className="w-16 shrink-0" role="img" aria-label={t('pro.posiciones.progress.aria', { played: progress.played, total: progress.perTeam })}>
                        <GrowBar value={progress.share} className="h-1.5" />
                    </span>
                )}
            </div>
        </div>
    );
};

// ---------------------------------------------------------------- carrera por la clasificación

const RaceSection: React.FC<{
    calendar: SeasonCalendar;
    phase: 'regular' | 'roundRobin';
    rows: ProStandingRow[];
    advance: number | null;
    timeZone: string;
}> = ({ calendar, phase, rows, advance, timeZone }) => {
    const { t, i18n } = useTranslation();
    const { favoriteTeamId } = usePreferences();
    const [selected, setSelected] = useState<number | null>(null);
    const lang = i18n.language;
    const teamIds = rows.map((row) => row.team.id);
    const model = useMemo(() => raceModel(calendar.race[phase], teamIds, advance), [calendar, phase, teamIds.join(','), advance]); // eslint-disable-line react-hooks/exhaustive-deps
    const teams = useMemo(() => Object.fromEntries(rows.map((row) => [row.team.id, teamOf(row)])), [rows]);
    const ranks = useMemo(() => Object.fromEntries(rows.map((row) => [row.team.id, row.rank])), [rows]);
    const today = todayKey(timeZone);
    const upcoming = upcomingDay(calendar, phase, today);
    const pending = pendingGames(calendar, phase, today);
    if (!model) return null;

    const last = model.dates.length;
    const pendingDays = [...new Set(pending.map((game) => game.day))].sort();
    const firstDayCount = pendingDays.length ? pending.filter((game) => game.day === pendingDays[0]).length : 0;
    const pendingInfo = pendingDays.length
        ? {
              title: t('pro.posiciones.race.pending'),
              sub: pendingDays[0] === today ? t('pro.posiciones.race.pendingToday', { count: firstDayCount }) : t('pro.posiciones.race.pendingDay', { count: firstDayCount, day: shortDay(pendingDays[0], lang) }),
              ticks: pendingDays.slice(0, 2).map((day) => ({ label: day === today ? t('pro.posiciones.race.today') : shortDay(day, lang), strong: day === today }))
          }
        : null;

    const overText = (value: number) => (value === 0 ? '.500' : fmtSigned(value));
    const summary = model.lines.map((line) => `${teams[line.teamId]?.abbrev} ${overText(line.values[last])}`).join(', ');
    const chosen = selected !== null ? rows.find((row) => row.team.id === selected) : undefined;
    const chosenLine = chosen ? model.lines.find((line) => line.teamId === chosen.team.id) : undefined;
    const status = chosen ? cutStatus(chosen, advance) : null;
    const statusText = !status
        ? ''
        : status.kind === 'behind'
          ? t('pro.posiciones.race.status.behind', { count: status.games, advance })
          : t(`pro.posiciones.race.status.${status.kind}`, { advance });
    const toggle = (id: number) => setSelected((current) => (current === id ? null : id));
    const favoriteHere = favoriteTeamId !== null && teamIds.includes(favoriteTeamId);

    return (
        <ProSection title={t('pro.posiciones.race.title')} gradient>
            <p className="mb-3 text-sm leading-snug text-muted">
                {t(phase === 'regular' ? 'pro.posiciones.race.leadRegular' : 'pro.posiciones.race.leadRoundRobin', { count: advance ?? 0 })}
                {favoriteHere ? ` ${t('pro.posiciones.race.favorite')}` : ''}
            </p>
            <div className="mb-2 flex min-h-11 items-center gap-2 rounded-full bg-raised px-4 py-2 text-sm" aria-live="polite">
                {chosen && chosenLine ? (
                    <>
                        <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: chosen.team.color }} />
                        <b className="font-black tabular-nums">{t('pro.posiciones.race.readout', { abbrev: chosen.team.abbrev, record: `${chosen.wins}-${chosen.losses}`, over: overText(overFive(chosen)) })}</b>
                        <span className="min-w-0 truncate text-xs font-semibold text-muted">
                            {t('pro.posiciones.race.place', { rank: chosen.rank })}
                            {statusText ? ` · ${statusText}` : ''}
                        </span>
                    </>
                ) : (
                    <span className="font-semibold text-muted">{t('pro.posiciones.race.hint')}</span>
                )}
            </div>
            <RaceChart
                model={model}
                teams={teams}
                label={t('pro.posiciones.race.aria', { summary })}
                selected={selected}
                favorite={favoriteHere ? favoriteTeamId : null}
                onSelect={toggle}
                dateLabel={(day) => shortDay(day, lang)}
                startLabel={t('pro.posiciones.race.start')}
                pending={pendingInfo}
                cutLabel={model.cut && advance ? t('pro.posiciones.race.cut', { advance }) : undefined}
            />
            <div role="group" aria-label={t('pro.posiciones.race.teams')} className="mt-3 grid grid-cols-6 gap-1.5">
                {rows.map((row) => {
                    const active = selected === row.team.id;
                    return (
                        <button
                            key={row.team.id}
                            type="button"
                            onClick={() => toggle(row.team.id)}
                            aria-pressed={active}
                            aria-label={t('pro.posiciones.race.isolate', { name: row.team.name })}
                            className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl border text-[11px] font-extrabold transition-opacity ${active ? 'bg-raised' : 'border-line/10'} ${selected !== null && !active ? 'opacity-60' : ''}`}
                            style={active ? { borderColor: row.team.color } : undefined}
                        >
                            <TeamLogo team={row.team} size={22} />
                            {row.team.abbrev}
                        </button>
                    );
                })}
            </div>
            {upcoming && (
                <div className="mt-5">
                    <ModuleHeader
                        as="h3"
                        title={upcoming.day === today ? t('pro.posiciones.today.title', { day: shortDay(upcoming.day, lang) }) : t('pro.posiciones.today.titleNext', { day: shortDay(upcoming.day, lang) })}
                        className="mb-2"
                    />
                    <TodayGames games={upcoming.games} teams={teams} ranks={ranks} advance={advance} timeZone={timeZone} />
                </div>
            )}
            {last < 5 && <p className="mt-3 text-xs leading-snug text-muted">{t('pro.posiciones.race.early', { count: last })}</p>}
        </ProSection>
    );
};

// ---------------------------------------------------------------- la fecha en cifras

const DayNumbers: React.FC<{ calendar: SeasonCalendar; phase: ProPhaseId; teams: Record<number, RaceTeam> }> = ({ calendar, phase, teams }) => {
    const { t, i18n } = useTranslation();
    const numbers = lastDayNumbers(calendar, phase);
    if (!numbers) return null;
    const blowout = numbers.blowout;
    const winner = blowout ? (blowout.game.away.score! > blowout.game.home.score! ? blowout.game.away : blowout.game.home) : null;
    const loser = blowout && winner ? (winner === blowout.game.away ? blowout.game.home : blowout.game.away) : null;
    // Un juego de 1 a 4 carreras no es una paliza: es solo el mayor margen de la fecha
    const kind = marginKind(blowout?.margin);
    return (
        <ProSection
            title={numbers.number ? t('pro.posiciones.day.title', { number: numbers.number }) : t('pro.posiciones.day.titleDay', { day: shortDay(numbers.day, i18n.language) })}
            aside={shortDay(numbers.day, i18n.language)}
        >
            <div className="grid grid-cols-3 gap-2">
                <StatTile countTo={numbers.games} label={t('pro.posiciones.day.games', { count: numbers.games })} />
                <StatTile countTo={numbers.runsPerGame} format={(value) => value.toFixed(1)} label={t('pro.posiciones.day.runs')} />
                {blowout && winner && loser && kind ? (
                    <StatTile
                        countTo={blowout.margin}
                        format={(value) => `+${Math.round(value)}`}
                        tone="up"
                        label={t(kind === 'blowout' ? 'pro.posiciones.day.blowout' : 'pro.posiciones.day.margin', { winner: teams[winner.id]?.abbrev ?? '', loser: teams[loser.id]?.abbrev ?? '', score: `${winner.score}-${loser.score}` })}
                    />
                ) : (
                    <StatTile value="—" label={t('pro.posiciones.day.noBlowout')} />
                )}
            </div>
        </ProSection>
    );
};

// ---------------------------------------------------------------- pantalla

export const ProStandings: React.FC = () => {
    const { t, i18n } = useTranslation();
    const { activeLeague } = useLeague();
    const standings = useProStandings(activeLeague);
    const data = standings.data;
    const calendar = useProCalendar(activeLeague, undefined, !!data);
    const share = useShare();
    const [phase, setPhase] = useState<LidomPhase | null>(null);
    useEffect(() => setPhase(null), [activeLeague]);

    const leagueName = t(`leagues.${activeLeague}.name`);
    const season = data ? seasonLabel(data.season, activeLeague) : '';
    const activePhase: LidomPhase | null = data?.type === 'lidom' ? phase ?? data.activePhase : null;
    const rows: ProStandingRow[] = !data ? [] : data.type === 'lidom' ? data[activePhase!] : data.type === 'sdc' ? data.teams : [];
    const cal = calendar.data && calendar.data.league === activeLeague && calendar.data.season === data?.season ? calendar.data : undefined;
    const timeZone = cal?.timeZone ?? 'America/Santo_Domingo';
    const teams = useMemo(() => Object.fromEntries(rows.map((row) => [row.team.id, teamOf(row)])), [rows]);

    const advance = !data ? null : data.type === 'lidom' ? (activePhase === 'regular' ? data.pro.advance?.regular ?? 4 : activePhase === 'roundRobin' ? data.roundRobinInfo?.advance ?? data.pro.advance?.roundRobin ?? 2 : null) : data.type === 'sdc' ? 4 : 2;
    const cutLabel = !data ? '' : data.type === 'lidom' ? (activePhase === 'regular' ? t('standings.cutRoundRobin') : t('standings.cutFinal')) : t('standings.cutNext');

    const shareTable = (tableRows: ProStandingRow[], subtitle: string) =>
        share({
            data: standingsPost(tableRows, t('standings.title'), subtitle, leagueName, i18n.language),
            fileName: `el-play-posiciones-${activeLeague}`,
            text: `${t('standings.title')} ${leagueName} · El Play`
        });

    // «Al día: 3 finales del viernes 16 de octubre» (o en vivo)
    const freshness = (() => {
        if (data?.pro.live) return { live: true, text: t('pro.posiciones.live') };
        const finals = (cal?.games ?? []).filter((game) => game.state === 'final');
        if (!finals.length) return null;
        const day = finals.reduce((latest, game) => (game.day > latest ? game.day : latest), finals[0].day);
        const count = finals.filter((game) => game.day === day).length;
        return { live: false, text: t('pro.posiciones.upToDate', { count, day: longDay(day, i18n.language) }) };
    })();

    const shareButton =
        rows.length > 0 ? (
            <button
                type="button"
                onClick={() => shareTable(rows, `${activePhase ? t(`standings.${activePhase}`) : leagueName} · ${season}`)}
                className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface shadow-card"
                aria-label={t('share.shareTable')}
            >
                <Share2 className="h-5 w-5" aria-hidden="true" />
            </button>
        ) : null;

    const racePhase = activePhase === 'regular' || activePhase === 'roundRobin' ? activePhase : null;
    const today = todayKey(timeZone);
    const h2hTeams = rows.map(teamOf);
    const matrix = cal && racePhase && rows.length > 2 ? headToHeadMatrix(cal, racePhase, h2hTeams.map((team) => team.id), today) : null;
    const pairs = matrix ? pairsPending(matrix) : null;
    const hasH2H = matrix && matrix.some((line) => line.some((cell) => cell && (cell.played > 0 || cell.next)));

    return (
        <PullToRefresh
            onRefresh={async () => {
                await Promise.all([standings.refetch(), calendar.refetch()]);
            }}
        >
            <div className="space-y-4 px-4 pb-6 pt-5">
                <StatsTabs active="standings" />
                <ScreenTitle
                    eyebrow={`${leagueName}${season ? ` · ${t('common.season', { season })}` : ''}`}
                    title={t('standings.title')}
                    actions={shareButton}
                    subtitle={
                        freshness ? (
                            <span className="flex items-center gap-1.5">
                                <LiveDot tone={freshness.live ? 'live' : 'ok'} pulse={freshness.live} />
                                {freshness.text}
                            </span>
                        ) : undefined
                    }
                />

                {data?.isPreviousSeason && <ProNote>{t('standings.previousSeason')}</ProNote>}

                {waitingForNetwork(standings) ? (
                    <OfflineState />
                ) : standings.isPending ? (
                    <div className="space-y-3" aria-busy="true">
                        <Skeleton className="h-11 rounded-full" />
                        <Skeleton className="h-[420px] rounded-card" />
                        <Skeleton className="h-[360px] rounded-card" />
                    </div>
                ) : standings.isError && !data ? (
                    <ErrorState error={standings.error} onRetry={() => standings.refetch()} />
                ) : data?.type === 'lidom' && activePhase ? (
                    <>
                        <PhasePicker data={data} phase={activePhase} onChange={setPhase} />
                        {racePhase && rows.length > 0 && (cal ? <RaceSection calendar={cal} phase={racePhase} rows={rows} advance={advance} timeZone={timeZone} /> : calendar.isPending ? <Skeleton className="h-[420px] rounded-card" /> : calendar.isError ? <ErrorState error={calendar.error} onRetry={() => calendar.refetch()} compact /> : null)}
                        <StandingsTable
                            key={activePhase}
                            rows={rows}
                            advance={rows.length > (advance ?? Infinity) ? advance : null}
                            cutLabel={cutLabel}
                            calendar={cal}
                            caption={t('pro.posiciones.table.caption', { phase: t(`standings.${activePhase}`) })}
                        />
                        {matrix && hasH2H && pairs && (
                            <ProSection title={t('pro.posiciones.h2h.title')}>
                                <p className="mb-2 text-sm leading-snug text-muted">{t('pro.posiciones.h2h.lead')}</p>
                                <HeadToHead teams={h2hTeams} matrix={matrix} />
                                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-semibold text-muted" aria-hidden="true">
                                    <span className="flex items-center gap-1.5">
                                        <span className="h-3 w-3 rounded bg-[rgb(var(--pro-up)/0.45)]" />
                                        {t('pro.posiciones.h2h.won')}
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                        <span className="h-3 w-3 rounded bg-[rgb(var(--pro-down)/0.45)]" />
                                        {t('pro.posiciones.h2h.lost')}
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                        <span className="h-3 w-3 rounded bg-raised ring-1 ring-line/20" />
                                        {t('pro.posiciones.h2h.none')}
                                    </span>
                                </div>
                                <p className="mt-2 text-xs leading-snug text-muted">
                                    {pairs.pending === 0
                                        ? t('pro.posiciones.h2h.allMet', { count: pairs.pairs })
                                        : pairs.by
                                          ? t('pro.posiciones.h2h.pendingBy', { ...dayRangeText(today, pairs.by, i18n.language), count: pairs.pairs })
                                          : t('pro.posiciones.h2h.pendingCount', { count: pairs.pending })}
                                </p>
                            </ProSection>
                        )}
                        {cal && <DayNumbers calendar={cal} phase={activePhase} teams={teams} />}
                    </>
                ) : data?.type === 'wbc' ? (
                    <div className="space-y-4">
                        {Object.entries(data.pools).map(([pool, poolRows]) => {
                            const title = i18n.language.startsWith('en') ? pool : pool.replace(/^Pool\b/, 'Grupo');
                            return (
                                <section key={pool} aria-label={title}>
                                    <StandingsTable
                                        rows={poolRows}
                                        advance={poolRows.length > 2 ? 2 : null}
                                        cutLabel={t('standings.cutNext')}
                                        variant="pool"
                                        title={title}
                                        idPrefix={`pos-${pool.replace(/\W+/g, '-')}`}
                                        caption={t('pro.posiciones.table.caption', { phase: title })}
                                        actions={
                                            <button type="button" onClick={() => shareTable(poolRows, `${title} · ${season}`)} className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-raised hover:text-ink" aria-label={t('share.shareTable')}>
                                                <Share2 className="h-4 w-4" aria-hidden="true" />
                                            </button>
                                        }
                                    />
                                </section>
                            );
                        })}
                    </div>
                ) : data?.type === 'sdc' ? (
                    <StandingsTable rows={data.teams} advance={data.teams.length > 4 ? 4 : null} cutLabel={t('standings.cutNext')} calendar={cal} caption={t('pro.posiciones.table.caption', { phase: leagueName })} />
                ) : null}

                {data && <p className="text-xs text-muted">{t('pro.posiciones.source', { league: leagueName, season })}</p>}
            </div>
        </PullToRefresh>
    );
};
