import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail, LineHalf } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import { lastOf } from '../../../../lib/pro/jugadas';
import { TeamLogo } from '../../../ui/TeamLogo';
import { ProSection, ProSegmented, segmentedPanelProps, teamInk } from '../../kit';

type Metric = 'r' | 'h' | 'lob';
type Side = 'away' | 'home';

/** Valor de una mitad: lo de la pizarra PRO (R/H/E/LOB) o, sin ella, las carreras del Lite */
const valueOf = (game: GameDetail, pro: GamePro | undefined, n: number, side: Side, metric: Metric): number | null => {
    const line = pro?.linescore.find((entry) => entry.n === n)?.[side];
    if (line) return line[metric];
    if (metric === 'r') return game.linescore.find((entry) => entry.n === n)?.[side] ?? null;
    return null;
};

const totalOf = (game: GameDetail, pro: GamePro | undefined, side: Side, key: keyof LineHalf) => {
    const fromPro = pro?.totals?.[side]?.[key];
    if (fromPro !== undefined && fromPro !== null) return fromPro;
    const team = game[side];
    return key === 'r' ? team.runs : key === 'h' ? team.hits : key === 'e' ? team.errors : team.lob;
};

// Pizarra por entradas con C H E LOB fijos a la derecha; arriba se elige qué se ve en cada entrada
// (carreras, hits o quedados en base). Las entradas grandes se resaltan; la «x» es la baja que no hizo falta.
export const Linescore: React.FC<{ game: GameDetail; pro?: GamePro }> = ({ game, pro }) => {
    const { t } = useTranslation();
    const [metric, setMetric] = useState<Metric>('r');
    const hasPro = !!pro?.linescore.length;
    const played = Math.max(game.linescore.length, pro?.linescore.length ?? 0);
    const innings = Array.from({ length: Math.max(game.scheduledInnings || 9, played) }, (_, index) => index + 1);
    const live = game.state === 'live' && game.inning ? game.inning : null;
    const decisions = game.decisions;

    const cell = (n: number, side: Side) => {
        const value = valueOf(game, pro, n, side, metric);
        if (value === null || value === undefined) {
            // La baja del último inning que no se jugó porque el local ya ganaba
            const skipped = game.state === 'final' && side === 'home' && n === played && n >= (game.scheduledInnings || 9);
            return { text: skipped ? 'x' : '', style: undefined, strong: false };
        }
        if (metric === 'lob') {
            const alpha = Math.min(0.5, value * 0.15);
            return { text: String(value), style: value ? { backgroundColor: `rgb(var(--pro-warn) / ${alpha})` } : undefined, strong: false };
        }
        const big = value >= 3;
        return { text: String(value), style: big ? { backgroundColor: 'rgb(var(--accent))', color: '#fff' } : undefined, strong: big };
    };

    const options: { value: Metric; label: string }[] = [
        { value: 'r', label: t('pro.box.line.runs') },
        { value: 'h', label: t('pro.box.line.hits') },
        { value: 'lob', label: t('pro.box.line.lob') }
    ];

    return (
        <ProSection title={t('pro.box.line.title')} bodyClassName="px-3 pb-3 pt-4 min-[360px]:px-4">
            {hasPro && (
                <ProSegmented value={metric} onChange={setMetric} options={options} label={t('pro.box.line.metric')} idPrefix="pro-box-line" fill={false} className="mb-3 w-fit" />
            )}
            <div {...(hasPro ? segmentedPanelProps('pro-box-line', metric) : {})} className="-mx-1 overflow-x-auto scrollbar-none">
                <table className="w-full border-separate border-spacing-x-0 border-spacing-y-1 text-center font-condensed tabular-nums">
                    <caption className="sr-only">{t('pro.box.line.caption', { metric: options.find((option) => option.value === metric)?.label })}</caption>
                    <thead>
                        <tr className="text-[11px] font-bold text-muted">
                            <th scope="col" className="sticky left-0 z-[1] w-7 bg-surface pl-0.5 text-left font-sans min-[360px]:w-[3.25rem] min-[360px]:pl-1">
                                <span className="sr-only">{t('pro.box.line.team')}</span>
                            </th>
                            {innings.map((n) => {
                                const now = live?.n === n;
                                const color = now ? game[live!.isTop ? 'away' : 'home'].color : null;
                                return (
                                    <th key={n} scope="col" className="min-w-[0.85rem] px-px font-sans">
                                        <span className={`inline-flex h-5 min-w-[0.9rem] items-center justify-center rounded-md ${now ? 'font-extrabold' : ''}`} style={color ? { backgroundColor: color, color: teamInk(color) } : undefined}>
                                            {n}
                                        </span>
                                    </th>
                                );
                            })}
                            {(['r', 'h', 'e', 'lob'] as const).map((key, index) => (
                                <th key={key} scope="col" className={`font-sans ${key === 'lob' ? 'min-w-[1.6rem]' : 'min-w-[1.1rem]'} ${index === 0 ? 'pl-1.5' : ''}`} title={t(`pro.box.line.total.${key}`)}>
                                    {t(`pro.box.line.short.${key}`)}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {(['away', 'home'] as const).map((side) => {
                            const team = game[side];
                            return (
                                <tr key={side} className="text-[14px] font-bold min-[360px]:text-[15px]">
                                    <th scope="row" className="sticky left-0 z-[1] bg-surface pl-0.5 text-left min-[360px]:pl-1">
                                        <span className="inline-flex items-center gap-1 font-sans text-[12.5px] font-extrabold min-[360px]:gap-1.5 min-[360px]:text-[13px]">
                                            <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-white p-0.5">
                                                <TeamLogo team={team} size={18} />
                                            </span>
                                            <span className="hidden min-[360px]:inline">{team.abbrev}</span>
                                            <span className="sr-only min-[360px]:hidden">{team.abbrev}</span>
                                        </span>
                                    </th>
                                    {innings.map((n) => {
                                        const value = cell(n, side);
                                        return (
                                            <td key={n} className="px-px">
                                                <span className={`inline-flex h-7 min-w-[0.95rem] items-center justify-center rounded-md min-[360px]:min-w-[1.1rem] ${value.strong ? 'font-extrabold' : ''} ${value.text === 'x' ? 'text-muted' : ''}`} style={value.style}>
                                                    {value.text}
                                                </span>
                                            </td>
                                        );
                                    })}
                                    {(['r', 'h', 'e', 'lob'] as const).map((key, index) => (
                                        <td key={key} className={`${index === 0 ? 'pl-1.5 text-[17px] font-extrabold' : 'text-muted'} ${index === 1 ? 'text-ink' : ''}`}>
                                            {totalOf(game, pro, side, key) ?? '—'}
                                        </td>
                                    ))}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            {game.state === 'final' && (decisions.winner || decisions.loser) && (
                <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                    {decisions.winner && (
                        <span>
                            <b className="font-extrabold text-[rgb(var(--pro-up))]">{t('pro.box.dec.W')}</b> {lastOf(decisions.winner.name)}
                            {decisions.winner.wins !== null && ` (${decisions.winner.wins}-${decisions.winner.losses}${decisions.winner.era ? `, ${decisions.winner.era}` : ''})`}
                        </span>
                    )}
                    {decisions.loser && (
                        <span>
                            <b className="font-extrabold text-[rgb(var(--pro-down))]">{t('pro.box.dec.L')}</b> {lastOf(decisions.loser.name)}
                            {decisions.loser.wins !== null && ` (${decisions.loser.wins}-${decisions.loser.losses}${decisions.loser.era ? `, ${decisions.loser.era}` : ''})`}
                        </span>
                    )}
                    {decisions.save ? (
                        <span>
                            <b className="font-extrabold text-accent-ink">{t('pro.box.dec.S')}</b> {lastOf(decisions.save.name)}
                            {decisions.save.saves != null && ` (${decisions.save.saves})`}
                        </span>
                    ) : (
                        <span>{t('pro.box.dec.noSave')}</span>
                    )}
                </p>
            )}
        </ProSection>
    );
};
