import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { useLeague } from '../../../store/LeagueContext';
import { seasonLabel } from '../../../lib/format';
import { useProSeason, useProTeamStats } from '../../../lib/pro/liga';
import { LEAGUE_PHASES, tooEarly } from '../../../lib/pro/estadisticas';
import type { ProPhaseId, TeamHitting, TeamPitching, TeamStats } from '../../../types/pro-liga';
import type { StatsTeam } from '../../../lib/stats';
import { Chip, HBarChart, ModuleHeader, ProNote, ProSegmented, ScreenTitle, type HBarRow } from '../kit';
import { TeamLogo } from '../../ui/TeamLogo';
import { ErrorState, Skeleton } from '../../ui/States';
import { PullToRefresh } from '../../common/PullToRefresh';
import { ProStatsTabs, TEAMS_PATH } from './ProStatsTabs';
import { PhaseSelect } from './PhaseSelect';

type TeamRow = TeamStats['teams'][number];

interface Metric {
    key: string;
    group: 'hitting' | 'pitching';
    /** Valor del equipo */
    value: (h: TeamHitting, p: TeamPitching, fip: number | null) => number | null;
    /** Valor de la liga con las sumas de los equipos (no el promedio de promedios) */
    league: (rows: TeamRow[], fip: number | null) => number | null;
    write: (value: number) => string;
    lower?: boolean;
}

const sum = (rows: TeamRow[], pick: (row: TeamRow) => number | undefined | null) => rows.reduce((total, row) => total + (pick(row) ?? 0), 0);
const div = (num: number, den: number) => (den > 0 ? num / den : null);
const rate3 = (value: number) => value.toFixed(3).replace(/^0(?=\.)/, '');
const dec = (digits: number) => (value: number) => value.toFixed(digits);
const pct = (value: number) => `${(value * 100).toFixed(1)}%`;
const perTeam = (rows: TeamRow[], pick: (row: TeamRow) => number | undefined | null) => (rows.length ? sum(rows, pick) / rows.length : null);
const fipOf = (p: { hr: number; bb: number; hbp?: number; k: number; outs: number }, constant: number | null) =>
    constant === null || p.outs <= 0 ? null : (13 * p.hr + 3 * (p.bb + (p.hbp ?? 0)) - 2 * p.k) / (p.outs / 3) + constant;

const H = (row: TeamRow) => row.hitting;
const P = (row: TeamRow) => row.pitching;

export const TEAM_METRICS: Metric[] = [
    { key: 'avg', group: 'hitting', value: (h) => div(h.h, h.ab), league: (rows) => div(sum(rows, (r) => H(r)?.h), sum(rows, (r) => H(r)?.ab)), write: rate3 },
    {
        key: 'obp',
        group: 'hitting',
        value: (h) => div(h.h + h.bb + h.hbp, h.ab + h.bb + h.hbp + (h.sf ?? 0)),
        league: (rows) => div(sum(rows, (r) => (H(r) ? H(r)!.h + H(r)!.bb + H(r)!.hbp : 0)), sum(rows, (r) => (H(r) ? H(r)!.ab + H(r)!.bb + H(r)!.hbp + (H(r)!.sf ?? 0) : 0))),
        write: rate3
    },
    { key: 'slg', group: 'hitting', value: (h) => div(h.tb ?? 0, h.ab), league: (rows) => div(sum(rows, (r) => H(r)?.tb), sum(rows, (r) => H(r)?.ab)), write: rate3 },
    {
        key: 'ops',
        group: 'hitting',
        value: (h) => {
            const obp = div(h.h + h.bb + h.hbp, h.ab + h.bb + h.hbp + (h.sf ?? 0));
            const slg = div(h.tb ?? 0, h.ab);
            return obp === null || slg === null ? null : obp + slg;
        },
        league: (rows) => {
            const obp = div(sum(rows, (r) => (H(r) ? H(r)!.h + H(r)!.bb + H(r)!.hbp : 0)), sum(rows, (r) => (H(r) ? H(r)!.ab + H(r)!.bb + H(r)!.hbp + (H(r)!.sf ?? 0) : 0)));
            const slg = div(sum(rows, (r) => H(r)?.tb), sum(rows, (r) => H(r)?.ab));
            return obp === null || slg === null ? null : obp + slg;
        },
        write: rate3
    },
    { key: 'hr', group: 'hitting', value: (h) => h.hr, league: (rows) => perTeam(rows, (r) => H(r)?.hr), write: (value) => (Number.isInteger(value) ? String(value) : value.toFixed(1)) },
    { key: 'rpg', group: 'hitting', value: (h) => div(h.r, h.g), league: (rows) => div(sum(rows, (r) => H(r)?.r), sum(rows, (r) => H(r)?.g)), write: dec(2) },
    { key: 'sb', group: 'hitting', value: (h) => h.sb, league: (rows) => perTeam(rows, (r) => H(r)?.sb), write: (value) => (Number.isInteger(value) ? String(value) : value.toFixed(1)) },
    { key: 'kPct', group: 'hitting', value: (h) => div(h.k, h.pa), league: (rows) => div(sum(rows, (r) => H(r)?.k), sum(rows, (r) => H(r)?.pa)), write: pct, lower: true },
    { key: 'bbPct', group: 'hitting', value: (h) => div(h.bb, h.pa), league: (rows) => div(sum(rows, (r) => H(r)?.bb), sum(rows, (r) => H(r)?.pa)), write: pct },
    { key: 'era', group: 'pitching', value: (_, p) => div(27 * p.er, p.outs), league: (rows) => div(27 * sum(rows, (r) => P(r)?.er), sum(rows, (r) => P(r)?.outs)), write: dec(2), lower: true },
    { key: 'whip', group: 'pitching', value: (_, p) => div(3 * (p.h + p.bb), p.outs), league: (rows) => div(3 * sum(rows, (r) => (P(r) ? P(r)!.h + P(r)!.bb : 0)), sum(rows, (r) => P(r)?.outs)), write: dec(2), lower: true },
    { key: 'k', group: 'pitching', value: (_, p) => p.k, league: (rows) => perTeam(rows, (r) => P(r)?.k), write: (value) => (Number.isInteger(value) ? String(value) : value.toFixed(1)) },
    { key: 'k9', group: 'pitching', value: (_, p) => div(27 * p.k, p.outs), league: (rows) => div(27 * sum(rows, (r) => P(r)?.k), sum(rows, (r) => P(r)?.outs)), write: dec(2) },
    { key: 'bb9', group: 'pitching', value: (_, p) => div(27 * p.bb, p.outs), league: (rows) => div(27 * sum(rows, (r) => P(r)?.bb), sum(rows, (r) => P(r)?.outs)), write: dec(2), lower: true },
    { key: 'hr9', group: 'pitching', value: (_, p) => div(27 * p.hr, p.outs), league: (rows) => div(27 * sum(rows, (r) => P(r)?.hr), sum(rows, (r) => P(r)?.outs)), write: dec(2), lower: true },
    { key: 'sv', group: 'pitching', value: (_, p) => p.sv, league: (rows) => perTeam(rows, (r) => P(r)?.sv), write: (value) => (Number.isInteger(value) ? String(value) : value.toFixed(1)) },
    {
        key: 'fip',
        group: 'pitching',
        value: (_, p, fip) => fipOf(p, fip),
        league: (rows, fip) =>
            fipOf({ hr: sum(rows, (r) => P(r)?.hr), bb: sum(rows, (r) => P(r)?.bb), hbp: sum(rows, (r) => P(r)?.hbp), k: sum(rows, (r) => P(r)?.k), outs: sum(rows, (r) => P(r)?.outs) }, fip),
        write: dec(2),
        lower: true
    }
];

const PREVIEW = ['avg', 'ops', 'hr', 'era', 'whip', 'k'];

/** Filas de una métrica, del mejor al peor */
export const teamMetricRows = (data: TeamStats, metric: Metric) => {
    const fip = data.constants.fip ?? null;
    const rows = data.teams
        .filter((row) => row.hitting && row.pitching)
        .map((row) => ({ team: row.team, value: metric.value(row.hitting!, row.pitching!, fip) }))
        .filter((row): row is { team: StatsTeam; value: number } => row.value !== null && Number.isFinite(row.value));
    rows.sort((a, b) => (metric.lower ? a.value - b.value : b.value - a.value));
    return { rows, league: metric.league(data.teams, fip) };
};

const MetricCard: React.FC<{ data: TeamStats; metric: Metric }> = ({ data, metric }) => {
    const { t } = useTranslation();
    const { rows, league } = teamMetricRows(data, metric);
    if (!rows.length) return null;
    const bars: HBarRow[] = rows.map((row, index) => ({
        id: String(row.team.id),
        name: row.team.name,
        label: <TeamLogo team={{ ...row.team, name: row.team.abbrev }} size={22} />,
        value: row.value,
        display: metric.write(row.value),
        color: row.team.color,
        emphasis: index === 0
    }));
    return (
        <article className="rounded-card bg-surface p-3.5 shadow-card ring-1 ring-inset ring-line/[0.06]">
            <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[15px] font-black">{t(`pro.estadisticas.teams.metrics.${metric.key}.short`)}</h3>
                {league !== null && <span className="text-[11px] font-bold text-muted">{t('pro.estadisticas.teams.league', { value: metric.write(league) })}</span>}
            </div>
            <p className="mb-2.5 text-[11px] leading-snug text-muted">
                {t(`pro.estadisticas.teams.metrics.${metric.key}.long`)}
                {metric.lower && <b className="font-bold text-ink"> · {t('pro.estadisticas.teams.lower')}</b>}
            </p>
            <HBarChart
                rows={bars}
                label={t('pro.estadisticas.teams.chartAria', { metric: t(`pro.estadisticas.teams.metrics.${metric.key}.long`) })}
                center={league ?? undefined}
                lowerIsBetter={metric.lower}
                labelWidth={24}
                barClassName="h-2"
            />
        </article>
    );
};

interface TeamsPanelProps {
    /** Vista previa dentro de Estadísticas (6 métricas y «Abrir») */
    preview?: boolean;
    season?: number;
    phase?: ProPhaseId;
}

// Equipos del modo PRO: tarjetas por métrica con los 6 equipos en barras de su color, del mejor al peor. Cada barra
// sale del promedio de la liga (a la derecha, mejor). En Estadísticas va la vista previa; con ?vista=equipos (la
// pestaña «Equipos»), todo.
export const TeamsPanel: React.FC<TeamsPanelProps> = ({ preview = false, season: seasonProp, phase: phaseProp }) => {
    const { t } = useTranslation();
    const { activeLeague } = useLeague();
    const phases = LEAGUE_PHASES[activeLeague];
    // null = la temporada la decide la pantalla (la vigente, o la pasada si la vigente apenas empieza)
    const [seasonChoice, setSeasonChoice] = useState<number | null>(null);
    const [phaseChoice, setPhaseChoice] = useState<ProPhaseId>(phases[0]);
    const phase = preview ? phaseProp ?? phases[0] : phaseChoice;
    const overview = useProSeason(activeLeague, !preview);
    // Pestaña completa: con menos de 5 juegos por equipo en la vigente se ve la pasada completa (como Estadísticas)
    const base = useProTeamStats(activeLeague, undefined, undefined, !preview);
    const baseGames = base.data ? Math.max(0, ...base.data.teams.map((row) => row.hitting?.g ?? 0)) : 0;
    const autoPrevious = !preview && seasonChoice === null && !!base.data && !base.data.isPreviousSeason && tooEarly(baseGames);
    // La elegida a mano se respeta aunque sea la vigente con pocos juegos (sale con su nota de muestra pequeña)
    const season = preview ? seasonProp : seasonChoice !== null ? (seasonChoice === base.data?.season ? undefined : seasonChoice) : autoPrevious ? base.data!.season - 1 : undefined;
    const query = useProTeamStats(activeLeague, phase === phases[0] ? undefined : phase, season, preview || !base.isPending);
    const data = query.data;
    const metrics = useMemo(() => (preview ? TEAM_METRICS.filter((metric) => PREVIEW.includes(metric.key)).sort((a, b) => PREVIEW.indexOf(a.key) - PREVIEW.indexOf(b.key)) : TEAM_METRICS), [preview]);
    const phaseText = t(`pro.estadisticas.phases.${phase}`).toLowerCase();
    const seasonText = data ? seasonLabel(data.season, activeLeague) : '';
    const hasData = !!data && data.teams.some((row) => row.hitting && row.hitting.g > 0);

    if (preview) {
        if (!hasData) return null;
        return (
            <section aria-labelledby="pro-teams-preview" className="space-y-3 px-4">
                <ModuleHeader
                    id="pro-teams-preview"
                    title={
                        <span className="inline-flex items-center gap-2">
                            {t('pro.estadisticas.teams.title')}
                            <Chip tone="accent" className="h-5 px-2 text-[10px] tracking-[1px]">
                                {t('pro.estadisticas.teams.new')}
                            </Chip>
                        </span>
                    }
                    aside={
                        <Link to={TEAMS_PATH} className="-my-3 inline-flex h-11 items-center gap-0.5 text-[13px] font-bold text-accent-ink">
                            {t('pro.estadisticas.teams.open')}
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                    }
                />
                <p className="text-[13px] leading-snug text-muted">{t('pro.estadisticas.teams.previewIntro', { phase: phaseText, season: seasonText })}</p>
                <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
                    {metrics.map((metric) => (
                        <MetricCard key={metric.key} data={data!} metric={metric} />
                    ))}
                </div>
            </section>
        );
    }

    const current = overview.data?.season ?? data?.season;
    const groups: ('hitting' | 'pitching')[] = ['hitting', 'pitching'];
    const games = data ? Math.max(0, ...data.teams.map((row) => row.hitting?.g ?? 0)) : 0;
    // Vigente elegida a mano con menos de 5 juegos por equipo: se ve, pero con aviso
    const tiny = !autoPrevious && !!data && !data.isPreviousSeason && data.season === current && tooEarly(games) && games > 0;
    return (
        <PullToRefresh onRefresh={async () => { await query.refetch(); }}>
            <div className="space-y-4 pt-5">
                <div className="px-4">
                    <ProStatsTabs active="teams" />
                </div>
                <ScreenTitle className="px-4" eyebrow={[t(`leagues.${activeLeague}.name`), seasonText ? t('pro.estadisticas.seasonEyebrow', { season: seasonText }) : null, t(`pro.estadisticas.phases.${phase}`)].filter(Boolean).join(' · ')} title={t('pro.estadisticas.teams.title')} subtitle={t('pro.estadisticas.teams.intro')} />
                <div className="flex flex-wrap items-center gap-2 px-4">
                    {current && (
                        <ProSegmented<string>
                            className="min-w-[156px] flex-1"
                            track="surface"
                            label={t('statsPage.seasonPicker')}
                            value={String(data?.season ?? current)}
                            onChange={(value) => setSeasonChoice(Number(value))}
                            options={[current, current - 1].map((year) => ({ value: String(year), label: seasonLabel(year, activeLeague) }))}
                        />
                    )}
                    {phases.length > 1 && <PhaseSelect value={phase} phases={phases} onChange={setPhaseChoice} />}
                </div>
                {autoPrevious && data && (
                    <ProNote className="mx-4">
                        {t('pro.estadisticas.notes.autoPrevious', { count: baseGames, current: seasonLabel(base.data!.season, activeLeague), previous: seasonText, games })}
                    </ProNote>
                )}
                {tiny && (
                    <ProNote tone="warn" className="mx-4">
                        {t('pro.estadisticas.notes.tinySample', { count: games })}
                    </ProNote>
                )}
                {query.isPending ? (
                    <div className="grid grid-cols-2 gap-2 px-4" aria-busy="true">
                        {[0, 1, 2, 3].map((index) => (
                            <Skeleton key={index} className="h-56 rounded-card" />
                        ))}
                    </div>
                ) : query.isError && !data ? (
                    <div className="px-4">
                        <ErrorState error={query.error as Error} onRetry={() => query.refetch()} />
                    </div>
                ) : !hasData ? (
                    <p className="mx-4 rounded-card bg-surface px-4 py-8 text-center text-sm text-muted shadow-card">{t('pro.estadisticas.teams.empty', { phase: phaseText })}</p>
                ) : (
                    groups.map((group) => (
                        <section key={group} aria-labelledby={`pro-teams-${group}`} className="space-y-3 px-4">
                            <ModuleHeader id={`pro-teams-${group}`} title={t(`pro.estadisticas.teams.${group}`)} aside={t('pro.estadisticas.teams.games', { count: games })} />
                            <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
                                {metrics
                                    .filter((metric) => metric.group === group)
                                    .map((metric) => (
                                        <MetricCard key={metric.key} data={data!} metric={metric} />
                                    ))}
                            </div>
                        </section>
                    ))
                )}
                {hasData && <p className="px-4 text-[12px] text-muted">{t('pro.estadisticas.teams.note', { fip: data!.constants.fip !== null && data!.constants.fip !== undefined ? data!.constants.fip.toFixed(2) : '—' })}</p>}
            </div>
        </PullToRefresh>
    );
};
