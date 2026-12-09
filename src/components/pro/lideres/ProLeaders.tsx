import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { LeagueId } from '../../../types';
import type { ProPhaseId, ProPlayerRow } from '../../../types/pro-liga';
import type { PlayerPost } from '../../../share/render';
import { useProPlayers, useProStandings, useProTeamStats } from '../../../lib/pro/liga';
import {
    ADVANCED_CATEGORIES,
    LEADER_CATEGORIES,
    LEADER_GROUPS,
    ipFromOuts,
    isQualified,
    leadersSeason,
    qualifierMinimums,
    rankCategory,
    shortLabels,
    teamGamesOf,
    tripleCrown,
    type LeaderBoard,
    type LeaderContext,
    type LeaderGroupId
} from '../../../lib/pro/posiciones';
import { seasonLabel } from '../../../lib/format';
import { useLeague } from '../../../store/LeagueContext';
import { useShare } from '../../../share/ShareSheet';
import { ErrorState, OfflineState, Skeleton, waitingForNetwork } from '../../ui/States';
import { PullToRefresh } from '../../common/PullToRefresh';
import { StatsTabs } from '../../layout/StatsTabs';
import { PlayerSheet } from '../../stats/PlayerSheet';
import { MOTION_MS, ModuleHeader, ProButton, ProNote, ProSegmented, ScreenTitle, motionStyle, segmentedPanelProps, useFlip, useMotion } from '../kit';
import { LeaderCard } from './LeaderCard';
import { TripleCrown } from './TripleCrown';
import { AdvancedTable } from './AdvancedTable';
import { leaderDetail } from './detail';

const PHASES: Record<LeagueId, ProPhaseId[]> = {
    lidom: ['regular', 'roundRobin', 'final'],
    wbc: ['pool', 'quarterfinal', 'semifinal', 'final'],
    sdc: ['tournament']
};

const GROUPS: LeaderGroupId[] = ['power', 'contact', 'discipline', 'pitching', 'fantasy'];

// Líderes PRO: triple corona, selector de fase, tablero por grupos (Poder · Contacto · Disciplina · Pitcheo ·
// Fantasy) con tarjetas de 10 y las categorías avanzadas. Todo se calcula con las líneas de todos los peloteros
// (/v2/pro/players) y la regla de calificado de Estadísticas. Si la temporada nueva lleva muy pocos juegos, se ve la
// anterior completa y la pantalla lo dice (con un botón para ver la nueva igual).
export const ProLeaders: React.FC = () => {
    const { t } = useTranslation();
    const motion = useMotion();
    const { activeLeague } = useLeague();
    const share = useShare();
    const standings = useProStandings(activeLeague);
    const [preferCurrent, setPreferCurrent] = useState(false);
    const [phaseChoice, setPhaseChoice] = useState<ProPhaseId | null>(null);
    const [group, setGroup] = useState<LeaderGroupId>('power');
    const [open, setOpen] = useState<ProPlayerRow | null>(null);
    useEffect(() => {
        setPhaseChoice(null);
        setPreferCurrent(false);
    }, [activeLeague]);

    const choice = leadersSeason(standings.data, preferCurrent);
    const ready = !!choice || standings.isError;
    // La temporada vigente va sin `season` para compartir la caché con Estadísticas
    const seasonParam = choice && choice.season !== choice.current ? choice.season : undefined;
    const phases = PHASES[activeLeague];
    const firstPhase = phases[0];
    const lidomInfo = standings.data?.type === 'lidom' ? standings.data : null;
    const defaultPhase: ProPhaseId = lidomInfo && !seasonParam ? lidomInfo.activePhase : firstPhase;
    const phase = phaseChoice && phases.includes(phaseChoice) ? phaseChoice : defaultPhase;

    const players = useProPlayers(activeLeague, seasonParam, phase, ready);
    const regular = useProPlayers(activeLeague, seasonParam, firstPhase, ready);
    const phaseStats = useProTeamStats(activeLeague, phase, seasonParam, ready);
    const regularStats = useProTeamStats(activeLeague, firstPhase, seasonParam, ready);

    // Fases con juegos: en la temporada vigente de LIDOM lo dicen las posiciones; una pasada ya se jugó entera
    const played = (id: ProPhaseId) => {
        if (!lidomInfo || seasonParam || !lidomInfo.pro.phases) return true;
        const info = lidomInfo.pro.phases[id as 'regular' | 'roundRobin' | 'final'];
        return info ? info.played > 0 : true;
    };

    const shown = players.data;
    const teams = shown?.teams ?? regular.data?.teams ?? {};
    const season = shown?.season ?? regular.data?.season ?? choice?.season;
    const seasonText = season ? seasonLabel(season, activeLeague) : '';
    const leagueName = t(`leagues.${activeLeague}.name`);

    const boardOf = (rows: ProPlayerRow[], ids: (keyof typeof LEADER_CATEGORIES)[], context: LeaderContext, averages: Parameters<typeof rankCategory>[3]) =>
        ids.map((id) => rankCategory(rows, LEADER_CATEGORIES[id], context, averages));

    const phaseContext: LeaderContext = useMemo(() => ({ teamGames: teamGamesOf(shown?.players ?? []), fip: phaseStats.data?.constants.fip ?? null }), [shown, phaseStats.data]);
    const regularContext: LeaderContext = useMemo(() => ({ teamGames: teamGamesOf(regular.data?.players ?? []), fip: regularStats.data?.constants.fip ?? null }), [regular.data, regularStats.data]);

    const boards = useMemo(
        () => (shown ? boardOf(shown.players, LEADER_GROUPS[group], phaseContext, phaseStats.data?.averages) : []),
        [shown, group, phaseContext, phaseStats.data] // eslint-disable-line react-hooks/exhaustive-deps
    );
    const crown = useMemo(() => {
        if (!regular.data) return null;
        const rows = regular.data.players;
        const hitting = boardOf(rows, ['avg', 'hr', 'rbi'], regularContext, regularStats.data?.averages) as [LeaderBoard, LeaderBoard, LeaderBoard];
        const pitching = boardOf(rows, ['w', 'k', 'era'], regularContext, regularStats.data?.averages) as [LeaderBoard, LeaderBoard, LeaderBoard];
        const qualified = rows.filter((row) => !!row.hitting && row.hitting.pa > 0 && isQualified(row, 'B', regularContext.teamGames));
        return { hitting, pitching, qualified };
    }, [regular.data, regularContext, regularStats.data]); // eslint-disable-line react-hooks/exhaustive-deps
    const advanced = useMemo(() => (regular.data ? boardOf(regular.data.players, ADVANCED_CATEGORIES, regularContext, regularStats.data?.averages) : []), [regular.data, regularContext, regularStats.data]); // eslint-disable-line react-hooks/exhaustive-deps

    // Rótulos cortos sin confusiones entre los que se ven: las tarjetas del grupo, la triple corona y las avanzadas
    const labels = useMemo(() => {
        const people: ProPlayerRow[] = boards.flatMap((board) => board.leaders.map((item) => item.row));
        if (crown) {
            for (const board of [...crown.hitting, ...crown.pitching]) people.push(...board.leaders.filter((item) => item.rank === 1).map((item) => item.row));
            people.push(...tripleCrown(crown.hitting).inAll);
        }
        for (const board of advanced) people.push(...board.leaders.slice(0, 2).map((item) => item.row));
        return shortLabels(people);
    }, [boards, crown, advanced]);
    const label = (row: ProPlayerRow) => labels.get(row.id) ?? row.name;

    // Al cambiar de grupo las tarjetas no se vuelven a montar: cada puesto de la rejilla se queda y, si la altura de
    // las de arriba cambia, se desliza a su lugar nuevo (FLIP) mientras el contenido entra con un fundido
    const flip = useFlip<HTMLDivElement>(`${phase}|${group}|${boards.map((board) => `${board.category.id}:${board.leaders.length}:${board.tiedOut.length}`).join(',')}`);

    // La final del Clásico no es una «serie»
    const phaseName = (id: ProPhaseId) => (id === 'final' && activeLeague !== 'lidom' ? t('pro.lideres.phases.championship') : t(`pro.lideres.phases.${id}`));
    const shortPhase = (id: ProPhaseId) => t(`pro.lideres.phasesShort.${id}`);
    const minimums = qualifierMinimums(regularContext.teamGames);

    const shareBoard = (board: LeaderBoard) => {
        const first = board.leaders[0];
        if (!first) return;
        const team = first.row.teamId !== null ? teams[first.row.teamId] : undefined;
        const title = t(`pro.lideres.categories.${board.category.id}.title`);
        const data: PlayerPost = {
            kind: 'player',
            personId: first.row.id,
            name: first.row.name,
            teamId: first.row.teamId,
            teamName: team?.name ?? '',
            teamAbbrev: team?.abbrev ?? '',
            color: team?.color ?? '#2563eb',
            value: first.display,
            label: `${title} · ${phaseName(phase)}`,
            context: t('share.rankIn', { rank: first.rank, league: leagueName, season: seasonText }),
            detail: leaderDetail(board.category.id, first.row, t) || undefined,
            league: leagueName
        };
        share({ data, fileName: `el-play-${title}-${first.row.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'), text: `${first.row.name} · ${title} ${first.display} · El Play` });
    };

    const loading = !ready || players.isPending;
    const failed = players.isError && !shown;

    return (
        <PullToRefresh
            onRefresh={async () => {
                await Promise.all([standings.refetch(), players.refetch(), regular.refetch(), phaseStats.refetch(), regularStats.refetch()]);
            }}
        >
            <div className="space-y-4 px-4 pb-6 pt-5">
                <StatsTabs active="leaders" />
                <ScreenTitle eyebrow={`${leagueName}${seasonText ? ` · ${t('common.season', { season: seasonText })}` : ''}`} title={t('leaders.title')} />

                {choice?.thin && choice.games !== null && (
                    <ProNote title={t(choice.fallback ? 'pro.lideres.fallback.title' : 'pro.lideres.current.title', { current: seasonLabel(choice.current, activeLeague), count: choice.games })}>
                        {choice.fallback
                            ? // Sin las líneas (cargando o con error) no se sabe cuántos juegos tuvo: la frase va sin el número
                              regularContext.teamGames > 0
                                ? t('pro.lideres.fallback.body', { season: seasonLabel(choice.season, activeLeague), games: regularContext.teamGames })
                                : t('pro.lideres.fallback.bodyNoGames', { season: seasonLabel(choice.season, activeLeague) })
                            : t('pro.lideres.current.body')}
                        <br />
                        <ProButton
                            variant="ghost"
                            className="-mb-2 -ml-3 h-11 px-3"
                            onClick={() => {
                                setPreferCurrent((value) => !value);
                                setPhaseChoice(null);
                            }}
                        >
                            {choice.fallback ? t('pro.lideres.fallback.show', { current: seasonLabel(choice.current, activeLeague) }) : t('pro.lideres.current.back', { season: seasonLabel(choice.current - 1, activeLeague) })}
                        </ProButton>
                    </ProNote>
                )}
                {!choice?.thin && shown?.isPreviousSeason && <ProNote>{t('leaders.previousSeason')}</ProNote>}

                {waitingForNetwork(players) ? (
                    <OfflineState />
                ) : loading ? (
                    <div className="space-y-3" aria-busy="true">
                        <Skeleton className="h-[380px] rounded-card" />
                        <Skeleton className="h-11 rounded-full" />
                        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                            <Skeleton className="h-[480px] rounded-[20px]" />
                            <Skeleton className="h-[480px] rounded-[20px]" />
                        </div>
                    </div>
                ) : failed ? (
                    <ErrorState error={players.error} onRetry={() => players.refetch()} />
                ) : (
                    <>
                        {crown && (
                            <TripleCrown
                                hitting={crown.hitting}
                                pitching={crown.pitching}
                                qualified={crown.qualified}
                                context={regularContext}
                                teams={regular.data?.teams ?? teams}
                                aside={`${shortPhase(firstPhase)} ${seasonText}`}
                                onOpen={setOpen}
                                label={label}
                            />
                        )}

                        {/* Las pestañas de fase controlan el tablero (la corona y las avanzadas son siempre de la regular) */}
                        <div className="space-y-4" {...(phases.length > 1 ? segmentedPanelProps('lid-fase', phase) : {})}>
                        {phases.length > 1 && (
                            <ProSegmented
                                value={phase}
                                onChange={(next) => setPhaseChoice(next)}
                                label={t('pro.lideres.phasesLabel')}
                                track="surface"
                                options={phases.map((id) => ({ value: id, label: phaseName(id), disabled: !played(id), ariaLabel: played(id) ? undefined : t('pro.lideres.phaseEmpty', { phase: phaseName(id) }) }))}
                                idPrefix="lid-fase"
                            />
                        )}
                        {/* Los cinco grupos caben a 390 px como en el diseño (8 px por lado); más angosto, la franja se desliza */}
                        <ProSegmented value={group} onChange={setGroup} label={t('pro.lideres.groupsLabel')} track="surface" fill={false} idPrefix="lid-grupo" className="[&>button]:!px-2" options={GROUPS.map((id) => ({ value: id, label: t(`pro.lideres.groups.${id}`) }))} />

                        <section {...segmentedPanelProps('lid-grupo', group)} aria-label={t('pro.lideres.board.title', { phase: phaseName(phase), group: t(`pro.lideres.groups.${group}`) })}>
                            <ModuleHeader title={t('pro.lideres.board.title', { phase: phaseName(phase), group: t(`pro.lideres.groups.${group}`) })} aside={t('pro.lideres.board.top')} className="mb-3" />
                            {shown && shown.players.length === 0 ? (
                                <ProNote tone="neutral">{t('pro.lideres.board.phaseEmpty')}</ProNote>
                            ) : (
                                <div key={`${phase}-${seasonParam ?? 'actual'}`} className={`grid grid-cols-1 items-start gap-3 min-[360px]:grid-cols-2 ${motion.animate ? 'pro-anim-fade' : ''}`}>
                                    {boards.map((board, index) => (
                                        <div key={index} ref={flip(index)} className="min-w-0">
                                            <div key={board.category.id} className={motion.animate ? 'pro-anim-fade' : ''} style={motionStyle(motion, MOTION_MS.flip, index, 40)}>
                                                <LeaderCard board={board} teams={teams} onOpen={setOpen} onShare={shareBoard} label={label} />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                        </div>

                        <AdvancedTable
                            boards={advanced}
                            teams={regular.data?.teams ?? teams}
                            aside={t('pro.lideres.advanced.aside', { phase: t(`pro.lideres.phasesOf.${firstPhase}`) })}
                            caption={t('pro.lideres.advanced.caption', { phase: phaseName(firstPhase), season: seasonText })}
                            fip={regularContext.fip}
                            onOpen={setOpen}
                            label={label}
                        />

                        <ProNote tone="neutral">
                            {t('pro.lideres.qualified', { pa: minimums.pa, ip: ipFromOuts(minimums.outs).replace(/\.0$/, '') })}
                            {regularContext.fip !== null && ` ${t('pro.lideres.fipNote', { league: leagueName, season: seasonText, c: regularContext.fip.toFixed(2) })}`}
                        </ProNote>
                        <p className="text-xs text-muted">{t('pro.lideres.source', { league: leagueName, season: seasonText })}</p>
                    </>
                )}
            </div>
            {open && (
                <PlayerSheet
                    id={open.id}
                    name={open.name}
                    team={open.teamId !== null ? { id: open.teamId, logo: teams[open.teamId]?.logo ?? null, color: teams[open.teamId]?.color ?? null } : null}
                    season={seasonParam}
                    onClose={() => setOpen(null)}
                />
            )}
        </PullToRefresh>
    );
};
