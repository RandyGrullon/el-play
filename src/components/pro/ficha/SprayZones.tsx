import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PlayerDetail } from '../../../lib/stats';
import { numOf } from '../../../lib/advanced';
import { pullSide } from '../../../lib/pro/estadisticas';
import type { HotColdMap, PlayerPro } from '../../../types/pro-liga';
import { HeatGrid, ModuleHeader, ProSegmented, arcPath, heatColor, motionStyle, polar, useChartBox, useMotion, MOTION_MS, type HeatCell } from '../kit';

const SECTORS = ['lf', 'lcf', 'cf', 'rcf', 'rf'] as const;

// Métricas de las zonas que se pueden elegir (si MLB las manda): bateo AVG y velocidad de salida; pitcheo lo que le
// batean y dónde lanza
const ZONE_METRICS = { B: ['battingAverage', 'exitVelocity', 'onBasePlusSlugging'], P: ['battingAverage', 'numberOfPitches', 'onBasePlusSlugging'] } as const;

// Batazos y zonas: el abanico del terreno con los 5 sectores sombreados por % (solo bateadores) y la zona 3 × 3 con
// las 4 esquinas de zonas calientes, con selector de métrica. Si MLB no manda un bloque, no sale.
export const SprayZones: React.FC<{ player: PlayerDetail; pro: PlayerPro }> = ({ player, pro }) => {
    const { t } = useTranslation();
    const pitcher = player.role === 'P';
    const spray = !pitcher ? pro.sprayChart : null;
    const maps = (pro.hotColdZones ?? []).filter((map) => (ZONE_METRICS[player.role] as readonly string[]).includes(map.metric) && map.zones.some((zone) => numOf(zone.value) !== null));
    if (!spray && !maps.length) return null;
    return (
        <section aria-labelledby="pro-ficha-zones" className="space-y-3">
            <ModuleHeader id="pro-ficha-zones" title={t(pitcher ? 'pro.ficha.zones.titleP' : 'pro.ficha.zones.titleB')} />
            {spray && <SprayFan spray={spray} bats={player.bats} inPlay={typeof pro.advanced?.ballsInPlay === 'number' ? (pro.advanced.ballsInPlay as number) : null} />}
            {maps.length > 0 && <Zones maps={maps} role={player.role} />}
        </section>
    );
};

const SprayFan: React.FC<{ spray: NonNullable<PlayerPro['sprayChart']>; bats: string | null; inPlay: number | null }> = ({ spray, bats, inPlay }) => {
    const { t } = useTranslation();
    const motion = useMotion();
    const [ref, { width, seen }] = useChartBox<HTMLDivElement>(320);
    const size = Math.min(width, 340);
    const cx = size / 2;
    const r = size * 0.48;
    const cy = r + 8;
    const height = cy + 16;
    const max = Math.max(1, ...SECTORS.map((key) => spray[key]));
    const pull = pullSide(bats);
    const fill = heatColor(1, 'heat');
    // De la raya del jardín izquierdo (−45°) a la del derecho (+45°), 18° por sector; 0° es el centro
    const wedge = (index: number) => {
        const from = -45 + index * 18;
        const to = from + 18;
        const [x0, y0] = polar(cx, cy, r, from);
        return `M${cx} ${cy} L${x0} ${y0} ${arcPath(cx, cy, r, from, to).replace(/^M[^A]+/, '')} Z`;
    };
    const summary = SECTORS.map((key) => `${t(`pro.ficha.zones.sectors.${key}`)} ${spray[key]} %`).join(', ');
    const base = (angle: number, distance: number) => polar(cx, cy, distance, angle);
    const [x1, y1] = base(-45, r * 0.3);
    const [x2, y2] = base(0, r * 0.42);
    const [x3, y3] = base(45, r * 0.3);
    return (
        <div className="rounded-card bg-surface p-4 shadow-card ring-1 ring-inset ring-line/[0.06]">
            <div className="mb-2 flex items-baseline justify-between gap-2">
                <h3 className="text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">{t('pro.ficha.zones.sprayTitle')}</h3>
                {inPlay !== null && <span className="text-[12px] font-semibold text-muted">{t('pro.ficha.zones.inPlay', { count: inPlay })}</span>}
            </div>
            <div ref={ref} className="flex justify-center">
                <svg width={size} height={height} viewBox={`0 0 ${size} ${height}`} role="img" aria-label={t('pro.ficha.zones.sprayAria', { list: summary })}>
                    {SECTORS.map((key, index) => (
                        <path
                            key={key}
                            d={wedge(index)}
                            fill={fill}
                            fillOpacity={0.12 + 0.78 * (spray[key] / max)}
                            className={`stroke-surface ${motion.animate && seen ? 'pro-anim-fade' : ''}`}
                            strokeWidth={2}
                            style={{ ...motionStyle(motion, MOTION_MS.bar, index, 60), opacity: motion.animate && !seen ? 0 : undefined }}
                        />
                    ))}
                    <polyline points={`${cx},${cy} ${x1},${y1} ${x2},${y2} ${x3},${y3} ${cx},${cy}`} fill="none" stroke="#ffffff" strokeOpacity={0.85} strokeWidth={1.5} />
                    {[[x1, y1], [x2, y2], [x3, y3], [cx, cy]].map(([x, y], index) => (
                        <rect key={index} x={x - 4} y={y - 4} width={8} height={8} fill="#ffffff" transform={`rotate(45 ${x} ${y})`} />
                    ))}
                    {SECTORS.map((key, index) => {
                        const [x, y] = polar(cx, cy, r * 0.74, -36 + index * 18);
                        return (
                            <text key={key} x={x} y={y} textAnchor="middle" className="fill-ink text-[12px] font-extrabold" style={{ paintOrder: 'stroke', stroke: 'rgb(var(--surface))', strokeWidth: 3 }}>
                                <tspan x={x} dy="-0.2em">
                                    {t(`pro.ficha.zones.sectorsShort.${key}`)}
                                </tspan>
                                <tspan x={x} dy="1.2em">
                                    {spray[key]} %
                                </tspan>
                            </text>
                        );
                    })}
                </svg>
            </div>
            <div className="mt-2 flex justify-between gap-3 text-[11px] text-muted">
                <span>{t('pro.ficha.zones.moreColor')}</span>
                {pull && <span className="text-right">{t(`pro.ficha.zones.pull_${pull}`)}</span>}
            </div>
        </div>
    );
};

const Zones: React.FC<{ maps: HotColdMap[]; role: 'B' | 'P' }> = ({ maps, role }) => {
    const { t } = useTranslation();
    const order = ZONE_METRICS[role] as readonly string[];
    const available = [...maps].sort((a, b) => order.indexOf(a.metric) - order.indexOf(b.metric));
    const [metric, setMetric] = useState(available[0].metric);
    const map = available.find((item) => item.metric === metric) ?? available[0];
    const cells: HeatCell[] = map.zones.map((zone) => ({ zone: Number(zone.zone), value: numOf(zone.value), display: zone.value ?? '—' }));
    const label = (key: string) => t(`pro.ficha.zones.metrics.${key}`, { defaultValue: key });
    return (
        <div className="rounded-card bg-surface p-4 shadow-card ring-1 ring-inset ring-line/[0.06]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">{t(role === 'P' ? 'pro.ficha.zones.hotP' : 'pro.ficha.zones.hotB')}</h3>
                {available.length > 1 && (
                    <ProSegmented value={map.metric} onChange={setMetric} label={t('pro.ficha.zones.metricLabel')} size="md" fill={false} options={available.map((item) => ({ value: item.metric, label: label(item.metric) }))} />
                )}
            </div>
            <HeatGrid
                cells={cells}
                scale="heat"
                maxSize={260}
                label={t('pro.ficha.zones.gridAria', { metric: label(map.metric), list: cells.map((cell) => `${cell.zone}: ${cell.display}`).join(', ') })}
                legend={{ low: t('pro.ficha.zones.cold'), high: t('pro.ficha.zones.hot') }}
            />
            <p className="mt-2 text-center text-[11px] text-muted">{t(`pro.ficha.zones.metricNote.${map.metric}`, { defaultValue: '' })} {t('pro.ficha.zones.catcherView')}</p>
        </div>
    );
};
