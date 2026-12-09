import React from 'react';
import { useTranslation } from 'react-i18next';
import { Eye } from 'lucide-react';
import type { AtBat, GameDetail } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import { pitchTypeName } from '../../../../lib/baseball';
import { typeMix, type PitchItem } from '../../../../lib/pro/vivo';
import { uniformColors } from '../../../game/BatterFigure';
import { MOTION_MS, ModuleHeader, ProSection, lastName, motionStyle, readableInk, useInView, useMotion } from '../../kit';
import { absOf, callText, fmtMph, sidesOf } from '../vivo/parts';
import { PitchCard } from './PitchCard';
import { ZoneField, pitchColor } from './ZoneField';

// Zona grande de la hoja: el turno (pitcheos numerados con la velocidad dentro, ficha y secuencia) o la nube de
// todos los pitcheos del lanzador o del bateador en el juego.

export type ZoneMode = 'atBat' | 'pitcher' | 'batter';

interface ZoneCardProps {
    game: GameDetail;
    pro?: GamePro;
    atBat: AtBat;
    mode: ZoneMode;
    items: PitchItem[];
    selected: number | null;
    onSelect: (index: number | null) => void;
}

/** «5 sinkers y 1 slider» con los nombres en plural del idioma */
export const seenSentence = (t: (key: string, options?: Record<string, unknown>) => string, rows: { type: string; count: number }[], fallback: (type: string) => string) => {
    const parts = rows.map((row) => `${row.count} ${t(`pro.zona.plural.${row.type}`, { count: row.count, defaultValue: fallback(row.type) })}`);
    if (parts.length <= 1) return parts.join('');
    return t('pro.zona.listAnd', { list: parts.slice(0, -1).join(', '), last: parts[parts.length - 1] });
};

/** Barra apilada de tipos con su sigla y cuántos («SI 5 · SL 1»); crece desde la izquierda al entrar en pantalla */
export const TypeStack: React.FC<{ rows: { type: string; count: number }[]; total: number; label: string; className?: string }> = ({ rows, total, label, className = '' }) => {
    const motion = useMotion();
    const [ref, seen] = useInView<HTMLDivElement>();
    return (
        <div ref={ref} role="img" aria-label={label} className={`h-7 w-full overflow-hidden rounded-lg bg-line/10 ${className}`}>
            <div
                className={`flex h-full w-full ${motion.animate && seen ? 'pro-anim-grow-x' : ''}`}
                style={{ ...motionStyle(motion, MOTION_MS.bar), transform: motion.animate && !seen ? 'scaleX(0)' : undefined, transformOrigin: 'left center' }}
            >
                {rows.map((row, index) => {
                    const color = pitchColor({ type: row.type, r: 'strike' }, row.type !== '??');
                    const share = total ? row.count / total : 0;
                    return (
                        <span
                            key={row.type}
                            aria-hidden="true"
                            className="flex min-w-0 items-center overflow-hidden whitespace-nowrap px-1.5 text-[11px] font-extrabold"
                            style={{ width: `${share * 100}%`, backgroundColor: color, color: color.startsWith('#') ? readableInk(color) : '#fff', borderLeft: index ? '2px solid rgb(var(--surface))' : undefined }}
                        >
                            {share >= 0.12 ? `${row.type === '??' ? '—' : row.type} ${row.count}` : share >= 0.06 ? row.count : ''}
                        </span>
                    );
                })}
            </div>
        </div>
    );
};

export const ZoneCard: React.FC<ZoneCardProps> = ({ game, pro, atBat, mode, items, selected, onSelect }) => {
    const { t, i18n } = useTranslation();
    const motion = useMotion();
    const lang = i18n.language;
    const { batting } = sidesOf(game, atBat.top);
    const typed = items.some(({ pitch }) => pitch.type);
    const turn = mode === 'atBat';
    const live = game.state === 'live' && !atBat.complete;
    const current = turn ? (selected !== null ? items[selected] : items[items.length - 1]) : undefined;
    const mix = typeMix(items);
    const batterLast = lastName(atBat.batter.name);
    const pitcherLast = lastName(atBat.pitcher.name);
    const side = atBat.batter.side;
    const runners = (['first', 'second', 'third'] as const).filter((base) => game.runners[base]);
    const challenged = items.filter((item) => absOf(item.pro)).length;
    const challengedGame = (pro?.plays ?? []).reduce((sum, play) => sum + play.pitches.filter((pitch) => absOf(pitch)).length, 0);

    const title = turn
        ? t('pro.zona.versus', { batter: batterLast, pitcher: pitcherLast })
        : mode === 'pitcher'
          ? t('pro.zona.pitcherToday', { name: atBat.pitcher.name })
          : t('pro.zona.batterToday', { name: atBat.batter.name });
    const sub = turn
        ? [
              t('pro.zona.pitches', { count: items.length }),
              live ? t('pro.zona.countNow', { value: `${game.count.balls}-${game.count.strikes}` }) : null,
              live ? t('pro.kit.game.outs', { count: game.count.outs }) : null,
              live && runners.length ? t('pro.zona.runnersOn', { count: runners.length, bases: runners.map((base) => t(`pro.vivo.base.${base}`)).join(t('pro.zona.and')) }) : null
          ]
              .filter(Boolean)
              .join(' · ')
        : t('pro.zona.cloudSub', { count: items.length });
    const viewChip = side === 'L' || side === 'R' ? t('pro.zona.viewSide', { side: t(`pro.vivo.hand.bats.${side}`) }) : t('pro.zona.view');

    const pitchName = (index: number) => {
        const { pitch } = items[index];
        return `${index + 1}: ${pitchTypeName(pitch, lang)} ${fmtMph(pitch.mph, lang) ?? ''} — ${callText(pitch, lang)}`;
    };

    return (
        <ProSection title={t('pro.zona.zoneTitle')} bodyClassName="p-4 space-y-3">
            <div>
                <h3 className="text-[19px] font-black leading-tight tracking-[-0.3px]">{title}</h3>
                <p className="mt-0.5 text-xs text-muted">{sub}</p>
            </div>
            <div className="relative rounded-[20px] bg-raised/60 px-2 pb-2 pt-10">
                <span className="absolute left-3 top-3 inline-flex h-7 items-center gap-1.5 rounded-full bg-surface px-3 text-xs font-bold">
                    <Eye className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                    {turn ? viewChip : t('pro.zona.normalized')}
                </span>
                {items.length ? (
                    <div key={mode} className={motion.animate ? 'pro-anim-fade' : ''} style={motionStyle(motion, MOTION_MS.flip)}>
                        <ZoneField
                            items={items}
                            mode={turn ? 'sequence' : 'cloud'}
                            inner="speed"
                            batterSide={side}
                            uniform={uniformColors(batting, !atBat.top)}
                            selected={turn ? selected : null}
                            onSelect={turn ? (index) => onSelect(selected === index ? null : index) : undefined}
                            pitchLabel={pitchName}
                            heights={(feet) => t('pro.zona.feet', { value: fmtMph(feet, lang) })}
                            label={t('pro.zona.zoneAria', { title, count: items.length })}
                        />
                    </div>
                ) : (
                    <p className="py-16 text-center text-sm text-muted">{t('pro.zona.noPitches')}</p>
                )}
            </div>

            {/* Leyenda: tipos que salen, resultado y retos ABS */}
            <div className="space-y-2 text-xs">
                <ul className="flex flex-wrap gap-x-3 gap-y-1.5 font-extrabold" aria-label={t('pro.zona.types')}>
                    {typed
                        ? mix.map((row) => (
                              <li key={row.type} className="inline-flex items-center gap-1.5">
                                  <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ backgroundColor: pitchColor({ type: row.type, r: 'strike' }, true) }} />
                                  {pitchTypeName({ type: row.type === '??' ? null : row.type, typeDesc: null }, lang)}
                                  {!turn && <span className="font-semibold text-muted">{row.count}</span>}
                              </li>
                          ))
                        : null}
                </ul>
                {turn && (
                    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-muted">
                        <li className="inline-flex items-center gap-1.5">
                            <span aria-hidden="true" className="h-3 w-3 rounded-full bg-muted" />
                            {t('pro.zona.legend.strike')}
                        </li>
                        <li className="inline-flex items-center gap-1.5">
                            <span aria-hidden="true" className="h-3 w-3 rounded-full border-2 border-muted bg-muted/25" />
                            {t('pro.zona.legend.ball')}
                        </li>
                        <li className="inline-flex items-center gap-1.5">
                            <span aria-hidden="true" className="h-3 w-3 rounded-full bg-muted ring-2 ring-ink" />
                            {t('pro.zona.legend.inPlay')}
                        </li>
                        {challengedGame > 0 && (
                            <li className="inline-flex items-center gap-1.5">
                                <span aria-hidden="true" className="h-3 w-3 rounded-full border-2 border-ink" />
                                {t('pro.zona.legend.abs')}
                            </li>
                        )}
                    </ul>
                )}
                {challengedGame > 0 && <p className="text-muted">{t('pro.zona.absCount', { count: challenged, game: challengedGame })}</p>}
            </div>

            {turn && current && <PitchCard item={current} total={items.length} typed={typed} pro={pro} />}

            {turn && items.length > 0 && (
                <div>
                    <ModuleHeader as="h3" title={t('pro.zona.sequence')} aside={t('pro.zona.tapHint')} className="mb-1.5" />
                    <ol className="space-y-1">
                        {items.map((item, index) => {
                            const active = (selected ?? items.length - 1) === index;
                            const color = pitchColor(item.pitch, typed);
                            return (
                                <li key={index}>
                                    <button
                                        type="button"
                                        onClick={() => onSelect(selected === index ? null : index)}
                                        aria-pressed={selected === index}
                                        aria-label={pitchName(index)}
                                        className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2 text-left text-sm transition-colors ${active ? 'bg-accent/15' : 'hover:bg-raised'}`}
                                    >
                                        <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold" style={{ backgroundColor: color, color: color.startsWith('#') ? readableInk(color) : '#fff' }}>
                                            {index + 1}
                                        </span>
                                        <span className="min-w-0 flex-1 truncate font-extrabold">{pitchTypeName(item.pitch, lang)}</span>
                                        <span className="w-11 shrink-0 text-right font-condensed text-lg font-extrabold tabular-nums">{fmtMph(item.pitch.mph, lang) ?? '—'}</span>
                                        <span className="w-[92px] shrink-0 truncate text-xs text-muted min-[360px]:w-[112px]">{callText(item.pitch, lang)}</span>
                                        <span className="shrink-0 font-extrabold tabular-nums">{item.pitch.b !== null && item.pitch.s !== null ? `${item.pitch.b}-${item.pitch.s}` : ''}</span>
                                    </button>
                                </li>
                            );
                        })}
                    </ol>
                </div>
            )}

            {turn && typed && items.length > 0 && (
                <div className="rounded-2xl bg-raised p-3">
                    <ModuleHeader as="h3" title={t('pro.zona.seenTurn')} className="mb-2" />
                    <TypeStack rows={mix} total={items.length} label={seenSentence(t, mix, (type) => pitchTypeName({ type, typeDesc: null }, lang))} />
                    <p className="mt-2 text-xs text-muted">{seenSentence(t, mix, (type) => pitchTypeName({ type, typeDesc: null }, lang))}.</p>
                </div>
            )}
        </ProSection>
    );
};
