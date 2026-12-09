import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowDown } from 'lucide-react';
import type { HittingLine, PitchingLine, PlayerDetail, StatsTeam } from '../../../lib/stats';
import { doubleHeaderTags } from '../../../lib/pro/estadisticas';
import type { PlayerPro, ProPhaseId } from '../../../types/pro-liga';
import { ModuleHeader, ProButton, useFlip } from '../kit';
import { TeamLogo } from '../../ui/TeamLogo';
import { RecentTotal } from '../../stats/RecentTotal';
import { shortDate } from './format';

interface LogRow {
    gamePk: number;
    date: string;
    phase: ProPhaseId | null;
    isHome: boolean;
    isWin: boolean | null;
    opponent: StatsTeam | null;
    hitting: HittingLine | null;
    pitching: (PitchingLine & { r?: number }) | null;
    pts: number;
}

const TOP = 10;
const PHASE_SHORT: Partial<Record<ProPhaseId, string>> = { roundRobin: 'RR', final: 'F', quarterfinal: 'CF', semifinal: 'SF' };

type Cell = { key: string; value: (row: LogRow) => string | number };

const BATTING: Cell[] = [
    { key: 'hab', value: (row) => (row.hitting ? `${row.hitting.h}-${row.hitting.ab}` : '—') },
    { key: 'r', value: (row) => row.hitting?.r ?? 0 },
    { key: 'd', value: (row) => row.hitting?.d ?? 0 },
    { key: 't', value: (row) => row.hitting?.t ?? 0 },
    { key: 'hr', value: (row) => row.hitting?.hr ?? 0 },
    { key: 'rbi', value: (row) => row.hitting?.rbi ?? 0 },
    { key: 'bb', value: (row) => row.hitting?.bb ?? 0 },
    { key: 'k', value: (row) => row.hitting?.k ?? 0 },
    { key: 'sb', value: (row) => row.hitting?.sb ?? 0 },
    { key: 'cs', value: (row) => row.hitting?.cs ?? 0 },
    { key: 'sf', value: (row) => row.hitting?.sf ?? 0 }
];

const PITCHING: Cell[] = [
    { key: 'ip', value: (row) => row.pitching?.ip ?? '—' },
    { key: 'h', value: (row) => row.pitching?.h ?? 0 },
    { key: 'r', value: (row) => row.pitching?.r ?? '—' },
    { key: 'er', value: (row) => row.pitching?.er ?? 0 },
    { key: 'bb', value: (row) => row.pitching?.bb ?? 0 },
    { key: 'k', value: (row) => row.pitching?.k ?? 0 },
    { key: 'hr', value: (row) => row.pitching?.hr ?? 0 },
    { key: 'np', value: (row) => row.pitching?.np ?? '—' },
    {
        key: 'dec',
        value: (row) => {
            const p = row.pitching;
            if (!p) return '';
            return [p.w ? 'G' : '', p.l ? 'P' : '', p.sv ? 'SV' : '', p.hld ? 'H' : ''].filter(Boolean).join(' ') || '·';
        }
    }
];

// Juego a juego en tabla compacta: fecha, rival, G/P (y J1/J2 en dobles juegos, RR o F en otras fases), la línea
// completa sin cortar y los puntos de fantasy. Se ordena por fecha o por puntos; cada fila abre su juego.
export const GameLogPro: React.FC<{ player: PlayerDetail; pro?: PlayerPro; onOpen: () => void }> = ({ player, pro, onOpen }) => {
    const { t, i18n } = useTranslation();
    const navigate = useNavigate();
    const [byPts, setByPts] = useState(false);
    const [all, setAll] = useState(false);
    const rows: LogRow[] = useMemo(
        () =>
            pro?.log?.length
                ? pro.log.map((game) => ({ ...game }))
                : player.log.map((game) => ({ gamePk: game.gamePk, date: game.date, phase: null, isHome: game.isHome, isWin: game.isWin, opponent: game.opponent, hitting: game.hitting, pitching: game.pitching, pts: game.pts })),
        [pro?.log, player.log]
    );
    const tags = useMemo(() => doubleHeaderTags(rows), [rows]);
    const sorted = useMemo(() => (byPts ? [...rows].sort((a, b) => b.pts - a.pts || b.date.localeCompare(a.date)) : rows), [rows, byPts]);
    const shown = all ? sorted : sorted.slice(0, TOP);
    const flip = useFlip<HTMLTableRowElement>(`${byPts}|${shown.map((row) => row.gamePk).join(',')}`);
    if (!rows.length) return null;
    const pitcher = player.role === 'P';
    const cells = pitcher ? PITCHING : BATTING;
    const head = (key: string) => t(`pro.ficha.log.cols.${key}`);

    return (
        <section aria-labelledby="pro-ficha-log" className="space-y-3">
            <ModuleHeader id="pro-ficha-log" title={t('pro.ficha.log.title')} />
            {/* Bateadores: cuántos de sus últimos juegos medir, sumados (lo mismo que el Lite); la tabla sigue igual */}
            {!pitcher && <RecentTotal player={player} />}
            <div className="overflow-hidden rounded-card bg-surface shadow-card ring-1 ring-inset ring-line/[0.06]">
                <div className="overflow-x-auto scrollbar-none">
                    <table className="w-full border-separate border-spacing-0 whitespace-nowrap text-[12px] tabular-nums">
                        <caption className="sr-only">{t('pro.ficha.log.caption', { count: shown.length, total: rows.length })}</caption>
                        <thead>
                            <tr className="text-[10px] font-extrabold uppercase tracking-[0.3px] text-muted">
                                <th scope="col" aria-sort={!byPts ? 'descending' : undefined} className={`sticky left-0 z-[2] bg-surface pl-2.5 pr-1 text-left ${!byPts ? 'text-accent-ink' : ''}`}>
                                    <button type="button" onClick={() => setByPts(false)} className="inline-flex h-11 items-center gap-0.5 uppercase" aria-label={t('pro.ficha.log.sortDate')}>
                                        {t('pro.ficha.log.game')}
                                        {!byPts && <ArrowDown className="h-2.5 w-2.5" aria-hidden="true" />}
                                    </button>
                                </th>
                                {cells.map((cell) => (
                                    <th key={cell.key} scope="col" className="px-[3px] text-right" title={t(`pro.ficha.log.long.${cell.key}`)}>
                                        {head(cell.key)}
                                        <span className="sr-only"> ({t(`pro.ficha.log.long.${cell.key}`)})</span>
                                    </th>
                                ))}
                                <th scope="col" aria-sort={byPts ? 'descending' : undefined} className={`pl-1 pr-2.5 text-right ${byPts ? 'rounded-t-lg bg-accent/10 text-accent-ink' : ''}`}>
                                    <button type="button" onClick={() => setByPts(true)} className="inline-flex h-11 items-center justify-end gap-0.5 uppercase" aria-label={t('pro.ficha.log.sortPts')}>
                                        {t('pro.ficha.log.pts')}
                                        {byPts && <ArrowDown className="h-2.5 w-2.5" aria-hidden="true" />}
                                    </button>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {shown.map((row) => {
                                const tag = tags.get(row.gamePk);
                                const phase = row.phase ? PHASE_SHORT[row.phase] : undefined;
                                const day = shortDate(row.date, i18n.language);
                                return (
                                    <tr
                                        key={row.gamePk}
                                        ref={flip(row.gamePk)}
                                        className="h-12 cursor-pointer"
                                        onClick={() => {
                                            onOpen();
                                            navigate(`/juego/${row.gamePk}`);
                                        }}
                                    >
                                        <th scope="row" className="sticky left-0 z-[1] border-t border-line/[0.08] bg-surface pl-2.5 pr-1 text-left font-normal">
                                            <Link
                                                to={`/juego/${row.gamePk}`}
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    onOpen();
                                                }}
                                                className="flex min-h-11 items-center gap-1.5"
                                                aria-label={t('pro.ficha.log.openAria', {
                                                    date: day,
                                                    where: row.isHome ? t('pro.ficha.today.vs') : t('pro.ficha.today.at'),
                                                    rival: row.opponent?.abbrev ?? '',
                                                    result: row.isWin === null ? '' : t(row.isWin ? 'pro.ficha.log.won' : 'pro.ficha.log.lost')
                                                })}
                                            >
                                                {row.opponent && <TeamLogo team={{ ...row.opponent, name: row.opponent.abbrev }} size={18} />}
                                                <span className="min-w-0">
                                                    <span className="block whitespace-nowrap text-[12px] font-extrabold leading-4">
                                                        <span className="font-semibold text-muted">{row.isHome ? t('pro.ficha.today.vs') : t('pro.ficha.today.at')} </span>
                                                        {row.opponent?.abbrev ?? '—'}
                                                    </span>
                                                    <span className="flex items-center gap-1 whitespace-nowrap text-[10px] leading-4 text-muted">
                                                        {day}
                                                        {tag && <span className="rounded bg-raised px-1 font-bold text-ink">{t('pro.ficha.log.gameN', { n: tag })}</span>}
                                                        {phase && <span className="rounded bg-accent/15 px-1 font-bold text-accent-ink">{phase}</span>}
                                                        {row.isWin !== null && (
                                                            <span className={`rounded px-1 font-extrabold ${row.isWin ? 'bg-[rgb(var(--pro-up)/0.15)] text-[rgb(var(--pro-up))]' : 'bg-[rgb(var(--pro-down)/0.15)] text-[rgb(var(--pro-down))]'}`}>
                                                                {t(row.isWin ? 'pro.ficha.log.w' : 'pro.ficha.log.l')}
                                                            </span>
                                                        )}
                                                    </span>
                                                </span>
                                            </Link>
                                        </th>
                                        {cells.map((cell) => {
                                            const value = cell.value(row);
                                            const zero = value === 0;
                                            return (
                                                <td key={cell.key} className={`border-t border-line/[0.08] px-[3px] text-right ${cell.key === 'hab' || cell.key === 'ip' ? 'font-extrabold' : zero ? 'font-semibold text-muted' : 'font-bold'}`}>
                                                    {value}
                                                </td>
                                            );
                                        })}
                                        <td className={`border-t border-line/[0.08] pl-1 pr-2.5 text-right text-[13px] font-extrabold ${byPts ? 'bg-accent/10' : ''} ${row.pts < 0 ? 'text-[rgb(var(--pro-down))]' : row.pts >= 20 ? 'text-[rgb(var(--pro-fantasy))]' : ''}`}>
                                            {row.pts < 0 ? `−${Math.abs(row.pts)}` : row.pts}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/[0.08] px-3 py-3">
                    <p className="text-[11px] text-muted">{t(pitcher ? 'pro.ficha.log.legendP' : 'pro.ficha.log.legendB')}</p>
                    {rows.length > TOP && (
                        <ProButton onClick={() => setAll((now) => !now)} aria-expanded={all}>
                            {all ? t('pro.ficha.log.less') : t('pro.ficha.log.all', { count: rows.length })}
                        </ProButton>
                    )}
                </div>
            </div>
        </section>
    );
};
