import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Search, X } from 'lucide-react';
import { useLeague } from '../../../store/LeagueContext';
import { seasonLabel } from '../../../lib/format';
import { normalize, teamGamesOf, minPlateAppearances } from '../../../lib/stats';
import { numOf } from '../../../lib/advanced';
import { useProPlayers, useProTeamStats } from '../../../lib/pro/liga';
import {
    LEAGUE_PHASES,
    STATS_VIEWS,
    columnOf,
    columnStandings,
    contextOf,
    minOutsPro,
    minRelieverGames,
    poolOf,
    shortNames,
    sortPool,
    tooEarly,
    type Role,
    type Standing
} from '../../../lib/pro/estadisticas';
import type { ProPhaseId } from '../../../types/pro-liga';
import { Chip, ChipButton, ChipRow, GlossaryButton, ModuleHeader, ProButton, ProNote, ProSegmented, ScreenTitle, StatTile, segmentedPanelProps } from '../kit';
import { PullToRefresh } from '../../common/PullToRefresh';
import { ErrorState, OfflineState, Skeleton, waitingForNetwork } from '../../ui/States';
import { TeamLogo } from '../../ui/TeamLogo';
import { PlayerSheet } from '../../stats/PlayerSheet';
import { StatsTable, type StatsTableSort } from '../StatsTable';
import { LeadCard } from './LeadCard';
import { PercentileLegend } from './PercentileLegend';
import { ProfileScatter } from './ProfileScatter';
import { CompareCard } from './CompareCard';
import { TeamsPanel } from './TeamsPanel';
import { FieldingPanel } from './FieldingPanel';
import { ProStatsTabs } from './ProStatsTabs';
import { PhaseSelect } from './PhaseSelect';
import { useGlossary } from './glossary';
import { TONE_TEXT } from './tones';

const TOP = 10;

// Estadísticas del modo PRO: buscar, filtrar por rol, equipo, temporada y fase; vistas de columnas pintadas por
// percentil; perfil en dispersión; cara a cara de dos peloteros y la vista previa de Equipos (?vista=equipos la abre).
export const StatsPro: React.FC = () => {
    const { t } = useTranslation();
    const { activeLeague } = useLeague();
    const [params, setParams] = useSearchParams();
    const navigate = useNavigate();
    const location = useLocation();
    const phases = LEAGUE_PHASES[activeLeague];
    const [role, setRole] = useState<Role>('B');
    const [viewKey, setViewKey] = useState<Record<Role, string>>({ B: 'clasico', P: 'clasico' });
    const [sort, setSort] = useState<StatsTableSort | null>(null);
    const [teamId, setTeamId] = useState<number | null>(null);
    const [search, setSearch] = useState('');
    const [seasonChoice, setSeasonChoice] = useState<number | undefined>(undefined);
    const [phase, setPhase] = useState<ProPhaseId>(phases[0]);
    const [expanded, setExpanded] = useState(false);
    const teamsView = params.get('vista') === 'equipos';

    useEffect(() => {
        setSeasonChoice(undefined);
        setTeamId(null);
        setPhase(LEAGUE_PHASES[activeLeague][0]);
    }, [activeLeague]);
    useEffect(() => setExpanded(false), [role, teamId, phase, seasonChoice, viewKey]);

    // La primera fase de la temporada vigente decide si hay muestra: con menos de 5 juegos se ve la pasada completa
    const primaryPhase = phases[0];
    const current = useProPlayers(activeLeague);
    const currentData = current.data;
    const currentGames = currentData ? teamGamesOf(currentData.players) : 0;
    const autoPrevious = seasonChoice === undefined && !!currentData && !currentData.isPreviousSeason && currentData.season === currentData.currentSeason && tooEarly(currentGames) && currentData.seasons.includes(currentData.currentSeason - 1);
    const season = seasonChoice ?? (autoPrevious ? currentData!.currentSeason - 1 : undefined);
    const phaseParam = phase === primaryPhase ? undefined : phase;
    // Solo hace falta otra lectura si se ve otra temporada o fase (si no, es la misma de arriba)
    const other = season !== undefined || phaseParam !== undefined;
    const query = useProPlayers(activeLeague, season, phaseParam, other);
    const data = other ? query.data : currentData;
    const active = other ? query : current;
    const teamStats = useProTeamStats(activeLeague, phaseParam, data?.season, !!data);
    const ctx = useMemo(() => contextOf(teamStats.data), [teamStats.data]);

    const views = STATS_VIEWS[role];
    const view = views.find((item) => item.key === viewKey[role]) ?? views[0];
    const teamGames = useMemo(() => (data ? teamGamesOf(data.players) : 0), [data]);
    const fullPool = useMemo(() => (data ? poolOf(data.players, view.pool, teamGames) : []), [data, view.pool, teamGames]);
    const pool = useMemo(() => (teamId === null ? fullPool : fullPool.filter((row) => row.teamId === teamId)), [fullPool, teamId]);
    const names = useMemo(() => shortNames(data?.players ?? []), [data?.players]);

    // Percentiles de cada columna de la vista contra todo el grupo (no solo el equipo elegido)
    const standings = useMemo(() => {
        const out: Record<string, Map<number, Standing>> = {};
        for (const key of view.cols) out[key] = columnStandings(fullPool, columnOf(role, key), ctx);
        return out;
    }, [fullPool, view.cols, role, ctx]);

    const sortKey = sort && view.cols.includes(sort.key) ? sort.key : view.sort;
    const sortColumn = columnOf(role, sortKey);
    const sortAsc = sort && sort.key === sortKey ? sort.asc : !!sortColumn.asc;
    const sorted = useMemo(() => sortPool(pool, sortColumn, sortAsc, ctx, columnOf(role, view.sort)), [pool, sortColumn, sortAsc, ctx, role, view.sort]);
    const sortStandings = useMemo(() => (standings[sortKey] ? standings[sortKey] : columnStandings(fullPool, sortColumn, ctx)), [standings, sortKey, fullPool, sortColumn, ctx]);

    const needle = normalize(search.trim());
    const match = needle.length >= 2 ? sorted.find((row) => normalize(row.name).includes(needle)) ?? null : null;
    // Calificado, pero de otro equipo que el del filtro: se dice dónde está (no que no califica)
    const elsewhere = needle.length >= 2 && !match && teamId !== null ? fullPool.find((row) => normalize(row.name).includes(needle)) ?? null : null;
    const elsewhereTeam = elsewhere?.teamId && data ? data.teams[elsewhere.teamId] : undefined;
    // Si no está entre los calificados, se ofrece su ficha igual (cualquier pelotero de la liga)
    const others = useMemo(
        () => (needle.length >= 2 && !match && !elsewhere ? (data?.players ?? []).filter((row) => row.role === role && normalize(row.name).includes(needle)).slice(0, 4) : []),
        [needle, match, elsewhere, data?.players, role]
    );

    const viewingId = Number(params.get('jugador')) || null;
    const viewing = viewingId ? data?.players.find((row) => row.id === viewingId) : undefined;
    const open = (row: { id: number }) => setParams((now) => ({ ...Object.fromEntries(now), jugador: String(row.id) }), { replace: false, state: { playerSheet: true } });
    const dropPlayer = () =>
        setParams(
            (now) => {
                const next = new URLSearchParams(now);
                next.delete('jugador');
                return next;
            },
            { replace: true }
        );
    const close = () => {
        if ((location.state as { playerSheet?: boolean } | null)?.playerSheet) navigate(-1);
        else dropPlayer();
    };

    const toggleSort = (key: string) => {
        const column = columnOf(role, key);
        setSort((now) => (now && now.key === key ? { key, asc: !now.asc } : key === sortKey ? { key, asc: !sortAsc } : { key, asc: !!column.asc }));
    };
    const changeRole = (next: Role) => {
        setRole(next);
        setSort(null);
    };

    const glossary = useGlossary(role);
    const seasonText = data ? seasonLabel(data.season, activeLeague) : '';
    const eyebrow = [t(`leagues.${activeLeague}.name`), data ? t('pro.estadisticas.seasonEyebrow', { season: seasonText }) : null, t(`pro.estadisticas.phases.${phase}`)].filter(Boolean).join(' · ');
    const teams = useMemo(() => Object.values(data?.teams ?? {}).sort((a, b) => a.abbrev.localeCompare(b.abbrev)), [data?.teams]);
    const viewLabel = t(`pro.estadisticas.views.${view.key}`);
    const poolNoun = view.pool === 'batters' ? 'batters' : view.pool === 'relievers' ? 'relievers' : 'pitchers';
    const rule =
        view.pool === 'batters'
            ? t('pro.estadisticas.rule.batters', { pa: minPlateAppearances(teamGames), count: teamGames })
            : view.pool === 'relievers'
              ? t('pro.estadisticas.rule.relievers', { games: minRelieverGames(teamGames) })
              : t('pro.estadisticas.rule.pitchers', { ip: Math.round(minOutsPro(teamGames) / 3), count: teamGames });

    // Las 5 vistas del diseño (4 en pitcheo) caben en 390 px; la defensa va en su propio módulo, al final
    const viewOptions = views.map((item) => ({ value: item.key, label: t(`pro.estadisticas.views.${item.key}`) }));

    if (teamsView) return <TeamsPanel />;

    return (
        <PullToRefresh onRefresh={async () => { await Promise.all([active.refetch(), teamStats.refetch()]); }}>
            <div className="space-y-4 pt-5">
                <div className="px-4">
                    <ProStatsTabs active="stats" />
                </div>
                <ScreenTitle
                    className="px-4"
                    eyebrow={eyebrow}
                    title={t('statsPage.title')}
                    subtitle={t('pro.estadisticas.intro')}
                    actions={<GlossaryButton title={t('pro.estadisticas.glossaryTitle')} entries={glossary} intro={t('pro.estadisticas.glossaryIntro')} />}
                />

                {/* Buscar y filtrar */}
                <div className="space-y-3 px-4">
                    <label className="flex h-12 items-center gap-2 rounded-2xl bg-surface px-4 shadow-card ring-1 ring-inset ring-line/[0.06] focus-within:ring-2 focus-within:ring-[rgb(var(--pro-grad-2))]">
                        <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                        <span className="sr-only">{t('statsPage.search')}</span>
                        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('statsPage.search')} enterKeyHint="search" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
                        {needle.length >= 2 && (
                            <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-bold text-accent-ink" aria-live="polite">
                                {match ? t('pro.estadisticas.search.found') : elsewhere ? t('pro.estadisticas.search.elsewhereBadge', { team: elsewhereTeam?.abbrev ?? '' }) : t('pro.estadisticas.search.none')}
                            </span>
                        )}
                        {search && (
                            <button type="button" onClick={() => setSearch('')} className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted" aria-label={t('statsPage.clear')}>
                                <X className="h-4 w-4" />
                            </button>
                        )}
                    </label>
                    <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-[1.3fr_1fr]">
                        <ProSegmented<Role>
                            label={t('statsPage.role')}
                            value={role}
                            onChange={changeRole}
                            track="surface"
                            options={[
                                { value: 'B', label: t('statsPage.batters') },
                                { value: 'P', label: t('statsPage.pitchers') }
                            ]}
                        />
                        {currentData && (
                            <ProSegmented<string>
                                label={t('statsPage.seasonPicker')}
                                value={String(data?.season ?? currentData.season)}
                                onChange={(value) => setSeasonChoice(Number(value))}
                                track="surface"
                                options={currentData.seasons.slice(0, 2).map((year) => ({ value: String(year), label: seasonLabel(year, activeLeague) }))}
                            />
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-2 px-4">
                    {phases.length > 1 && <PhaseSelect value={phase} phases={phases} onChange={setPhase} />}
                    {teams.length > 1 && (
                        <ChipRow label={t('statsPage.filterTeam')} bleed={false} className="-mr-4 flex-1 pr-4">
                            <ChipButton active={teamId === null} onClick={() => setTeamId(null)}>
                                {t('statsPage.allTeams')}
                            </ChipButton>
                            {teams.map((team) => (
                                <ChipButton key={team.id} active={teamId === team.id} onClick={() => setTeamId(teamId === team.id ? null : team.id)} icon={<TeamLogo team={{ ...team, name: team.abbrev }} size={24} />} className="pl-1.5">
                                    {team.abbrev}
                                </ChipButton>
                            ))}
                        </ChipRow>
                    )}
                </div>

                {autoPrevious && currentData && data && (
                    <ProNote className="mx-4">
                        {t('pro.estadisticas.notes.autoPrevious', {
                            count: currentGames,
                            current: seasonLabel(currentData.currentSeason, activeLeague),
                            previous: seasonText,
                            games: teamGames
                        })}
                    </ProNote>
                )}
                {!autoPrevious && data?.isPreviousSeason && <ProNote className="mx-4">{t('statsPage.previousSeason')}</ProNote>}
                {!autoPrevious && data && !data.isPreviousSeason && data.season === data.currentSeason && tooEarly(teamGames) && teamGames > 0 && (
                    <ProNote tone="warn" className="mx-4">
                        {t('pro.estadisticas.notes.tinySample', { count: teamGames })}
                    </ProNote>
                )}

                {waitingForNetwork(active) ? (
                    <div className="px-4">
                        <OfflineState />
                    </div>
                ) : !data && active.isPending ? (
                    <div className="space-y-3 px-4" aria-busy="true">
                        <Skeleton className="h-48 rounded-card" />
                        <Skeleton className="h-96 rounded-card" />
                    </div>
                ) : !data ? (
                    <div className="px-4">
                        <ErrorState error={active.error as Error} onRetry={() => active.refetch()} />
                    </div>
                ) : (
                    <>
                        {sorted.length > 0 && (
                            <LeadCard
                                role={role}
                                view={view}
                                row={match ?? sorted[0]}
                                rank={sorted.indexOf(match ?? sorted[0]) + 1}
                                isSearch={!!match}
                                teamAbbrev={teamId !== null ? data.teams[teamId]?.abbrev ?? null : null}
                                team={(match ?? sorted[0]).teamId ? data.teams[(match ?? sorted[0]).teamId!] : undefined}
                                sortKey={sortKey}
                                sortStanding={sortStandings.get((match ?? sorted[0]).id)}
                                standings={standings}
                                ctx={ctx}
                                onOpen={open}
                            />
                        )}

                        <section aria-labelledby="pro-stats-table" className="space-y-3 px-4">
                            <ModuleHeader id="pro-stats-table" title={t(`pro.estadisticas.table.title_${poolNoun}`, { count: fullPool.length })} />
                            <p className="text-[12px] text-muted">{rule}</p>
                            <ProSegmented
                                value={view.key}
                                onChange={(value) => {
                                    setViewKey((now) => ({ ...now, [role]: value }));
                                    setSort(null);
                                }}
                                options={viewOptions}
                                label={t('pro.estadisticas.viewsLabel')}
                                variant="gradient"
                                idPrefix="pro-stats-view"
                            />
                            <div {...segmentedPanelProps('pro-stats-view', view.key)}>
                                {/* overflow-clip (no hidden): con hidden la cabecera fija de la tabla no se pegaría arriba */}
                                <div className="overflow-clip rounded-card bg-surface shadow-card ring-1 ring-inset ring-line/[0.06]">
                                    {sorted.length ? (
                                        <StatsTable
                                            role={role}
                                            view={view}
                                            rows={sorted}
                                            standings={standings}
                                            ctx={ctx}
                                            teams={data.teams}
                                            names={names}
                                            sort={{ key: sortKey, asc: sortAsc }}
                                            onSort={toggleSort}
                                            match={match}
                                            limit={expanded ? null : TOP}
                                            onOpen={open}
                                            label={t('pro.estadisticas.table.caption', {
                                                role: t(role === 'B' ? 'statsPage.batters' : 'statsPage.pitchers'),
                                                view: viewLabel,
                                                column: t(`pro.estadisticas.cols.${sortKey}.long`)
                                            })}
                                        />
                                    ) : (
                                        <p className="px-4 py-8 text-center text-sm text-muted">{t(`pro.estadisticas.table.empty_${poolNoun}`)}</p>
                                    )}
                                    {elsewhere ? (
                                        <div className="border-t border-line/[0.08] px-3 py-3">
                                            <p className="text-[13px] text-muted">{t('pro.estadisticas.search.elsewhere', { name: elsewhere.name, team: elsewhereTeam?.abbrev ?? '', filter: teamId !== null ? data.teams[teamId]?.abbrev ?? '' : '' })}</p>
                                            <div className="mt-2 flex flex-wrap gap-2">
                                                <ProButton variant="soft" onClick={() => setTeamId(null)}>
                                                    {t('pro.estadisticas.search.clearTeam')}
                                                </ProButton>
                                                <ProButton variant="soft" onClick={() => open(elsewhere)} icon={<ChevronRight className="h-4 w-4" />}>
                                                    {t('pro.estadisticas.search.openOther', { name: elsewhere.name })}
                                                </ProButton>
                                            </div>
                                        </div>
                                    ) : (
                                        needle.length >= 2 &&
                                        !match && (
                                            <div className="border-t border-line/[0.08] px-3 py-3">
                                                <p className="text-[13px] text-muted">{t(`pro.estadisticas.search.notInPool_${poolNoun}`, { q: search.trim() })}</p>
                                                {others.length > 0 && (
                                                    <ul className="mt-2 flex flex-wrap gap-2">
                                                        {others.map((row) => (
                                                            <li key={row.id}>
                                                                <ProButton variant="soft" onClick={() => open(row)} icon={<ChevronRight className="h-4 w-4" />}>
                                                                    {t('pro.estadisticas.search.openOther', { name: row.name })}
                                                                </ProButton>
                                                            </li>
                                                        ))}
                                                    </ul>
                                                )}
                                            </div>
                                        )
                                    )}
                                    <div className="space-y-3 border-t border-line/[0.08] px-3 py-3">
                                        <p className="text-[12px] leading-snug text-muted">
                                            {t(`pro.estadisticas.viewNotes.${role}_${view.key}`, { fip: ctx?.fipConstant !== null && ctx?.fipConstant !== undefined ? ctx.fipConstant.toFixed(2) : '—', season: seasonText })}
                                        </p>
                                        <PercentileLegend />
                                        <p className="text-[11px] text-muted">{t('pro.estadisticas.table.neutral')}</p>
                                        {!ctx && !teamStats.isPending && (
                                            <p className="text-[11px]" style={{ color: TONE_TEXT.warn }}>
                                                {t('pro.estadisticas.notes.noLeague')}
                                            </p>
                                        )}
                                        {sorted.length > TOP && (
                                            <ProButton block onClick={() => setExpanded((now) => !now)} icon={<ChevronRight className={`h-4 w-4 transition-transform ${expanded ? '-rotate-90' : ''}`} />}>
                                                {expanded ? t('pro.estadisticas.table.less') : t(`pro.estadisticas.table.all_${poolNoun}`, { count: sorted.length })}
                                            </ProButton>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </section>

                        <LeagueTiles role={role} season={seasonText} averages={teamStats.data?.averages ?? null} />

                        {view.pool !== 'relievers' && fullPool.length >= 3 && (
                            <ProfileScatter
                                role={role}
                                pool={fullPool}
                                teams={data.teams}
                                names={names}
                                teamId={teamId}
                                match={match}
                                season={seasonText}
                                averages={teamStats.data?.averages ?? null}
                                onOpen={open}
                            />
                        )}

                        {fullPool.length >= 2 && (
                            <CompareCard role={role} pool={view.pool === 'relievers' ? poolOf(data.players, 'pitchers', teamGames) : fullPool} teams={data.teams} names={names} match={match} ctx={ctx} season={seasonText} league={t(`leagues.${activeLeague}.name`)} />
                        )}

                        <TeamsPanel preview season={data.season} phase={phase} />

                        {/* Extra (no está en el diseño): la defensa por posición que MLB da de LIDOM, en su propio módulo */}
                        {role === 'B' && (
                            <section aria-labelledby="pro-stats-fielding" className="space-y-3 px-4">
                                <ModuleHeader
                                    id="pro-stats-fielding"
                                    title={
                                        <span className="inline-flex items-center gap-2">
                                            {t('pro.estadisticas.fielding.title')}
                                            <Chip tone="accent" className="h-5 px-2 text-[10px] tracking-[1px]">
                                                {t('pro.estadisticas.teams.new')}
                                            </Chip>
                                        </span>
                                    }
                                />
                                <FieldingPanel league={activeLeague} season={data.season} phase={phase} teamId={teamId} search={needle} names={names} teamGames={teamGames} onOpen={open} />
                            </section>
                        )}
                    </>
                )}
            </div>

            {viewingId && (
                <PlayerSheet
                    key={viewingId}
                    id={viewingId}
                    name={viewing?.name ?? ''}
                    team={viewing?.teamId && data?.teams[viewing.teamId] ? { id: viewing.teamId, logo: data.teams[viewing.teamId].logo, color: data.teams[viewing.teamId].color } : null}
                    season={data && data.season !== data.currentSeason ? data.season : undefined}
                    onClose={close}
                    onOpenGame={dropPlayer}
                />
            )}
        </PullToRefresh>
    );
};

/** Los promedios de la liga que son la base de OPS+ (bateo) o de EFE+ (pitcheo) */
const LeagueTiles: React.FC<{ role: Role; season: string; averages: { obp: string | null; slg: string | null; avg: string | null; era: string | null; pitchingKPct: number | null; pitchingBbPct: number | null } | null }> = ({ role, season, averages }) => {
    const { t } = useTranslation();
    if (!averages) return null;
    const tiles =
        role === 'B'
            ? [
                  { value: averages.obp, label: t('pro.estadisticas.league.obp') },
                  { value: averages.slg, label: t('pro.estadisticas.league.slg') },
                  { value: averages.avg, label: t('pro.estadisticas.league.avg') }
              ]
            : [
                  { value: averages.era, label: t('pro.estadisticas.league.era') },
                  { value: averages.pitchingKPct !== null ? `${averages.pitchingKPct.toFixed(1)}%` : null, label: t('pro.estadisticas.league.kPct') },
                  { value: averages.pitchingBbPct !== null ? `${averages.pitchingBbPct.toFixed(1)}%` : null, label: t('pro.estadisticas.league.bbPct') }
              ];
    if (tiles.every((tile) => tile.value === null || numOf(tile.value) === null)) return null;
    return (
        <section aria-labelledby="pro-stats-league" className="space-y-3 px-4">
            <ModuleHeader id="pro-stats-league" title={t(role === 'B' ? 'pro.estadisticas.league.titleB' : 'pro.estadisticas.league.titleP', { season })} />
            <div className="grid grid-cols-3 gap-2">
                {tiles.map((tile) => (
                    <StatTile key={tile.label} value={tile.value ?? '—'} label={tile.label} size="sm" />
                ))}
            </div>
        </section>
    );
};

