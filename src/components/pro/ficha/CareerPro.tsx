import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { HittingLine, PitchingLine, PlayerDetail, StatsTeam } from '../../../lib/stats';
import { numOf } from '../../../lib/advanced';
import { eraOf, ipOf, slashOf, sumHitting, sumPitching, whipOf } from '../../../lib/pro/estadisticas';
import { useLeague } from '../../../store/LeagueContext';
import type { PlayerPro, ProPhaseId } from '../../../types/pro-liga';
import { ChipButton, ChipRow, ModuleHeader, MOTION_MS, motionStyle, useInView, useMotion } from '../kit';
import { TeamLogo } from '../../ui/TeamLogo';
import { era, rate } from './format';

interface CareerLine {
    season: number;
    team: StatsTeam | null;
    hitting: HittingLine | null;
    pitching: PitchingLine | null;
    pts: number;
}

const shortSeason = (season: number, league: string) => (league === 'lidom' ? `${String(season).slice(2)}-${String(season + 1).slice(2)}` : String(season));

// Carrera en la liga: barras de OPS (o EFE) por temporada en el color de su equipo y la tabla por temporada con la
// fila «Total» fija (el total de carrera de MLB). Con más de una fase (Round Robin, final) se elige cuál ver.
export const CareerPro: React.FC<{ player: PlayerDetail; pro?: PlayerPro }> = ({ player, pro }) => {
    const { t } = useTranslation();
    const { activeLeague } = useLeague();
    const pitcher = player.role === 'P';
    const phases = useMemo(() => [...new Set((pro?.career ?? []).map((row) => row.phase).filter((phase): phase is ProPhaseId => !!phase))], [pro?.career]);
    const [phase, setPhase] = useState<ProPhaseId | null>(null);
    const active = phase && phases.includes(phase) ? phase : phases[0] ?? null;
    const [ref, seen] = useInView<HTMLDivElement>();
    const motion = useMotion();

    const rows: CareerLine[] = useMemo(() => {
        if (pro?.career?.length) {
            return pro.career
                .filter((row) => row.phase === active)
                .map((row) => ({ season: row.season, team: row.team, hitting: (row.hitting as HittingLine | undefined) ?? null, pitching: (row.pitching as PitchingLine | undefined) ?? null, pts: row.pts }))
                .sort((a, b) => b.season - a.season);
        }
        return player.career.map((row) => ({ season: row.season, team: row.team, hitting: row.hitting ?? null, pitching: row.pitching ?? null, pts: row.pts })).sort((a, b) => b.season - a.season);
    }, [pro?.career, player.career, active]);
    if (!rows.length) return null;

    const valueOf = (row: { hitting: HittingLine | null; pitching: PitchingLine | null }) => (pitcher ? numOf(row.pitching?.era) : numOf(row.hitting?.ops));
    const games = (row: CareerLine) => (pitcher ? row.pitching?.g : row.hitting?.g) ?? 0;
    const totalFromMlb = pro?.careerTotals?.find((row) => row.phase === active);
    const hits = sumHitting(rows.map((row) => row.hitting));
    const pitches = sumPitching(rows.map((row) => row.pitching));
    const total = {
        g: totalFromMlb ? (pitcher ? (totalFromMlb.pitching as PitchingLine | undefined)?.g : (totalFromMlb.hitting as HittingLine | undefined)?.g) ?? 0 : pitcher ? pitches.g : hits.g,
        hitting: (totalFromMlb?.hitting as HittingLine | undefined) ?? null,
        pitching: (totalFromMlb?.pitching as PitchingLine | undefined) ?? null,
        pts: totalFromMlb ? totalFromMlb.pts : Math.round(rows.reduce((sum, row) => sum + row.pts, 0) * 10) / 10
    };
    const teams = new Set(rows.map((row) => row.team?.id).filter(Boolean)).size;
    const slash = slashOf(hits);
    const totalCells = pitcher
        ? [
              total.g,
              total.pitching ? `${total.pitching.w}-${total.pitching.l}` : '—',
              total.pitching ? total.pitching.era : era(eraOf(pitches)),
              total.pitching ? total.pitching.ip : ipOf(pitches.outs),
              total.pitching ? total.pitching.k : pitches.k,
              total.pitching ? total.pitching.whip : era(whipOf(pitches))
          ]
        : [total.g, total.hitting ? total.hitting.avg : rate(slash.avg), total.hitting ? total.hitting.obp : rate(slash.obp), total.hitting ? total.hitting.ops : rate(slash.ops), total.hitting ? total.hitting.hr : hits.hr, total.hitting ? total.hitting.sb : hits.sb];
    const cells = (row: CareerLine) =>
        pitcher
            ? [games(row), row.pitching ? `${row.pitching.w}-${row.pitching.l}` : '—', row.pitching?.era ?? '—', row.pitching?.ip ?? '—', row.pitching?.k ?? 0, row.pitching?.whip ?? '—']
            : [games(row), row.hitting?.avg ?? '—', row.hitting?.obp ?? '—', row.hitting?.ops ?? '—', row.hitting?.hr ?? 0, row.hitting?.sb ?? 0];
    const head = pitcher ? ['g', 'wl', 'era', 'ip', 'k', 'whip'] : ['g', 'avg', 'obp', 'ops', 'hr', 'sb'];

    // Barras de la más vieja a la más nueva
    const chrono = [...rows].reverse();
    const values = chrono.map((row) => valueOf(row));
    const max = Math.max(0.001, ...values.filter((value): value is number => value !== null));
    const totalGames = rows.reduce((sum, row) => sum + games(row), 0);

    return (
        <section aria-labelledby="pro-ficha-career" className="space-y-3">
            <ModuleHeader id="pro-ficha-career" title={t('pro.ficha.career.title', { league: t(`leagues.${activeLeague}.name`) })} />
            {phases.length > 1 && (
                <ChipRow label={t('pro.ficha.career.phase')} bleed={false}>
                    {phases.map((item) => (
                        <ChipButton key={item} active={item === active} onClick={() => setPhase(item)}>
                            {t(`pro.estadisticas.phases.${item}`)}
                        </ChipButton>
                    ))}
                </ChipRow>
            )}
            <div className="overflow-hidden rounded-card bg-surface shadow-card ring-1 ring-inset ring-line/[0.06]">
                {chrono.length > 1 && (
                    <div ref={ref} className="px-4 pb-2 pt-4">
                        <div className="mb-2 flex items-baseline justify-between gap-2">
                            <h3 className="text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">{t(pitcher ? 'pro.ficha.career.barsP' : 'pro.ficha.career.barsB')}</h3>
                            <span className="text-[12px] font-semibold text-muted">{t('pro.ficha.career.summary', { count: rows.length, games: totalGames })}</span>
                        </div>
                        <div
                            className="flex h-[120px] items-end gap-1.5"
                            role="img"
                            aria-label={t('pro.ficha.career.barsAria', { metric: t(pitcher ? 'pro.ficha.byRival.era' : 'pro.ficha.byRival.ops'), list: chrono.map((row, index) => `${shortSeason(row.season, activeLeague)}: ${pitcher ? era(values[index]) : rate(values[index])}`).join(', ') })}
                        >
                            {chrono.map((row, index) => {
                                const value = values[index];
                                const height = value === null ? 4 : Math.max(4, (value / max) * 86);
                                const viewing = row.season === player.season;
                                return (
                                    <div key={`${row.season}-${row.team?.id}`} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1" aria-hidden="true">
                                        <span className={`text-[11px] tabular-nums ${viewing ? 'font-extrabold' : 'font-semibold text-muted'}`}>{pitcher ? era(value) : rate(value)}</span>
                                        <span
                                            className={`block w-full max-w-[44px] rounded-t-lg ${motion.animate && seen ? 'pro-anim-grow-y' : ''}`}
                                            style={{
                                                height,
                                                background: row.team?.color || 'rgb(var(--accent))',
                                                opacity: viewing ? 1 : 0.72,
                                                transform: motion.animate && !seen ? 'scaleY(0)' : undefined,
                                                transformOrigin: 'center bottom',
                                                ...motionStyle(motion, MOTION_MS.bar, index)
                                            }}
                                        />
                                        <span className={`text-[10px] ${viewing ? 'font-extrabold' : 'font-semibold text-muted'}`}>{shortSeason(row.season, activeLeague)}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
                <div className="overflow-x-auto scrollbar-none">
                    <table className="w-full border-separate border-spacing-0 whitespace-nowrap text-[13px] tabular-nums">
                        <caption className="sr-only">{t('pro.ficha.career.caption')}</caption>
                        <thead>
                            <tr className="text-[10px] font-extrabold uppercase tracking-[0.3px] text-muted">
                                <th scope="col" className="sticky left-0 z-[1] h-10 bg-surface pl-4 pr-1 text-left">
                                    {t('statsPage.labels.season')}
                                </th>
                                <th scope="col" className="px-1 text-left">
                                    {t('statsPage.labels.team')}
                                </th>
                                {head.map((key) => (
                                    <th key={key} scope="col" className="px-1.5 text-right">
                                        {t(`statsPage.labels.${key}`, { defaultValue: t(`pro.estadisticas.cols.${key}.short`) })}
                                    </th>
                                ))}
                                <th scope="col" className="pl-1.5 pr-4 text-right">
                                    {t('statsPage.labels.pts')}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => {
                                const viewing = row.season === player.season;
                                return (
                                    <tr key={`${row.season}-${row.team?.id}`} className={`h-11 ${viewing ? 'bg-accent/[0.06] font-extrabold' : ''}`}>
                                        <th scope="row" className={`sticky left-0 z-[1] border-t border-line/[0.08] pl-4 pr-1 text-left font-bold ${viewing ? 'bg-[linear-gradient(rgb(var(--accent)/0.06),rgb(var(--accent)/0.06)),rgb(var(--surface))]' : 'bg-surface'}`}>
                                            {shortSeason(row.season, activeLeague).length > 4 ? `${row.season}-${String(row.season + 1).slice(2)}` : row.season}
                                        </th>
                                        <td className="border-t border-line/[0.08] px-1">
                                            {row.team ? (
                                                <span className="flex items-center gap-1">
                                                    <TeamLogo team={{ ...row.team, name: row.team.abbrev }} size={18} />
                                                    <span className="sr-only">{row.team.name}</span>
                                                </span>
                                            ) : (
                                                '—'
                                            )}
                                        </td>
                                        {cells(row).map((value, index) => (
                                            <td key={index} className="border-t border-line/[0.08] px-1.5 text-right font-semibold">
                                                {value}
                                            </td>
                                        ))}
                                        <td className={`border-t border-line/[0.08] pl-1.5 pr-4 text-right font-extrabold ${row.pts < 0 ? 'text-[rgb(var(--pro-down))]' : ''}`}>{row.pts < 0 ? `−${Math.abs(row.pts)}` : row.pts}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                        <tfoot>
                            <tr className="h-11 font-extrabold">
                                <th scope="row" className="sticky left-0 z-[1] border-t border-line/20 bg-surface pl-4 pr-1 text-left">
                                    {t('pro.ficha.career.total')}
                                </th>
                                <td className="border-t border-line/20 px-1 text-[11px] font-semibold text-muted">{t('pro.ficha.career.teams', { count: teams })}</td>
                                {totalCells.map((value, index) => (
                                    <td key={index} className="border-t border-line/20 px-1.5 text-right">
                                        {value}
                                    </td>
                                ))}
                                <td className="border-t border-line/20 pl-1.5 pr-4 text-right text-[rgb(var(--pro-fantasy))]">{total.pts}</td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </div>
        </section>
    );
};
