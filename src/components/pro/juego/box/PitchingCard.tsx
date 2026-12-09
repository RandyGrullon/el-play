import React from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import type { NameBook } from '../../../../lib/pro/jugadas';
import { decisionOf, pitchingTotals } from '../../../../lib/pro/jugadas';
import { PlayerPhoto } from '../../../ui/PlayerPhoto';
import { TeamLogo } from '../../../ui/TeamLogo';
import { GrowBar, ModuleHeader, MOTION_MS, MOTION_STAGGER, motionStyle, useMotion } from '../../kit';
import { toneInk } from '../jugadas/parts';

type Side = 'away' | 'home';

// Fondo y tinta del chip de la decisión (la tinta un poco más cerca de la del tema: 4.5:1 en claro y en oscuro)
const DECISION_TONE: Record<string, { bg: string; ink: string | null }> = {
    W: { bg: 'bg-[rgb(var(--pro-up)/0.15)]', ink: 'pro-up' },
    L: { bg: 'bg-[rgb(var(--pro-down)/0.15)]', ink: 'pro-down' },
    S: { bg: 'bg-accent/15', ink: 'accent-ink' },
    H: { bg: 'bg-raised text-ink', ink: null },
    BS: { bg: 'bg-[rgb(var(--pro-warn)/0.15)]', ink: 'pro-warn' }
};

const DecisionChip: React.FC<{ kind: string; record: string | null; className?: string }> = ({ kind, record, className = '' }) => {
    const { t } = useTranslation();
    const tone = DECISION_TONE[kind];
    return (
        <span className={`shrink-0 rounded-full px-1.5 py-px text-[10.5px] font-extrabold ${tone.bg} ${className}`} style={tone.ink ? { color: toneInk(tone.ink) } : undefined}>
            {t(`pro.box.dec.${kind}`)}
            {record ? `, ${record}` : ''}
        </span>
    );
};

// Pitcheo del equipo: IP-H-C-CL-BB-K de cada lanzador y, debajo, sus pitcheos-strikes en barra, a cuántos
// enfrentó, rodados y elevados, corredores heredados y holds. La decisión (G/P/SV) en un chip con su récord.
export const PitchingCard: React.FC<{ game: GameDetail; pro?: GamePro; side: Side; names: NameBook }> = ({ game, pro, side, names }) => {
    const { t } = useTranslation();
    const motion = useMotion();
    const team = game[side];
    const lines = game.box[side].pitchers;
    const totals = pitchingTotals(lines);
    const stats = ['ip', 'h', 'r', 'er', 'bb', 'k'] as const;

    return (
        <section aria-labelledby={`pro-box-pit-${side}`} className="rounded-card bg-surface p-4 pb-3 shadow-card ring-1 ring-inset ring-line/[0.06]">
            <div className="mb-1 flex items-center gap-2">
                <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-white p-0.5">
                    <TeamLogo team={team} size={18} />
                </span>
                <ModuleHeader id={`pro-box-pit-${side}`} title={t('pro.box.pit.title', { team: team.name })} className="min-w-0 flex-1" />
            </div>
            {lines.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">{t('pro.box.noPitchers')}</p>
            ) : (
                <table className="w-full table-fixed border-collapse text-[13px]">
                    <caption className="sr-only">{t('pro.box.pit.caption', { team: team.name })}</caption>
                    <colgroup>
                        <col />
                        {stats.map((key) => (
                            <col key={key} className={key === 'ip' ? 'w-9' : 'w-[1.65rem] min-[360px]:w-7'} />
                        ))}
                    </colgroup>
                    <thead>
                        <tr className="h-11 text-[10px] font-extrabold uppercase tracking-[0.4px] text-muted">
                            <th scope="col" className="text-left">
                                {t('pro.box.pit.pitcher')}
                            </th>
                            {stats.map((key) => (
                                <th key={key} scope="col" className="text-right" title={t(`pro.box.pit.${key}Title`)}>
                                    {t(`pro.box.pit.${key}`)}
                                    <span className="sr-only"> ({t(`pro.box.pit.${key}Title`)})</span>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    {lines.map((line, index) => {
                        const extra = pro?.box[side].pitchers.find((entry) => entry.id === line.id);
                        const decision = decisionOf(line.note);
                        const name = names.label(line.id, line.name);
                        const full = names.full(line.id, line.name);
                        const season = extra?.season;
                        const record = season && season.w !== null && season.l !== null ? `${season.w}-${season.l}` : null;
                        const era = season?.era ?? line.era;
                        const strikeShare = line.np && line.st !== null ? line.st / line.np : null;
                        const seasonText = [record ? t('pro.box.pit.record', { record }) : null, era ? t('pro.box.pit.era', { era }) : null].filter(Boolean).join(' · ');
                        const facts = [
                            extra?.bf != null ? t('pro.box.pit.bf', { count: extra.bf }) : null,
                            extra?.go != null && extra?.ao != null ? `${t('pro.box.pit.go', { count: extra.go })}, ${t('pro.box.pit.ao', { count: extra.ao })}` : null
                        ].filter(Boolean);
                        const chips = [
                            extra && extra.ir > 0 ? t('pro.box.pit.inherited', { count: extra.ir, scored: extra.irs }) : null,
                            extra && extra.hld > 0 ? t('pro.box.pit.hold') : null,
                            extra && extra.bs > 0 ? t('pro.box.pit.blown') : null
                        ].filter(Boolean) as string[];
                        return (
                                <tbody key={line.id} className={`border-t border-line/[0.08] ${motion.animate ? 'pro-anim-enter' : ''}`} style={motionStyle(motion, MOTION_MS.flip, index, MOTION_STAGGER.row)}>
                                    <tr>
                                        <th scope="row" className="pb-1 pt-2.5 text-left font-normal">
                                            <span className="flex min-w-0 items-center gap-2">
                                                <PlayerPhoto personId={line.id} name={full} size={32} team={team} className="hidden min-[360px]:inline-block" />
                                                <span className="min-w-0">
                                                    <span className="flex min-w-0 items-center gap-1.5">
                                                        <b className="truncate text-[14px] font-extrabold">{name}</b>
                                                        {decision && <DecisionChip kind={decision.kind} record={decision.record} className="hidden min-[360px]:inline" />}
                                                    </span>
                                                    <span className="hidden truncate text-[11px] text-muted min-[360px]:block">{seasonText}</span>
                                                </span>
                                            </span>
                                        </th>
                                        {stats.map((key) => (
                                            <td key={key} className={`pt-2.5 text-right align-middle font-condensed text-[16px] font-bold tabular-nums ${key === 'ip' ? 'font-extrabold' : ''} ${key !== 'ip' && !line[key] ? 'text-muted' : ''}`}>
                                                {line[key]}
                                            </td>
                                        ))}
                                    </tr>
                                    <tr>
                                        <td colSpan={7} className="pb-2.5">
                                            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted min-[360px]:pl-10">
                                                {(seasonText || decision) && (
                                                    <span className="flex w-full items-center gap-1.5 min-[360px]:hidden">
                                                        {decision && <DecisionChip kind={decision.kind} record={decision.record} />}
                                                        {seasonText}
                                                    </span>
                                                )}
                                                {line.np !== null && (
                                                    <span className="inline-flex items-center gap-2">
                                                        {strikeShare !== null && <GrowBar value={strikeShare} index={index} className="h-1.5 w-14" />}
                                                        <span
                                                            className="font-condensed text-[14px] font-bold tabular-nums text-ink"
                                                            aria-label={t('pro.box.pit.npAria', { np: t('pro.box.pit.pitches', { count: line.np }), st: t('pro.box.pit.strikes', { count: line.st ?? 0 }) })}
                                                        >
                                                            {line.np}
                                                            {line.st !== null ? `-${line.st}` : ''}
                                                        </span>
                                                    </span>
                                                )}
                                                {facts.length > 0 && <span>{facts.join(' · ')}</span>}
                                                {chips.map((chip) => (
                                                    <span key={chip} className="rounded-full bg-raised px-2 py-px text-[11px] font-semibold text-ink">
                                                        {chip}
                                                    </span>
                                                ))}
                                            </span>
                                        </td>
                                    </tr>
                                </tbody>
                        );
                    })}
                    <tfoot>
                        <tr className="h-11 border-t border-line/20 font-extrabold">
                            <th scope="row" className="text-left text-[13px]">
                                {t('pro.box.totals')}
                                {totals.np !== null && <span className="block text-[11px] font-semibold text-muted min-[400px]:inline min-[400px]:text-[13px]"><span className="hidden min-[400px]:inline"> · </span>{t('pro.box.pit.totalPitches', { np: t('pro.box.pit.pitches', { count: totals.np }), st: t('pro.box.pit.strikes', { count: totals.st ?? 0 }) })}</span>}
                            </th>
                            {stats.map((key) => (
                                <td key={key} className="text-right font-condensed text-[16px] tabular-nums">
                                    {totals[key]}
                                </td>
                            ))}
                        </tr>
                    </tfoot>
                </table>
            )}
            <p className="mt-2 text-[11.5px] leading-4 text-muted">{t('pro.box.pit.legend')}</p>
        </section>
    );
};
