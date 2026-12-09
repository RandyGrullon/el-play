import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Radar, ShieldCheck } from 'lucide-react';
import type { GameDetail } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import { atBatForZone, pitchTypeName } from '../../../../lib/baseball';
import { countBefore, hbView, pitchItems, typeMix } from '../../../../lib/pro/vivo';
import { uniformColors } from '../../../game/BatterFigure';
import { Chip, Enter, ProSection, lastName, readableInk, shortName, useElementWidth } from '../../kit';
import { ZoneField, pitchColor } from '../zona/ZoneField';
import { absLine } from '../zona/PitchCard';
import { CountDots, RunnerDiamond, absOf, callText, fmtInches, fmtMph, heightText, ordinal, placeText } from './parts';
import { FieldButton } from '../../../field/FieldView';

// Situación PRO: diamante grande con los corredores, el conteo y los outs; la zona con el bateador uniformado y
// los pitcheos del turno del color de su tipo; la lista del turno y la ficha del último pitcheo (o del elegido),
// con su lugar en palabras, el rastreo que haya y el reto ABS.

interface SituationBlockProps {
    game: GameDetail;
    pro?: GamePro;
    onOpenZone: () => void;
}

export const SituationBlock: React.FC<SituationBlockProps> = ({ game, pro, onOpenZone }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const { atBat } = atBatForZone(game);
    const [selected, setSelected] = useState<number | null>(null);
    const items = useMemo(() => (atBat ? pitchItems([atBat], pro) : []), [atBat, pro]);
    useEffect(() => setSelected(null), [atBat?.i]);

    const batting = game.inning?.isTop ? game.away : game.home;
    const between = game.inning?.state === 'Middle' || game.inning?.state === 'End';
    const typed = items.some(({ pitch }) => pitch.type);
    const mix = typeMix(items);
    const index = selected ?? items.length - 1;
    const item = items[index];
    // A 320 px el diamante se achica para que quepan el conteo y los puntos
    const [boxRef, width] = useElementWidth<HTMLDivElement>(360);
    const narrow = width < 300;
    const reviews = (pro?.plays ?? []).flatMap((play) => play.pitches.filter((pitch) => absOf(pitch)).map((pitch) => ({ play, pitch })));

    return (
        <ProSection
            title={t('pro.kit.game.situation')}
            aside={
                <button type="button" onClick={onOpenZone} className="-my-3 inline-flex h-11 items-center gap-0.5 text-[13px] font-bold normal-case tracking-normal text-accent-ink">
                    {t('pro.kit.game.fullZone')}
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
            }
            bodyClassName="p-4 space-y-3"
        >
            <div ref={boxRef} className="flex items-center justify-between gap-2">
                {/* Tocar el diamante abre el terreno con las caras de los que están en juego */}
                <FieldButton gamePk={game.gamePk} runners={game.runners} size={narrow ? 104 : 128}>
                    <RunnerDiamond runners={between ? { first: null, second: null, third: null } : game.runners} color={batting.color} size={narrow ? 104 : 128} />
                </FieldButton>
                <div className="flex items-center gap-3">
                    <div className="text-center">
                        <p className="whitespace-nowrap font-condensed text-[42px] font-extrabold leading-[0.9] tabular-nums min-[360px]:text-[52px]">{between ? '—' : `${game.count.balls}-${game.count.strikes}`}</p>
                        <p className="text-[11px] font-semibold text-muted">{between ? t('pro.vivo.between') : t('pro.vivo.count')}</p>
                    </div>
                    {!between && <CountDots balls={game.count.balls} strikes={game.count.strikes} outs={game.count.outs} />}
                </div>
            </div>

            {atBat && !between && (
                <>
                    <div className="relative rounded-[20px] bg-raised/60 px-2 pb-2 pt-3">
                        <div className="flex items-start justify-between gap-2 px-1">
                            <ul className="flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-xs font-extrabold" aria-label={t('pro.zona.types')}>
                                {typed &&
                                    mix.map((row) => (
                                        <li key={row.type} className="inline-flex items-center gap-1.5">
                                            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: pitchColor({ type: row.type, r: 'strike' }, true) }} />
                                            {pitchTypeName({ type: row.type === '??' ? null : row.type, typeDesc: null }, lang)}
                                        </li>
                                    ))}
                            </ul>
                            <span className="shrink-0 whitespace-nowrap text-[11px] font-semibold text-muted">{t('pro.vivo.catcherView')}</span>
                        </div>
                        <ZoneField
                            items={items}
                            inner="number"
                            batterSide={atBat.batter.side}
                            uniform={uniformColors(batting, !atBat.top)}
                            selected={selected}
                            onSelect={(value) => setSelected(selected === value ? null : value)}
                            label={t('pro.vivo.zoneAria', { batter: atBat.batter.name, pitcher: atBat.pitcher.name, count: items.length })}
                        />
                        {!items.length && <p className="pb-2 text-center text-xs font-semibold text-muted">{t('pro.vivo.waiting', { name: lastName(atBat.batter.name) })}</p>}
                    </div>

                    {items.length > 0 && (
                        <ol className="grid grid-cols-1 gap-1.5 min-[360px]:grid-cols-2" aria-label={t('pro.vivo.pitchList')}>
                            {items.map(({ pitch }, k) => {
                                const color = pitchColor(pitch, typed);
                                const active = index === k;
                                const ball = pitch.r === 'ball' || pitch.r === 'hbp';
                                return (
                                    <li key={k}>
                                        <button
                                            type="button"
                                            onClick={() => setSelected(selected === k ? null : k)}
                                            aria-pressed={selected === k}
                                            className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left ${active ? 'bg-[rgb(var(--pro-warn)/0.14)] ring-1 ring-inset ring-[rgb(var(--pro-warn)/0.35)]' : 'bg-raised/70'}`}
                                        >
                                            <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold" style={{ backgroundColor: color, color: color.startsWith('#') ? readableInk(color) : '#fff' }}>
                                                {k + 1}
                                            </span>
                                            <span className="min-w-0 leading-tight">
                                                <span className="block truncate text-[13px] font-extrabold">
                                                    {pitchTypeName(pitch, lang)}
                                                    {fmtMph(pitch.mph, lang) ? ` · ${fmtMph(pitch.mph, lang)} mph` : ''}
                                                </span>
                                                <span className={`block text-[11px] font-bold ${ball ? 'text-[rgb(var(--pro-up))]' : pitch.r === 'inplay' ? 'text-accent-ink' : 'text-[rgb(var(--pro-down))]'}`}>
                                                    {callText(pitch, lang)}
                                                    {pitch.b !== null && pitch.s !== null && pitch.r !== 'inplay' ? ` · ${t('pro.vivo.leaves', { value: `${pitch.b}-${pitch.s}` })}` : ''}
                                                </span>
                                            </span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ol>
                    )}

                    {item && (
                        <Enter key={`${atBat.i}-${index}`} className="rounded-2xl bg-raised p-3.5" aria-live="polite">
                            <div className="flex items-center justify-between gap-2">
                                <p className="text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">
                                    {selected === null ? t('pro.vivo.lastPitch', { n: ordinal(index + 1, lang) }) : t('pro.vivo.pitchN', { n: ordinal(index + 1, lang) })}
                                </p>
                                <Chip tone={item.pitch.r === 'ball' || item.pitch.r === 'hbp' ? 'up' : item.pitch.r === 'inplay' ? 'accent' : 'down'}>
                                    {callText(item.pitch, lang)}
                                    {item.pitch.r !== 'inplay' && item.pitch.b !== null && item.pitch.s !== null
                                        ? ` · ${t(countBefore(atBat.pitches, index).balls === item.pitch.b && countBefore(atBat.pitches, index).strikes === item.pitch.s ? 'pro.vivo.stays' : 'pro.vivo.leaves', { value: `${item.pitch.b}-${item.pitch.s}` })}`
                                        : ''}
                                </Chip>
                            </div>
                            <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
                                <span aria-hidden="true" className="h-2.5 w-2.5 self-center rounded-full" style={{ backgroundColor: pitchColor(item.pitch, typed) }} />
                                <span className="text-[17px] font-extrabold">{pitchTypeName(item.pitch, lang)}</span>
                                {fmtMph(item.pitch.mph, lang) && <span className="font-condensed text-[28px] font-extrabold leading-none tabular-nums">{fmtMph(item.pitch.mph, lang)} mph</span>}
                                {fmtMph(item.pro?.end, lang) && <span className="text-sm font-semibold text-muted">→ {fmtMph(item.pro?.end, lang)}</span>}
                                {typeof item.pitch.spin === 'number' && <span className="text-sm text-muted">· {item.pitch.spin} rpm</span>}
                            </p>
                            {(typeof item.pro?.ivb === 'number' || typeof item.pro?.hb === 'number') && (
                                <p className="mt-0.5 text-sm text-muted">
                                    {[typeof item.pro?.ivb === 'number' ? `IVB ${fmtInches(item.pro.ivb, lang)}` : null, typeof item.pro?.hb === 'number' ? `HB ${fmtInches(hbView(item.pro), lang)}` : null].filter(Boolean).join(' · ')}
                                </p>
                            )}
                            {(() => {
                                const place = placeText(t, item.pitch, atBat.batter.side);
                                const height = heightText(t, item.pitch.z, lang);
                                return place || height ? (
                                    <p className="mt-2 text-sm">
                                        {t('pro.vivo.location')} <b>{place ?? ''}</b>
                                        {place && height ? ', ' : ''}
                                        {height}
                                        {item.pitch.est ? ` ${t('pro.vivo.estimated')}` : ''}
                                    </p>
                                ) : null;
                            })()}
                            {typeof item.pro?.end !== 'number' && typeof item.pro?.ivb !== 'number' && (
                                <p className="mt-2 flex items-start gap-1.5 text-xs text-muted">
                                    <Radar className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    {t('pro.vivo.noTrackingPitch')}
                                </p>
                            )}
                            <p className="mt-2 flex items-start gap-1.5 text-xs text-muted">
                                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                {absLine(t, item, pro) ?? t('pro.vivo.abs.none')}
                            </p>
                            {reviews.length > 0 && (
                                <div className="mt-2 border-t border-line/10 pt-2 text-xs">
                                    <p className="font-bold text-muted">{t('pro.vivo.abs.today', { count: reviews.length })}</p>
                                    <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                                        {reviews.map(({ play, pitch }, k) => {
                                            const who = pitch.rev?.player ? pro?.players?.[String(pitch.rev.player)]?.name : null;
                                            return (
                                                <li key={`${play.i}-${k}`} className="inline-flex items-center gap-1 font-semibold">
                                                    <span aria-hidden="true" className={pitch.rev?.over ? 'text-[rgb(var(--pro-up))]' : 'text-[rgb(var(--pro-down))]'}>
                                                        {pitch.rev?.over ? '✓' : '✗'}
                                                    </span>
                                                    {who ? shortName(who) : t('pro.vivo.abs.someone')}, {t(pitch.rev?.over ? 'pro.vivo.abs.overturned' : 'pro.vivo.abs.confirmed')}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </div>
                            )}
                        </Enter>
                    )}
                </>
            )}
        </ProSection>
    );
};
