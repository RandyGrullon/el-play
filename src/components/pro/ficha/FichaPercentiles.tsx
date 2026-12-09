import React from 'react';
import { useTranslation } from 'react-i18next';
import type { PlayerDetail, PlayerRow, StatContext } from '../../../lib/stats';
import type { LeagueAverages } from '../../../types/pro-liga';
import { CountUp, MOTION_EASE, MOTION_MS, ProNote, ProSection, heatColor, motionStyle, useInView, useMotion } from '../kit';
import { Skeleton } from '../../ui/States';
import { percentileRowsOf } from './model';

interface FichaPercentilesProps {
    player: PlayerDetail;
    pool: PlayerRow[];
    ctx: StatContext | null;
    averages: LeagueAverages | null;
    seasonText: string;
    league: string;
    loading: boolean;
}

// Percentiles contra la liga: cada métrica con su cifra, el promedio de la liga, una barra de frío (azul) a caliente
// (rojo) con su punto, el percentil y su puesto entre los calificados. En «menos es mejor» el percentil va invertido.
export const FichaPercentiles: React.FC<FichaPercentilesProps> = ({ player, pool, ctx, averages, seasonText, league, loading }) => {
    const { t } = useTranslation();
    const [ref, seen] = useInView<HTMLUListElement>();
    const motion = useMotion();
    const role = player.role;
    if (loading) return <Skeleton className="h-80 rounded-card" />;
    if (pool.length < 3) return null;
    const { rows, inPool } = percentileRowsOf(player, pool, ctx, averages);
    if (!rows.length) return null;
    const n = pool.length;

    return (
        <ProSection title={t('pro.ficha.percentiles.title')} headerOutside>
            <div className="mb-3 flex items-start justify-between gap-3">
                <p className="text-[13px] leading-snug text-muted">{t(role === 'P' ? 'pro.ficha.percentiles.poolP' : 'pro.ficha.percentiles.poolB', { count: n, league, season: seasonText })}</p>
                <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-bold text-muted" aria-hidden="true">
                    0
                    <span className="block h-1.5 w-16 rounded-full" style={{ background: `linear-gradient(90deg, ${heatColor(0, 'heat')}, ${heatColor(0.5, 'heat')}, ${heatColor(1, 'heat')})` }} />
                    100
                </span>
            </div>
            {!inPool && <ProNote tone="warn" className="mb-3">{t('pro.ficha.percentiles.notQualified')}</ProNote>}
            <ul ref={ref} className="space-y-1">
                {rows.map((item, index) => {
                    const pct = item.standing.pct;
                    const color = heatColor(pct / 100, 'heat');
                    const rank = inPool ? `${item.standing.tied ? 'T-' : ''}${item.standing.rank}.º/${item.standing.n}` : null;
                    return (
                        <li key={item.key} className="grid min-h-11 grid-cols-[2.6rem_4.6rem_minmax(0,1fr)_3rem] items-center gap-2">
                            <span className="sr-only">
                                {t('pro.ficha.percentiles.rowAria', {
                                    metric: t(`pro.estadisticas.cols.${item.key}.long`),
                                    value: item.value,
                                    pct,
                                    rank: rank ? t('pro.ficha.percentiles.rankAria', { rank: item.standing.rank, count: item.standing.n }) : '',
                                    league: item.league ?? '—'
                                })}
                            </span>
                            <span className="text-[12px] font-extrabold text-muted" aria-hidden="true">
                                {t(`pro.estadisticas.cols.${item.key}.short`)}
                            </span>
                            <span className="min-w-0" aria-hidden="true">
                                <span className="block font-condensed text-[19px] font-extrabold leading-5 tabular-nums">{item.value}</span>
                                {item.league && <span className="block truncate text-[10px] text-muted">{t('pro.ficha.percentiles.league', { value: item.league })}</span>}
                            </span>
                            <span className="relative block h-3" aria-hidden="true">
                                <span className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-line/10" />
                                <span className="absolute left-1/2 top-0 h-3 w-px bg-line/30" />
                                <span
                                    className={`absolute left-0 top-1/2 h-2 -translate-y-1/2 rounded-full ${motion.animate && seen ? 'pro-anim-grow-x' : ''}`}
                                    style={{
                                        width: `${pct}%`,
                                        background: `linear-gradient(90deg, ${heatColor(0, 'heat')}33, ${color})`,
                                        transform: motion.animate && !seen ? 'scaleX(0)' : undefined,
                                        ...motionStyle(motion, MOTION_MS.bar, index)
                                    }}
                                />
                                <span
                                    className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface"
                                    style={{
                                        left: motion.animate && !seen ? '0%' : `${pct}%`,
                                        background: color,
                                        transition: motion.animate ? `left ${MOTION_MS.bar}ms ${MOTION_EASE} ${index * 40}ms` : undefined
                                    }}
                                />
                            </span>
                            <span className="text-right" aria-hidden="true">
                                <span className="block font-condensed text-[19px] font-extrabold leading-5 tabular-nums">
                                    <CountUp value={pct} format={(value) => String(Math.round(value))} />
                                </span>
                                {rank && <span className="block text-[10px] text-muted">{rank}</span>}
                            </span>
                        </li>
                    );
                })}
            </ul>
            <p className="mt-3 text-[12px] leading-snug text-muted">{t(role === 'P' ? 'pro.ficha.percentiles.noteP' : 'pro.ficha.percentiles.noteB', { count: n, step: Math.max(1, Math.round(100 / Math.max(1, n - 1))) })}</p>
        </ProSection>
    );
};
