import React from 'react';
import { useTranslation } from 'react-i18next';
import { STAT_COLUMNS, type PlayerDetail, type PlayerRow } from '../../../lib/stats';
import { countRank, poolAverage } from '../../../lib/pro/estadisticas';
import { FichaTile } from './FichaTile';

interface SeasonTilesProps {
    player: PlayerDetail;
    /** Los calificados (o lanzadores con entradas suficientes) de la liga esa temporada */
    pool: PlayerRow[];
    /** Todos los peloteros de la liga (para «1.º en LIDOM») */
    all: PlayerRow[];
    league: string;
}

/** La fila del pelotero como la de la tabla de la liga (para las mismas columnas) */
const asRow = (player: PlayerDetail): PlayerRow => ({
    id: player.id,
    name: player.name,
    teamId: player.team?.id ?? null,
    pos: player.pos,
    number: player.number,
    role: player.role,
    hitting: player.hitting,
    pitching: player.pitching,
    g: player.g,
    pts: player.pts,
    ppg: player.ppg
});

// Cuatro cifras de la temporada con su flecha contra el promedio de los calificados y su puesto en la liga si es
// de los 3 primeros; debajo, el resto de la línea.
export const SeasonTiles: React.FC<SeasonTilesProps> = ({ player, pool, all, league }) => {
    const { t } = useTranslation();
    const row = asRow(player);
    const pitcher = player.role === 'P';
    const p = player.pitching;
    const h = player.hitting;
    const reliever = !!p && p.gs * 2 < p.g;
    const keys = pitcher ? ['g', 'ip', 'k', reliever ? (p!.hld > p!.sv ? 'hld' : 'sv') : 'w'] : ['g', 'h', 'r', 'sb'];
    const columns = STAT_COLUMNS[player.role];
    const label = (key: string) => (key === 'r' ? t('pro.ficha.tiles.runs') : key === 'sb' ? t('pro.ficha.tiles.sb') : t(`pro.estadisticas.cols.${key}.long`));
    const others = all.filter((item) => item.role === player.role);

    const tiles = keys.map((key) => {
        const column = columns[key];
        const value = column.value(row);
        const average = pool.length ? poolAverage(pool, column) : null;
        const diff = value !== null && average !== null ? (key === 'ip' ? (value - average) / 3 : value - average) : null;
        const rank = others.length ? countRank(others.some((item) => item.id === player.id) ? others : [...others, row], player.id, column) : null;
        return {
            key,
            value: column.show(row),
            label: label(key),
            delta: diff !== null && Math.round(diff) !== 0 ? { value: Math.round(diff), display: String(Math.abs(Math.round(diff))) } : undefined,
            sub: rank !== null && rank <= 3 && key !== 'g' && key !== 'ip' ? t('pro.ficha.tiles.rank', { rank, league }) : undefined
        };
    });

    const line = pitcher
        ? p
            ? [t('pro.ficha.tiles.wl', { w: p.w, l: p.l }), `${p.era} ${t('pro.estadisticas.cols.era.short')}`, `${p.whip} WHIP`, `${p.bb} BB`, `${p.h} H`, `${p.hr} HR`, p.bf ? `${p.bf} ${t('pro.estadisticas.cols.bf.short')}` : null]
            : []
        : h
          ? [`${h.pa} ${t('pro.estadisticas.cols.pa.short')}`, `${h.d} 2B`, `${h.t} 3B`, `${h.hr} HR`, `${h.rbi} ${t('pro.estadisticas.cols.rbi.short')}`, `${h.bb} BB`, `${h.k} K`]
          : [];

    return (
        <section aria-label={t('statsPage.seasonStats')} className="space-y-2">
            <div className="grid grid-cols-2 gap-2 min-[340px]:grid-cols-4">
                {tiles.map((tile) => (
                    <FichaTile key={tile.key} value={tile.value} label={tile.label} delta={tile.delta} sub={tile.sub} />
                ))}
            </div>
            <p className="text-center text-[12px] font-semibold text-muted">{line.filter(Boolean).join(' · ')}</p>
            {pool.length > 0 && <p className="text-center text-[11px] text-muted">{t(pitcher ? 'pro.ficha.tiles.arrowsP' : 'pro.ficha.tiles.arrowsB', { count: pool.length })}</p>}
        </section>
    );
};
