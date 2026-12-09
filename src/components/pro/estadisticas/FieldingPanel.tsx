import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { LeagueId } from '../../../types';
import { normalize } from '../../../lib/stats';
import { minFieldingOuts, standingsOf, useProFielding, type FieldingRow, type Standing } from '../../../lib/pro/estadisticas';
import type { ProPhaseId } from '../../../types/pro-liga';
import { ChipButton, ChipRow, ProButton, ProTable, sortRows, type ProColumn, type ProSort } from '../kit';
import { TeamLogo } from '../../ui/TeamLogo';
import { ErrorState, Skeleton } from '../../ui/States';
import { tintOf } from '../StatsTable';
import { PercentileLegend } from './PercentileLegend';

const POSITIONS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
// Los 10 primeros y, de ahí, de 20 en 20 más («Ver 20 más (de 64)»)
const PAGE = 10;
const MORE = 20;

interface FieldingPanelProps {
    league: LeagueId;
    season: number;
    phase: ProPhaseId;
    teamId: number | null;
    /** Búsqueda ya normalizada (resalta la fila) */
    search: string;
    names: Map<number, string>;
    /** Juegos del equipo que más ha jugado (la misma base de la regla de calificado de la tabla) */
    teamGames: number;
    onOpen: (row: { id: number }) => void;
}

type Key = 'a' | 'e' | 'fpct' | 'rf9' | 'dp' | 'csPct' | 'pb';
// Qué es mejor en cada cifra de defensa (para el percentil dentro de su posición)
const LOWER: Partial<Record<Key, boolean>> = { e: true, pb: true };
const valueOf = (row: FieldingRow, key: Key): number | null => (row[key] === null || row[key] === undefined ? null : Number(row[key]));
const show = (row: FieldingRow, key: Key) => {
    const value = valueOf(row, key);
    if (value === null) return '—';
    if (key === 'fpct') return value.toFixed(3).replace(/^0(?=\.)/, '');
    if (key === 'rf9') return value.toFixed(2);
    if (key === 'csPct') return `${Math.round(value * 100)}%`;
    return String(value);
};

// Vista «Defensa» (dato de MLB que la tabla de siempre no trae): una fila por pelotero y posición con entradas,
// asistencias, errores, % de fildeo, factor de alcance y doble plays; en receptores, % de atrapados y passed balls.
// Las celdas se pintan por percentil contra los de su misma posición.
export const FieldingPanel: React.FC<FieldingPanelProps> = ({ league, season, phase, teamId, search, names, teamGames: baseGames, onOpen }) => {
    const { t } = useTranslation();
    const [pos, setPos] = useState<string | null>(null);
    const [sort, setSort] = useState<ProSort | null>(null);
    const [limit, setLimit] = useState(PAGE);
    const query = useProFielding(league, season, phase);
    const data = query.data;
    const teamGames = useMemo(() => baseGames || Math.max(0, ...(data?.rows ?? []).map((row) => row.g)), [baseGames, data]);
    const pool = useMemo(() => (data?.rows ?? []).filter((row) => row.pos !== 'P' && row.outs >= minFieldingOuts(teamGames)), [data, teamGames]);
    const keys: Key[] = pos === 'C' ? ['a', 'e', 'fpct', 'csPct', 'pb'] : ['a', 'e', 'fpct', 'rf9', 'dp'];

    // Percentil de cada fila contra su misma posición
    const standings = useMemo(() => {
        const out = new Map<string, Standing>();
        for (const position of POSITIONS) {
            const group = pool.filter((row) => row.pos === position);
            for (const key of ['a', 'e', 'fpct', 'rf9', 'dp', 'csPct', 'pb'] as Key[]) {
                const items = group.flatMap((row) => {
                    const value = valueOf(row, key);
                    return value === null ? [] : [{ id: row.id, value, label: show(row, key) }];
                });
                standingsOf(items, !!LOWER[key]).forEach((standing, id) => out.set(`${position}|${key}|${id}`, standing));
            }
        }
        return out;
    }, [pool]);

    const rows = pool.filter((row) => (teamId === null || row.teamId === teamId) && (pos === null || row.pos === pos));
    const columns: ProColumn<FieldingRow>[] = [
        {
            id: 'name',
            header: t('pro.estadisticas.table.player'),
            sticky: true,
            width: 112,
            cell: (row) => {
                const team = row.teamId ? data?.teams[row.teamId] : undefined;
                return (
                    <span className="min-w-0">
                        <span className="block max-w-[100px] truncate text-[13px] font-bold leading-4">{names.get(row.id) ?? row.name}</span>
                        <span className="flex items-center gap-1 text-[11px] leading-4 text-muted">
                            {team && <TeamLogo team={{ ...team, name: team.abbrev }} size={12} />}
                            {team?.abbrev}
                        </span>
                    </span>
                );
            },
            sortValue: (row) => row.name,
            firstDir: 'asc'
        },
        { id: 'pos', header: t('pro.estadisticas.fielding.cols.pos.short'), title: t('pro.estadisticas.fielding.cols.pos.long'), cell: (row) => row.pos, sortValue: (row) => POSITIONS.indexOf(row.pos), firstDir: 'asc', align: 'center' },
        { id: 'inn', header: t('pro.estadisticas.fielding.cols.inn.short'), title: t('pro.estadisticas.fielding.cols.inn.long'), cell: (row) => row.inn ?? '—', sortValue: (row) => row.outs },
        ...keys.map(
            (key): ProColumn<FieldingRow> => ({
                id: key,
                header: t(`pro.estadisticas.fielding.cols.${key}.short`),
                title: t(`pro.estadisticas.fielding.cols.${key}.long`),
                cell: (row) => (
                    <span className="inline-flex min-w-[2.2rem] justify-end rounded-md px-1 py-0.5 font-bold" style={{ background: tintOf(standings.get(`${row.pos}|${key}|${row.id}`)?.pct) }}>
                        {show(row, key)}
                    </span>
                ),
                sortValue: (row) => valueOf(row, key),
                firstDir: LOWER[key] ? 'asc' : 'desc'
            })
        )
    ];

    // Orden controlado: se ordena todo el grupo y se muestran los 10 primeros (y de 20 en 20 más)
    const activeSort: ProSort = sort ?? (pos ? { id: 'fpct', dir: 'desc' } : { id: 'inn', dir: 'desc' });
    const sortColumn = columns.find((column) => column.id === activeSort.id) ?? columns[2];
    const sorted = sortColumn.sortValue ? sortRows(rows, sortColumn.sortValue, activeSort.dir) : rows;
    const shown = sorted.slice(0, limit);
    const choosePos = (next: string | null) => {
        setPos(next);
        setSort(null);
        setLimit(PAGE);
    };

    if (query.isPending) return <Skeleton className="h-96 rounded-card" />;
    if (query.isError && !data) return <ErrorState error={query.error as Error} onRetry={() => query.refetch()} />;

    return (
        <div className="space-y-3">
            <ChipRow label={t('pro.estadisticas.fielding.posFilter')}>
                <ChipButton active={pos === null} onClick={() => choosePos(null)}>
                    {t('pro.estadisticas.fielding.allPositions')}
                </ChipButton>
                {POSITIONS.map((item) => (
                    <ChipButton key={item} active={pos === item} onClick={() => choosePos(pos === item ? null : item)} ariaLabel={t(`pro.estadisticas.fielding.positions.${item}`)}>
                        {item}
                    </ChipButton>
                ))}
            </ChipRow>
            <div className="overflow-hidden rounded-card bg-surface shadow-card ring-1 ring-inset ring-line/[0.06]">
                {rows.length ? (
                    <ProTable
                        key={pos ?? 'todas'}
                        columns={columns}
                        rows={shown}
                        rowKey={(row) => `${row.id}-${row.pos}`}
                        label={t('pro.estadisticas.fielding.caption', { pos: pos ? t(`pro.estadisticas.fielding.positions.${pos}`) : t('pro.estadisticas.fielding.allPositions') })}
                        sort={activeSort}
                        onSortChange={(next) => {
                            setSort(next);
                            setLimit(PAGE);
                        }}
                        rowTone={(row) => (search.length >= 2 && normalize(row.name).includes(search) ? 'accent' : null)}
                        onRowClick={onOpen}
                        rowLabel={(row) => t('statsPage.viewPlayer', { name: row.name })}
                        stagger
                    />
                ) : (
                    <p className="px-4 py-8 text-center text-sm text-muted">{data?.rows.length ? t('pro.estadisticas.fielding.emptyFilter') : t('pro.estadisticas.fielding.empty')}</p>
                )}
                <div className="space-y-3 border-t border-line/[0.08] px-3 py-3">
                    <p className="text-[12px] leading-snug text-muted">{t('pro.estadisticas.fielding.note', { inn: Math.round(minFieldingOuts(teamGames) / 3) })}</p>
                    <PercentileLegend />
                    {sorted.length > limit ? (
                        <ProButton block onClick={() => setLimit((now) => now + MORE)}>
                            {t('pro.estadisticas.fielding.more', { count: Math.min(MORE, sorted.length - limit), total: sorted.length })}
                        </ProButton>
                    ) : sorted.length > PAGE ? (
                        <ProButton block onClick={() => setLimit(PAGE)}>
                            {t('pro.estadisticas.table.less')}
                        </ProButton>
                    ) : null}
                </div>
            </div>
        </div>
    );
};
