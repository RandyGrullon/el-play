import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles } from 'lucide-react';
import type { PlayerDetail, PlayerRow } from '../../../lib/stats';
import { chronological, movingAverage } from '../../../lib/pro/estadisticas';
import { AXIS_TEXT, Chip, CountUp, DrawPath, ModuleHeader, MOTION_MS, StatTile, linePath, motionStyle, niceTicks, useChartBox, useMotion } from '../kit';
import { monthName, shortDate } from './format';

interface FantasyBlockProps {
    player: PlayerDetail;
    /** Todos los peloteros de la liga esa temporada (para el puesto en puntos) */
    all: PlayerRow[];
    seasonText: string;
    league: string;
}

const fmt = (value: number) => String(Math.round(value * 10) / 10);

// Fantasy de la temporada en su color propio (no el degradado PRO): puntos, puesto en la liga, puntos por juego,
// el mejor juego y una barra por juego con la línea del promedio móvil de 5.
export const FantasyBlock: React.FC<FantasyBlockProps> = ({ player, all, seasonText, league }) => {
    const { t, i18n } = useTranslation();
    const games = useMemo(() => chronological(player.log), [player.log]);
    if (!player.g || !games.length) return null;
    const rank = all.length ? 1 + all.filter((row) => row.pts > player.pts).length : null;
    const best = games.reduce((top, game) => (game.pts > top.pts ? game : top), games[0]);
    return (
        <section aria-labelledby="pro-ficha-fantasy" className="space-y-3">
            <ModuleHeader id="pro-ficha-fantasy" title={t('pro.ficha.fantasy.title', { season: seasonText })} />
            <div className="rounded-card bg-surface p-4 shadow-card ring-1 ring-inset ring-[rgb(var(--pro-fantasy)/0.35)]">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="flex items-baseline gap-1.5 text-[rgb(var(--pro-fantasy))]">
                            <span className="font-condensed text-[52px] font-extrabold leading-none tabular-nums">
                                <CountUp value={player.pts} format={fmt} />
                            </span>
                            <span className="text-[15px] font-bold">{t('pro.ficha.fantasy.pts')}</span>
                        </p>
                        {rank !== null && rank <= 10 && (
                            <Chip tone="fantasy" icon={<Sparkles className="h-3.5 w-3.5" aria-hidden="true" />} className="mt-2">
                                {t('pro.ficha.fantasy.rank', { rank, league })}
                            </Chip>
                        )}
                    </div>
                    <div className="grid shrink-0 grid-cols-2 gap-2">
                        <StatTile value={fmt(player.ppg)} label={t('pro.ficha.fantasy.ppg')} size="sm" align="center" />
                        <StatTile value={fmt(best.pts)} label={t('pro.ficha.fantasy.best')} size="sm" align="center" />
                    </div>
                </div>
                {games.length > 1 && <FantasyBars games={games} lang={i18n.language} best={best} />}
            </div>
        </section>
    );
};

interface BarGame {
    gamePk: number;
    date: string;
    pts: number;
    opponent: { abbrev: string } | null;
    isHome: boolean;
}

const FantasyBars: React.FC<{ games: BarGame[]; lang: string; best: BarGame }> = ({ games, lang, best }) => {
    const { t } = useTranslation();
    const motion = useMotion();
    const [ref, { width, seen }] = useChartBox<HTMLDivElement>(300);
    const height = 150;
    const pad = { left: 26, right: 4, top: 18, bottom: 22 };
    const values = games.map((game) => game.pts);
    const average = movingAverage(values, 5);
    const low = Math.min(0, ...values);
    const high = Math.max(1, ...values);
    const ticks = niceTicks(low, high, 3).filter((tick) => tick >= low && tick <= high);
    const plotW = Math.max(10, width - pad.left - pad.right);
    const plotH = height - pad.top - pad.bottom;
    const band = plotW / games.length;
    const x = (index: number) => pad.left + band * index + band / 2;
    const y = (value: number) => pad.top + (1 - (value - low) / (high - low || 1)) * plotH;
    const zero = y(0);
    const barW = Math.max(1.5, Math.min(10, band * 0.66));
    const months: { index: number; label: string }[] = [];
    games.forEach((game, index) => {
        const month = Number(game.date.slice(5, 7));
        if (!months.length || Number(games[months[months.length - 1].index].date.slice(5, 7)) !== month) months.push({ index, label: monthName(month, lang) });
    });
    const bestIndex = games.indexOf(best);
    const peakLabel = t('pro.ficha.fantasy.peak', { pts: fmt(best.pts), date: shortDate(best.date, lang), where: best.isHome ? t('pro.ficha.today.vs') : t('pro.ficha.today.at'), rival: best.opponent?.abbrev ?? '' });
    const peakX = Math.min(Math.max(x(bestIndex), pad.left + 60), width - 60);
    return (
        <div className="mt-4">
            <div ref={ref} className="relative">
                <svg
                    width={width}
                    height={height}
                    viewBox={`0 0 ${width} ${height}`}
                    role="img"
                    aria-label={t('pro.ficha.fantasy.chartAria', { count: games.length, avg: fmt(values.reduce((sum, value) => sum + value, 0) / values.length), peak: peakLabel, negative: values.filter((value) => value < 0).length })}
                    className="block overflow-visible"
                >
                    {ticks.map((tick) => (
                        <g key={tick}>
                            <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} className="stroke-line/[0.08]" />
                            <text x={pad.left - 6} y={y(tick)} dy="0.35em" textAnchor="end" className={AXIS_TEXT}>
                                {tick}
                            </text>
                        </g>
                    ))}
                    {games.map((game, index) => {
                        const top = Math.min(y(game.pts), zero);
                        const h = Math.max(1.5, Math.abs(y(game.pts) - zero));
                        const negative = game.pts < 0;
                        return (
                            <rect
                                key={game.gamePk}
                                x={x(index) - barW / 2}
                                y={top}
                                width={barW}
                                height={h}
                                rx={Math.min(2, barW / 2)}
                                fill={negative ? 'rgb(var(--pro-down))' : 'rgb(var(--pro-fantasy))'}
                                fillOpacity={index === bestIndex ? 1 : 0.78}
                                className={motion.animate && seen ? 'pro-anim-grow-y' : ''}
                                style={{
                                    ...motionStyle(motion, MOTION_MS.bar, index, 12),
                                    transformBox: 'fill-box',
                                    ['--pro-origin' as string]: negative ? 'center top' : 'center bottom',
                                    opacity: motion.animate && !seen ? 0 : undefined
                                }}
                            />
                        );
                    })}
                    <line x1={pad.left} x2={width - pad.right} y1={zero} y2={zero} className="stroke-line/30" />
                    <DrawPath d={linePath(average.map((value, index) => [x(index), y(value)]))} seen={seen} fill="none" className="stroke-ink" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                    <text x={peakX} y={Math.max(11, y(best.pts) - 6)} textAnchor="middle" className="fill-[rgb(var(--pro-fantasy))] text-[11px] font-extrabold">
                        {peakLabel}
                    </text>
                    {months.map((month) => (
                        <text key={month.index} x={x(month.index)} y={height - 4} className={AXIS_TEXT}>
                            {month.label}
                        </text>
                    ))}
                </svg>
            </div>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold text-muted" aria-hidden="true">
                <li className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[rgb(var(--pro-fantasy))]" />
                    {t('pro.ficha.fantasy.perGame')}
                </li>
                <li className="flex items-center gap-1.5">
                    <span className="h-0.5 w-3 rounded bg-ink" />
                    {t('pro.ficha.fantasy.avg5')}
                </li>
                <li className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[rgb(var(--pro-down))]" />
                    {t('pro.ficha.fantasy.negative')}
                </li>
            </ul>
        </div>
    );
};
