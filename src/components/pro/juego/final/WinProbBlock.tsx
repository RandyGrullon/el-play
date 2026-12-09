import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail } from '../../../../types';
import type { GamePro, WinProb } from '../../../../lib/pro/juego';
import { floorAfter, inningLabel, inningStarts, keySwings, peakFor, type Side } from '../../../../lib/pro/previa-final';
import { TeamLogo } from '../../../ui/TeamLogo';
import { Enter, ProNote, ProSection, WinProbChart, fmtSigned, lastName } from '../../kit';
import { headlineOf, resultText } from './text';

// Probabilidad de ganar completa (MLB, por turno): área en los dos colores con las 3 jugadas clave que se pueden
// tocar, el pico del que perdió y desde cuándo el ganador no bajó de cierto número.

export const WinProbBlock: React.FC<{ game: GameDetail; pro?: GamePro; winProb: WinProb }> = ({ game, pro, winProb }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const swings = keySwings(winProb, game.atBats);
    const [selected, setSelected] = useState(0);
    const winner: Side = game.home.isWinner ? 'home' : 'away';
    const loser: Side = winner === 'away' ? 'home' : 'away';
    const last = winProb.last;
    const final = last ? (winner === 'home' ? last.home : last.away) : null;
    const peak = peakFor(winProb, loser);
    const first = swings[0];
    const floor = first && first.side === winner ? floorAfter(winProb, winner, first.play.i) : null;
    const starts = inningStarts(winProb.plays);
    const points = winProb.plays.map((play, x) => ({ x, top: 100 - play.home }));

    if (!winProb.plays.length) {
        return (
            <ProSection title={t('pro.final.wp.title')} aside={<span className="hidden min-[360px]:inline">{t('pro.final.wp.aside')}</span>}>
                <ProNote tone="neutral">{t('pro.final.wp.none')}</ProNote>
            </ProSection>
        );
    }

    const markers = swings.map((swing, index) => {
        const x = winProb.plays.findIndex((play) => play.i === swing.play.i);
        return {
            x,
            top: 100 - swing.play.home,
            badge: String(index + 1),
            name: t('pro.final.wp.marker', { n: index + 1, name: headlineOf(swing.atBat, t, lang), gain: fmtSigned(swing.gain, 1), team: game[swing.side].abbrev }),
            onSelect: () => setSelected(index),
            active: selected === index
        };
    });
    const current = swings[Math.min(selected, swings.length - 1)];
    const color = (side: Side) => (side === 'away' ? game.away.color : game.home.color);

    return (
        <ProSection title={t('pro.final.wp.title')} aside={<span className="hidden min-[360px]:inline">{t('pro.final.wp.aside')}</span>}>
            <div className="mb-2.5 flex items-end justify-between gap-3">
                {final !== null && (
                    <div className="flex items-center gap-2">
                        <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-white">
                            <TeamLogo team={game[winner]} size={21} />
                        </span>
                        <div>
                            <p className="font-condensed text-[28px] font-extrabold leading-none tabular-nums">{`${Math.round(final)} %`}</p>
                            <p className="text-[11px] font-semibold text-muted">{t('pro.final.wp.atEnd', { team: game[winner].abbrev })}</p>
                        </div>
                    </div>
                )}
                {peak && peak.value > 50 && (
                    <div className="text-right">
                        <p className="text-[10px] font-extrabold uppercase tracking-[1px] text-muted">{t('pro.final.wp.peak', { team: game[loser].abbrev })}</p>
                        <p className="font-condensed text-[22px] font-extrabold leading-none tabular-nums text-[rgb(var(--pro-down))]">{`${peak.value.toFixed(1)} %`}</p>
                        {peak.play.inning !== null && <p className="text-[11px] font-semibold text-muted">{inningLabel(peak.play.inning, peak.play.top, lang)}</p>}
                    </div>
                )}
            </div>
            {floor !== null && first && <p className="mb-2.5 text-xs leading-snug text-muted">{t('pro.final.wp.floor', { play: headlineOf(first.atBat, t, lang, true), team: game[winner].abbrev, value: floor.toFixed(1) })}</p>}

            <WinProbChart
                points={points}
                topTeam={game.away}
                bottomTeam={game.home}
                height={176}
                xDomain={[0, Math.max(1, points.length - 1)]}
                xTicks={starts.map((start) => ({ value: start.index, label: String(start.inning) }))}
                markers={markers}
                label={t('pro.final.wp.aria', {
                    away: game.away.abbrev,
                    home: game.home.abbrev,
                    winner: game[winner].abbrev,
                    final: final !== null ? Math.round(final) : '—',
                    peakTeam: game[loser].abbrev,
                    peak: peak ? peak.value.toFixed(1) : '—'
                })}
            />

            {swings.length > 0 && (
                <>
                    <div role="group" aria-label={t('pro.final.wp.keys')} className="mt-2.5 grid grid-cols-3 gap-2">
                        {swings.map((swing, index) => (
                            <button
                                key={swing.play.i}
                                type="button"
                                onClick={() => setSelected(index)}
                                aria-pressed={selected === index}
                                className={`flex min-h-11 min-w-0 flex-col items-start gap-1 rounded-2xl px-2 py-2 text-left min-[360px]:flex-row min-[360px]:items-center min-[360px]:gap-1.5 ${selected === index ? 'bg-[rgb(var(--gold)/0.16)] ring-1 ring-[rgb(var(--gold))]' : 'bg-raised'}`}
                            >
                                <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-gold text-[10px] font-extrabold text-[#14151a]">{index + 1}</span>
                                <span className="min-w-0 max-w-full">
                                    <span className="block break-words text-xs font-extrabold leading-tight">{lastName(swing.atBat.batter.name)}</span>
                                    <span className="block whitespace-nowrap font-condensed text-[13px] font-bold tabular-nums">
                                        {`${fmtSigned(swing.gain, 1)} %`}
                                    </span>
                                </span>
                            </button>
                        ))}
                    </div>
                    {current && (
                        <Enter key={current.play.i} className="mt-2.5 flex flex-col gap-1 rounded-2xl bg-raised px-3.5 py-3" aria-live="polite">
                            <span className="text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">
                                {[inningLabel(current.atBat.inning, current.atBat.top, lang), current.play.li !== null ? t('pro.final.wp.pressure', { value: current.play.li.toFixed(2) }) : null].filter(Boolean).join(' · ')}
                            </span>
                            <span className="text-sm font-bold leading-snug">
                                {headlineOf(current.atBat, t, lang)}
                                {(() => {
                                    const result = resultText(game, pro, current.atBat, t);
                                    return result ? `: ${result}` : '';
                                })()}
                            </span>
                            <span className="flex items-center gap-1.5 font-condensed text-[15px] font-semibold tabular-nums">
                                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: color(current.side) }} />
                                {t('pro.final.wp.change', { team: game[current.side].abbrev, from: current.before.toFixed(1), to: current.after.toFixed(1) })}
                            </span>
                        </Enter>
                    )}
                </>
            )}
        </ProSection>
    );
};
