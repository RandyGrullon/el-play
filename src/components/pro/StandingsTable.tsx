import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Star } from 'lucide-react';
import type { ProStandingRow, SeasonCalendar, SplitType } from '../../types/pro-liga';
import { teamDisplayName } from '../../lib/teams';
import { usePreferences } from '../../store/preferences';
import {
    accentedShortName,
    activeSituations,
    formResults,
    gamesOf,
    joinList,
    luckOf,
    runDiffOf,
    situationSortValue,
    standingBadge,
    streakParts,
    winShare,
    type StandingBadge
} from '../../lib/pro/posiciones';
import { TeamLogo } from '../ui/TeamLogo';
import { TeamLink } from '../ui/TeamLink';
import {
    Chip,
    DivergingBar,
    FormDots,
    GlossaryButton,
    GrowBar,
    ModuleHeader,
    MOTION_MS,
    ProSegmented,
    ProTable,
    fmtSigned,
    motionStyle,
    segmentedPanelProps,
    teamInk,
    useMotion,
    type GlossaryEntry,
    type ProColumn,
    type ProSort
} from './kit';

// Tabla de posiciones del modo PRO: columna fija con logo, sigla y estrella; un segmentado Resumen · Carreras ·
// Situaciones para no deslizar de lado; PCT con barra, DIF divergente, suerte contra el esperado, insignias de
// clasificado/eliminado y la línea de corte visible. En el Clásico (variant «pool») salen solo las columnas con datos.
// Medidas pensadas para que el Resumen quepa a 390 px con récords de dos cifras («23-19», JD «10.5», «G10»): celdas de
// 3 px por lado, logo y puesto de 18 px y la estrella con su área de 44 px montada sobre el margen.

export type TableView = 'summary' | 'runs' | 'situations';

interface StandingsTableProps {
    rows: ProStandingRow[];
    /** Cuántos pasan (línea de corte); null sin corte */
    advance: number | null;
    /** Texto de la línea de corte («Pasan al Round Robin») */
    cutLabel?: string;
    /** Para los puntos de los últimos 10 */
    calendar?: SeasonCalendar;
    /** full: LIDOM y Serie del Caribe con sus vistas; pool: grupo del Clásico (solo lo que MLB manda) */
    variant?: 'full' | 'pool';
    /** Nombre de la tabla para lectores de pantalla («Tabla de posiciones, Serie regular») */
    caption: string;
    /** Título del módulo (por defecto «Tabla») */
    title?: React.ReactNode;
    /** Botones a la derecha del título (compartir el grupo) */
    actions?: React.ReactNode;
    idPrefix?: string;
}

const record = (split: { wins: number; losses: number } | null | undefined) => (split ? `${split.wins}-${split.losses}` : '—');

const SITUATION_KEY: Record<SplitType, string> = {
    home: 'home',
    away: 'away',
    day: 'day',
    night: 'night',
    left: 'left',
    right: 'right',
    oneRun: 'oneRun',
    extraInning: 'extraInning',
    winners: 'winners',
    leftHome: 'left',
    leftAway: 'left',
    rightHome: 'right',
    rightAway: 'right',
    lastTen: 'lastTen'
};

// Insignia bajo la sigla: «Clasificado ✓», «Eliminado», «N.º elim. 3». La de clasificado brilla una vez al aparecer.
const Badge: React.FC<{ badge: StandingBadge }> = ({ badge }) => {
    const { t } = useTranslation();
    const motion = useMotion();
    if (!badge) return null;
    if (badge.kind === 'clinched')
        return (
            // Brilla una vez al aparecer (un halo verde que se apaga)
            <span className={`-m-[2px] inline-flex rounded-full p-[2px] ${motion.animate ? 'pro-anim-flash' : ''}`} style={{ ['--pro-flash' as string]: 'var(--pro-up)' }}>
                <Chip tone="up" icon={<Check className="h-3 w-3" aria-hidden="true" />} className="h-5 px-2 text-[10px]">
                    {t('pro.posiciones.table.badge.clinched')}
                </Chip>
            </span>
        );
    if (badge.kind === 'eliminated')
        return (
            <Chip tone="neutral" className="h-5 px-2 text-[10px] text-muted">
                {t('pro.posiciones.table.badge.eliminated')}
            </Chip>
        );
    return (
        <Chip tone="down" className="h-5 px-2 text-[10px]">
            {t('pro.posiciones.table.badge.elimination', { count: badge.number })}
        </Chip>
    );
};

export const StandingsTable: React.FC<StandingsTableProps> = ({ rows, advance, cutLabel, calendar, variant = 'full', caption, title, actions, idPrefix = 'pos-tabla' }) => {
    const { t, i18n } = useTranslation();
    const motion = useMotion();
    const { favoriteTeamId, toggleFavoriteTeam } = usePreferences();
    const [view, setView] = useState<TableView>('summary');
    const [sort, setSort] = useState<ProSort | null>(null);
    const situations = useMemo(() => activeSituations(rows), [rows]);
    const hidden = useMemo(() => (['home', 'away', 'day', 'night', 'left', 'right', 'oneRun', 'extraInning', 'winners'] as SplitType[]).filter((id) => !situations.includes(id)), [situations]);
    const maxDiff = useMemo(() => Math.max(1, ...rows.map((row) => Math.abs(runDiffOf(row) ?? 0))), [rows]);
    const pool = variant === 'pool';
    const sortedBy = view === 'situations' && sort ? sort.id : null;

    if (!rows.length) return <p className="rounded-card bg-surface px-4 py-8 text-center text-sm text-muted shadow-card">{t('standings.noData')}</p>;

    const situationName = (id: SplitType) => t(`pro.posiciones.table.situations.${SITUATION_KEY[id]}`);
    const situationLong = (id: SplitType) => t(`pro.posiciones.table.situationsLong.${SITUATION_KEY[id]}`);

    const teamColumn: ProColumn<ProStandingRow> = {
        id: 'team',
        header: t('pro.posiciones.table.cols.team'),
        sticky: true,
        cell: (row) => {
            const favorite = favoriteTeamId === row.team.id;
            const name = teamDisplayName(row.team, i18n.language);
            const badge = pool ? null : standingBadge(row, advance);
            return (
                <span className="flex min-w-0 items-center gap-[3px] py-1.5">
                    <span aria-hidden="true" className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md text-[10px] font-black tabular-nums" style={{ backgroundColor: row.team.color, color: teamInk(row.team.color) }}>
                        {row.rank}
                    </span>
                    {/* Logo y nombre abren la página del equipo */}
                    <TeamLink id={row.team.id} className="flex min-w-0 flex-1 items-center gap-[3px] hover:no-underline">
                        <TeamLogo team={row.team} size={18} />
                        <span className={`ml-0.5 min-w-0 flex-1 leading-tight ${pool ? 'max-w-[96px]' : view === 'situations' ? 'w-[34px] max-w-[34px]' : 'w-[46px] max-w-[46px]'}`}>
                            <span className="block truncate text-[15px] font-black">{row.team.abbrev}</span>
                            <span className="sr-only">{t('pro.posiciones.table.rowName', { rank: row.rank, name })}</span>
                            {view !== 'situations' && (
                                <span aria-hidden="true" className="block truncate text-[11px] font-semibold text-muted">
                                    {row.team.flag ? name : accentedShortName(row.team.shortName, row.team.name) || name}
                                </span>
                            )}
                            {badge && (
                                <span className="mt-0.5 block">
                                    <Badge badge={badge} />
                                </span>
                            )}
                        </span>
                    </TeamLink>
                    {!pool && (
                        <button
                            type="button"
                            onClick={() => toggleFavoriteTeam(row.team.id)}
                            aria-pressed={favorite}
                            aria-label={favorite ? t('teams.removeFavorite', { name }) : t('teams.addFavorite', { name })}
                            // 44 px para tocar, pero solo ocupa 17 en la fila: el resto se monta sobre lo de al lado
                            className="-my-1 -ml-3 -mr-[15px] flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                        >
                            <Star className={`h-4 w-4 ${favorite ? 'fill-gold text-gold' : 'text-muted'}`} aria-hidden="true" />
                        </button>
                    )}
                </span>
            );
        }
    };

    const recordColumn: ProColumn<ProStandingRow> = {
        id: 'record',
        header: t('pro.posiciones.table.cols.record'),
        title: t('pro.posiciones.glossary.record.name'),
        cell: (row) => <span className="text-sm font-extrabold">{`${row.wins}-${row.losses}`}</span>
    };

    const pctColumn: ProColumn<ProStandingRow> = {
        id: 'pct',
        header: t('pro.posiciones.table.cols.pct'),
        title: t('pro.posiciones.glossary.pct.name'),
        className: 'bg-accent/10',
        cell: (row, index) => {
            const pct = Number.parseFloat(row.pct);
            return (
                <span className="flex items-center justify-end gap-[3px]">
                    <GrowBar value={Number.isFinite(pct) ? pct : 0} color={row.team.color} index={index} className="h-1.5 w-3" />
                    <span className="font-extrabold">{row.pct}</span>
                </span>
            );
        }
    };

    const gbColumn: ProColumn<ProStandingRow> = {
        id: 'gb',
        header: t('pro.posiciones.table.cols.gb'),
        title: t('pro.posiciones.glossary.gb.name'),
        cell: (row) => <span className="text-muted">{row.gamesBack === '-' ? '—' : row.gamesBack}</span>
    };

    const diffColumn: ProColumn<ProStandingRow> = {
        id: 'diff',
        header: t('pro.posiciones.table.cols.diff'),
        title: t('pro.posiciones.glossary.diff.name'),
        width: 70,
        className: view === 'runs' ? 'bg-accent/10' : undefined,
        cell: (row, index) => {
            const diff = runDiffOf(row);
            if (diff === null) return <span className="text-muted">—</span>;
            return (
                <span className="flex items-center justify-end gap-1.5">
                    <DivergingBar value={diff} spread={maxDiff} index={index} className="h-1.5 w-6" />
                    <span className={`w-7 font-extrabold ${diff > 0 ? 'text-[rgb(var(--pro-up))]' : diff < 0 ? 'text-[rgb(var(--pro-down))]' : ''}`}>{fmtSigned(diff)}</span>
                </span>
            );
        }
    };

    const columns: ProColumn<ProStandingRow>[] = (() => {
        if (pool) {
            // Clásico: MLB manda G-P, PCT, JD y la diferencia de carreras; lo vacío no sale
            const list = [teamColumn, recordColumn, pctColumn];
            if (rows.some((row) => row.gamesBack && row.gamesBack !== '-')) list.push(gbColumn);
            if (rows.some((row) => runDiffOf(row) !== null)) list.push(diffColumn);
            return list;
        }
        if (view === 'runs') {
            return [
                teamColumn,
                { id: 'rs', header: t('pro.posiciones.table.cols.rs'), title: t('pro.posiciones.glossary.rs.name'), cell: (row) => row.runsScored ?? '—' },
                { id: 'ra', header: t('pro.posiciones.table.cols.ra'), title: t('pro.posiciones.glossary.ra.name'), cell: (row) => row.runsAllowed ?? '—' },
                diffColumn,
                {
                    id: 'expected',
                    header: t('pro.posiciones.table.cols.expected'),
                    title: t('pro.posiciones.glossary.expected.name'),
                    cell: (row) => (row.pro?.expected ? `${row.pro.expected.wins}-${row.pro.expected.losses}` : '—')
                },
                {
                    id: 'luck',
                    header: <span className="tracking-normal">{t('pro.posiciones.table.cols.luck')}</span>,
                    title: t('pro.posiciones.glossary.luck.name'),
                    cell: (row) => {
                        const luck = luckOf(row);
                        if (luck === null) return <span className="text-muted">—</span>;
                        return (
                            <Chip tone={luck > 0 ? 'up' : luck < 0 ? 'down' : 'neutral'} className="!px-1.5 text-[11px]">
                                <span aria-hidden="true">{luck === 0 ? '±0' : fmtSigned(luck)}</span>
                                <span className="sr-only">{t('pro.posiciones.table.luckAria', { n: luck === 0 ? '0' : fmtSigned(luck) })}</span>
                            </Chip>
                        );
                    }
                }
            ];
        }
        if (view === 'situations') {
            return [
                teamColumn,
                ...situations.map<ProColumn<ProStandingRow>>((id, column) => ({
                    id,
                    header: <span className="tracking-normal">{situationName(id)}</span>,
                    title: situationLong(id),
                    width: 38,
                    // 0-0 es neutro: entre los que van arriba de .500 y los que van abajo, como el diseño
                    sortValue: (row) => situationSortValue(row.pro?.splits?.[id]),
                    cell: (row, rowIndex) => {
                        const split = row.pro?.splits?.[id];
                        const share = winShare(split);
                        const games = gamesOf(split);
                        const tone =
                            share === null ? 'bg-raised text-muted' : share > 0.5 ? '' : share < 0.5 ? '' : 'bg-raised text-ink';
                        const strength = share === null ? 0 : Math.abs(share - 0.5) * 2;
                        const style =
                            share !== null && share !== 0.5
                                ? { backgroundColor: `rgb(var(${share > 0.5 ? '--pro-up' : '--pro-down'}) / ${(0.16 + strength * 0.3).toFixed(2)})` }
                                : undefined;
                        // Al abrir Situaciones las celdas aparecen en cascada en diagonal (fila + columna, 40 ms cada paso)
                        return (
                            <span
                                className={`inline-flex h-8 min-w-[34px] items-center justify-center rounded-lg px-1 text-xs font-extrabold ${tone} ${motion.animate ? 'pro-anim-pop' : ''}`}
                                style={{ ...style, ...(motion.animate ? motionStyle(motion, MOTION_MS.odometer, rowIndex + column, 40) : null) }}
                            >
                                {games ? record(split) : '0-0'}
                            </span>
                        );
                    }
                }))
            ];
        }
        return [
            teamColumn,
            recordColumn,
            pctColumn,
            gbColumn,
            {
                id: 'streak',
                header: <span className="tracking-normal">{t('pro.posiciones.table.cols.streak')}</span>,
                title: t('pro.posiciones.glossary.streak.name'),
                align: 'center',
                cell: (row) => {
                    const streak = streakParts(row.streak);
                    if (!streak) return <span className="text-muted">—</span>;
                    return (
                        <Chip tone={streak.won ? 'up' : 'down'} className="!px-1.5 text-[11px]">
                            <span aria-hidden="true">{`${streak.won ? t('standings.wonShort') : t('standings.lostShort')}${streak.count}`}</span>
                            <span className="sr-only">{t(streak.won ? 'pro.posiciones.table.streakWon' : 'pro.posiciones.table.streakLost', { count: streak.count })}</span>
                        </Chip>
                    );
                }
            },
            {
                id: 'last10',
                header: <span className="tracking-normal">{t('pro.posiciones.table.cols.last10')}</span>,
                title: t('pro.posiciones.glossary.last10.name'),
                align: 'left',
                cell: (row) => {
                    const results = formResults(calendar, row.team.id);
                    if (results) return <FormDots results={results} className="w-[33px] flex-wrap !gap-[2px] [&>span]:h-[5px] [&>span]:w-[5px]" />;
                    return <span className="text-muted">{record(row.lastTen)}</span>;
                }
            }
        ];
    })();

    // Celdas apretadas y sin partir («1-0» nunca en dos líneas) para que el resumen quepa en el teléfono
    const tight = columns.map((column) => ({ ...column, className: `${column.className ?? ''} !px-[3px] whitespace-nowrap` }));
    // Sin juegos en ninguna situación (primer día de una fase, o una liga sin estos récords) el mapa no tiene columnas
    const situationsEmpty = view === 'situations' && !pool && situations.length === 0;

    const cutAfter = (_row: ProStandingRow, index: number) =>
        advance !== null && !sortedBy && index === advance - 1 && rows.length > advance ? (
            <div className="flex items-center gap-2 px-1 py-1.5 text-[11px] font-extrabold text-accent-ink" role="presentation">
                <span className="h-0.5 flex-1 rounded bg-accent/40" />
                {cutLabel}
                <span className="h-0.5 flex-1 rounded bg-accent/40" />
            </div>
        ) : null;

    const glossary: GlossaryEntry[] = [
        'record',
        'pct',
        'gb',
        'streak',
        'last10',
        'rs',
        'ra',
        'diff',
        'expected',
        'luck',
        'homeAway',
        'dayNight',
        'leftRight',
        'oneRunExtra',
        'winners',
        'elimination',
        'clinched',
        'eliminated'
    ].map((key) => ({
        term: t(`pro.posiciones.glossary.${key}.term`),
        name: t(`pro.posiciones.glossary.${key}.name`),
        description: i18n.exists(`pro.posiciones.glossary.${key}.description`) ? t(`pro.posiciones.glossary.${key}.description`) : undefined,
        formula: i18n.exists(`pro.posiciones.glossary.${key}.formula`) ? t(`pro.posiciones.glossary.${key}.formula`) : undefined
    }));

    const views: { value: TableView; label: string }[] = [
        { value: 'summary', label: t('pro.posiciones.table.views.summary') },
        { value: 'runs', label: t('pro.posiciones.table.views.runs') },
        { value: 'situations', label: t('pro.posiciones.table.views.situations') }
    ];

    const changeView = (next: TableView) => {
        setView(next);
        setSort(null);
    };

    const note =
        pool ? null : view === 'summary' ? (
            <>
                {favoriteTeamId !== null && rows.some((row) => row.team.id === favoriteTeamId) ? `${t('pro.posiciones.table.noteFavorite')} ` : ''}
                {advance !== null && cutLabel ? t('pro.posiciones.table.noteCut', { cut: cutLabel }) : ''}
            </>
        ) : view === 'runs' ? (
            t('pro.posiciones.table.noteRuns')
        ) : situationsEmpty ? null : sortedBy ? (
            t('pro.posiciones.table.noteSorted', { name: situationName(sortedBy as SplitType) })
        ) : (
            <>
                {t('pro.posiciones.table.noteSituations')}
                {/* «Sin juegos aún: Día, vs Z, 1 C y Ext.»: sin doble punto cuando la última abreviatura ya lo trae */}
                {hidden.length > 0 && ` ${t('pro.posiciones.table.noteHidden', { list: joinList(hidden.map(situationName), t('pro.posiciones.table.and')) }).replace(/\.\.$/, '.')}`}
            </>
        );

    return (
        <div className="rounded-card bg-surface p-4 shadow-card ring-1 ring-inset ring-line/[0.06]">
            <ModuleHeader
                title={title ?? t('pro.posiciones.table.title')}
                aside={
                    <span className="-my-3 -mr-2 flex items-center">
                        {actions}
                        <GlossaryButton title={t('pro.posiciones.glossary.title')} entries={glossary} intro={t('pro.posiciones.glossary.intro')} />
                    </span>
                }
                className="mb-3"
            />
            {!pool && (
                <ProSegmented value={view} onChange={changeView} options={views} label={t('pro.posiciones.table.views.label')} idPrefix={idPrefix} className="mb-2" />
            )}
            <div {...(pool ? {} : segmentedPanelProps(idPrefix, view))}>
                {situationsEmpty ? (
                    <p className="rounded-2xl bg-raised px-4 py-6 text-center text-sm leading-snug text-muted">{t('pro.posiciones.table.situationsEmpty')}</p>
                ) : (
                    // La tabla toma 6 px del margen de la tarjeta a cada lado (como el diseño) para caber sin deslizar
                    <ProTable
                        className="-mx-1.5"
                        columns={tight}
                        rows={rows}
                        rowKey={(row) => row.team.id}
                        label={caption}
                        sort={view === 'situations' ? sort : null}
                        onSortChange={(next) => setSort((current) => (current?.id === next.id ? null : next))}
                        rowTone={(row) => (row.team.id === favoriteTeamId ? 'gold' : null)}
                        after={cutAfter}
                        stagger
                    />
                )}
            </div>
            {view === 'situations' && !pool && !situationsEmpty && (
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] font-semibold text-muted" aria-hidden="true">
                    <span className="flex items-center gap-1.5">
                        {t('pro.posiciones.table.legendLow')}
                        <span className="h-2 w-20 rounded-full" style={{ background: 'linear-gradient(90deg, rgb(var(--pro-down) / 0.5), rgb(var(--raised)), rgb(var(--pro-up) / 0.5))' }} />
                        {t('pro.posiciones.table.legendHigh')}
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded bg-raised ring-1 ring-line/20" />
                        {t('pro.posiciones.table.legendEmpty')}
                    </span>
                </div>
            )}
            {note && <p className="mt-3 text-xs leading-snug text-muted">{note}</p>}
        </div>
    );
};
