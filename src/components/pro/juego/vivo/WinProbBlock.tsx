import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Flame } from 'lucide-react';
import type { GameDetail } from '../../../../types';
import type { GamePro, WinProb } from '../../../../lib/pro/juego';
import { describePlay, eventName } from '../../../../lib/baseball';
import { basesBefore, highPressure, keyPlays, probBefore, winProbPoints, PRESSURE_MIN } from '../../../../lib/pro/vivo';
import { Chip, CountUp, ProNote, ProSection, WinProbChart, fmtPercent, lastName, type WinProbMarker } from '../../kit';
import { halfInning } from './parts';

// Probabilidad de ganar (MLB, por turno): área partida en el 50 % con el color de cada equipo, las 3 jugadas que
// más la movieron (se tocan para leerlas) y el chip de presión cuando el índice de presión llega a 2.

interface WinProbBlockProps {
    game: GameDetail;
    pro?: GamePro;
    winProb?: WinProb;
}

export const WinProbBlock: React.FC<WinProbBlockProps> = ({ game, pro, winProb }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const [picked, setPicked] = useState<number | null>(null);
    const live = game.state === 'live';
    const plays = winProb?.plays ?? [];
    const key = keyPlays(winProb, game.atBats);
    const selected = key.find((play) => play.i === picked) ?? key[0] ?? null;

    if (!plays.length) {
        return (
            <ProSection title={t('pro.vivo.wp.title')}>
                <ProNote tone="pending">{winProb ? t('pro.vivo.wp.none') : t('pro.vivo.wp.loading')}</ProNote>
            </ProSection>
        );
    }

    const { points, xOf } = winProbPoints(winProb);
    const last = winProb?.last ?? { home: plays[plays.length - 1].home, away: 100 - plays[plays.length - 1].home, li: plays[plays.length - 1].li };
    const leader = last.away >= last.home ? 'away' : 'home';
    const innings = Math.max(game.scheduledInnings || 9, ...plays.map((play) => play.inning ?? 0));
    const maxLi = plays.reduce<{ li: number; i: number } | null>((best, play) => (typeof play.li === 'number' && (!best || play.li > best.li) ? { li: play.li, i: play.i } : best), null);
    const maxPlay = maxLi ? game.atBats.find((atBat) => atBat.i === maxLi.i) : null;
    const nowLi = live ? last.li : null;
    const fmtLi = (value: number) => `×${value.toFixed(2)}`;

    const markers: WinProbMarker[] = key.map((play) => ({
        x: xOf.get(play.i) ?? 0,
        top: play.top,
        badge: String(play.rank),
        name: t('pro.vivo.wp.markerAria', {
            rank: play.rank,
            event: play.atBat ? eventName(play.atBat, lang) : '',
            name: play.atBat ? lastName(play.atBat.batter.name) : '',
            gain: fmtPercent(play.gain, 1, lang, true),
            team: game[play.side].abbrev
        }),
        onSelect: () => setPicked(play.i),
        active: selected?.i === play.i
    }));

    const detail = selected?.atBat ?? null;
    const bases = detail ? basesBefore(pro?.plays.find((play) => play.i === detail.i)) : [];
    const before = selected ? probBefore(winProb, selected.i, selected.side) : null;
    const after = selected ? (selected.side === 'away' ? selected.top : 100 - selected.top) : null;

    return (
        <ProSection title={t('pro.vivo.wp.title')} bodyClassName="p-4 space-y-3">
            {/* Visitante a la izquierda y local a la derecha, como la cabecera; el que va arriba en grande */}
            <div className="flex items-end justify-between gap-3">
                {(['away', 'home'] as const).map((side) => {
                    const lead = side === leader;
                    return (
                        <p key={side} className={`flex items-baseline gap-2 whitespace-nowrap ${side === 'home' ? 'flex-row-reverse' : ''} ${lead ? '' : 'text-muted'}`}>
                            <span aria-hidden="true" className="h-3 w-3 self-center rounded-[4px]" style={{ backgroundColor: game[side].color }} />
                            <span className="text-sm font-extrabold">{game[side].abbrev}</span>
                            {lead ? (
                                <CountUp value={last[side]} format={(value) => fmtPercent(value, 1, lang, true)} className="font-condensed text-[34px] font-extrabold leading-none tabular-nums min-[360px]:text-[40px]" />
                            ) : (
                                <span className="font-condensed text-xl font-extrabold tabular-nums min-[360px]:text-2xl">{fmtPercent(last[side], 1, lang, true)}</span>
                            )}
                        </p>
                    );
                })}
            </div>
            <WinProbChart
                points={points}
                topTeam={game.away}
                bottomTeam={game.home}
                xDomain={[0, innings]}
                xTicks={Array.from({ length: innings }, (_, index) => ({ value: index + 0.5, label: String(index + 1), strong: live && game.inning?.n === index + 1 }))}
                markers={markers}
                live={live}
                height={168}
                label={t('pro.vivo.wp.aria', { away: game.away.abbrev, home: game.home.abbrev, awayPct: fmtPercent(last.away, 1, lang, true), homePct: fmtPercent(last.home, 1, lang, true), count: plays.length })}
            />

            {key.length > 0 && (
                <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-3" role="group" aria-label={t('pro.vivo.wp.keyPlays')}>
                    {key.map((play) => {
                        const active = selected?.i === play.i;
                        return (
                            <button
                                key={play.i}
                                type="button"
                                onClick={() => setPicked(play.i)}
                                aria-pressed={active}
                                className={`flex min-h-11 min-w-0 items-center gap-2 rounded-2xl px-2 py-2 text-left min-[360px]:min-h-[64px] transition-colors ${active ? 'bg-accent/15 ring-1 ring-inset ring-accent/40' : 'bg-raised'}`}
                            >
                                <span aria-hidden="true" className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-ink text-[11px] font-extrabold ${active ? 'bg-ink text-bg' : ''}`}>
                                    {play.rank}
                                </span>
                                <span className="min-w-0 leading-tight">
                                    <span className="block whitespace-nowrap font-condensed text-[17px] font-extrabold tabular-nums">
                                        +{fmtPercent(play.gain, 1, lang, true)}
                                    </span>
                                    <span className="block truncate text-[11px] font-bold text-muted">{play.atBat ? lastName(play.atBat.batter.name) : game[play.side].abbrev}</span>
                                    {play.atBat && <span className="block text-[11px] text-muted">{halfInning(play.atBat.inning, play.atBat.top, lang)}</span>}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}

            {selected && detail && (
                <div className="rounded-2xl bg-raised p-3" aria-live="polite">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="min-w-[60%] flex-1 text-[12px] font-extrabold uppercase tracking-[0.8px] text-accent-ink">
                            {halfInning(detail.inning, detail.top, lang)} · {eventName(detail, lang)}
                            {bases.length > 0 && ` ${t('pro.vivo.wp.withRunners', { count: bases.length, bases: bases.map((base) => t(`pro.vivo.base.${base}`)).join(t('pro.zona.and')) })}`}
                        </p>
                        {highPressure(selected.li) && (
                            <Chip tone="live" icon={<Flame className="h-3.5 w-3.5" aria-hidden="true" />}>
                                {t('pro.vivo.wp.pressure', { value: fmtLi(selected.li as number) })}
                            </Chip>
                        )}
                    </div>
                    <p className="mt-1.5 text-[15px] font-semibold leading-snug">{describePlay(detail.desc, lang)}</p>
                    {before !== null && after !== null && (
                        <p className="mt-1.5 text-xs text-muted">
                            {t('pro.vivo.wp.moved', { team: game[selected.side].abbrev, from: fmtPercent(before, 1, lang, true), to: fmtPercent(after, 1, lang, true) })}
                        </p>
                    )}
                </div>
            )}

            <p className="text-xs text-muted">
                {t('pro.vivo.wp.source', { min: PRESSURE_MIN })}
                {maxLi && maxPlay ? ` ${t('pro.vivo.wp.maxLi', { value: fmtLi(maxLi.li), event: eventName(maxPlay, lang).toLowerCase(), name: lastName(maxPlay.batter.name) })}` : ''}
                {typeof nowLi === 'number' ? ` ${t(highPressure(nowLi) ? 'pro.vivo.wp.nowHigh' : 'pro.vivo.wp.nowLi', { value: fmtLi(nowLi) })}` : ''}
            </p>
        </ProSection>
    );
};
