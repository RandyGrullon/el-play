import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PlayerDetail } from '../../../lib/stats';
import { numOf } from '../../../lib/advanced';
import { eraOf, slashOf, vsTeamsOf } from '../../../lib/pro/estadisticas';
import type { PlayerPro } from '../../../types/pro-liga';
import { HBarChart, ModuleHeader, ProSegmented, segmentedPanelProps, type HBarRow } from '../kit';
import { TeamLogo } from '../../ui/TeamLogo';
import { era, monthName, rate } from './format';

// Por rival (del juego a juego de la temporada) y mes a mes (MLB byMonth): su OPS (o EFE) contra cada equipo y en
// cada mes, en barras que salen de su cifra de la temporada: a la derecha, mejor que su promedio.
export const ByOpponentMonth: React.FC<{ player: PlayerDetail; pro?: PlayerPro }> = ({ player, pro }) => {
    const { t, i18n } = useTranslation();
    const [view, setView] = useState<'rival' | 'month'>('rival');
    const pitcher = player.role === 'P';
    const season = numOf(pitcher ? player.pitching?.era : player.hitting?.ops);
    const write = pitcher ? era : rate;

    const rivals = useMemo((): HBarRow[] => {
        const list = vsTeamsOf(player.log, player.role);
        const teams = new Map(player.log.filter((game) => game.opponent).map((game) => [game.opponent!.id, game.opponent!]));
        return list
            .map((row) => {
                const value = pitcher ? (row.pitching ? eraOf(row.pitching) : null) : row.hitting ? slashOf(row.hitting).ops : null;
                const team = teams.get(row.opponentId)!;
                const sample = pitcher ? t('pro.ficha.byRival.ip', { count: row.g, ip: `${Math.floor((row.pitching?.outs ?? 0) / 3)}.${(row.pitching?.outs ?? 0) % 3}` }) : t('pro.ficha.byRival.pa', { count: row.g, pa: row.hitting?.pa ?? 0 });
                return {
                    id: String(row.opponentId),
                    name: `${team.name} (${sample})`,
                    label: (
                        <span className="flex min-w-0 items-center gap-1.5">
                            <TeamLogo team={{ ...team, name: team.abbrev }} size={20} />
                            <span className="min-w-0">
                                <span className="block text-[12px] font-extrabold leading-4">{team.abbrev}</span>
                                <span className="block truncate text-[10px] font-semibold leading-3 text-muted">{sample}</span>
                            </span>
                        </span>
                    ),
                    value,
                    display: write(value),
                    color: team.color
                };
            })
            .filter((row) => row.value !== null)
            .sort((a, b) => (pitcher ? a.value! - b.value! : b.value! - a.value!));
    }, [player.log, player.role, pitcher, t, write]);

    const months = useMemo((): HBarRow[] => {
        return (pro?.byMonth ?? [])
            .map((item) => {
                const line = item.line as unknown as Record<string, unknown>;
                const value = pitcher ? numOf(line.era as string) : numOf(line.ops as string);
                const sample = pitcher ? t('pro.ficha.byMonth.ip', { ip: (line.ip as string) ?? '—' }) : t('pro.ficha.byMonth.pa', { pa: (line.pa as number) ?? 0 });
                const label = `${monthName(item.month, i18n.language)} ${String(item.year).slice(2)}`;
                return {
                    id: `${item.year}-${item.month}`,
                    name: `${label} (${sample})`,
                    label: (
                        <span className="min-w-0">
                            <span className="block text-[12px] font-extrabold capitalize leading-4">{label}</span>
                            <span className="block truncate text-[10px] font-semibold leading-3 text-muted">{sample}</span>
                        </span>
                    ),
                    value,
                    display: write(value),
                    color: 'rgb(var(--accent))'
                };
            })
            .filter((row) => row.value !== null);
    }, [pro?.byMonth, pitcher, t, i18n.language, write]);

    const hasRivals = rivals.length >= 2;
    const hasMonths = months.length >= 2;
    if (!hasRivals && !hasMonths) return null;
    const current = view === 'month' && hasMonths ? 'month' : hasRivals ? 'rival' : 'month';
    const rows = current === 'rival' ? rivals : months;

    return (
        <section aria-labelledby="pro-ficha-split" className="space-y-3">
            <ModuleHeader id="pro-ficha-split" title={t('pro.ficha.byRival.title')} aside={t(pitcher ? 'pro.ficha.byRival.asideP' : 'pro.ficha.byRival.asideB', { season: write(season) })} />
            <div className="rounded-card bg-surface p-4 shadow-card ring-1 ring-inset ring-line/[0.06]">
                {hasRivals && hasMonths && (
                    <ProSegmented
                        className="mb-3"
                        value={current}
                        onChange={setView}
                        label={t('pro.ficha.byRival.switch')}
                        idPrefix="pro-ficha-split"
                        options={[
                            { value: 'rival', label: t('pro.ficha.byRival.rival') },
                            { value: 'month', label: t('pro.ficha.byRival.month') }
                        ]}
                    />
                )}
                <div {...(hasRivals && hasMonths ? segmentedPanelProps('pro-ficha-split', current) : {})}>
                    <HBarChart
                        key={current}
                        rows={rows}
                        label={t(current === 'rival' ? 'pro.ficha.byRival.ariaRival' : 'pro.ficha.byRival.ariaMonth', { metric: t(pitcher ? 'pro.ficha.byRival.era' : 'pro.ficha.byRival.ops') })}
                        center={season ?? undefined}
                        lowerIsBetter={pitcher}
                        labelWidth={78}
                    />
                </div>
                <p className="mt-3 text-[11px] leading-snug text-muted">{t(current === 'rival' ? 'pro.ficha.byRival.noteRival' : 'pro.ficha.byRival.noteMonth')}</p>
            </div>
        </section>
    );
};
