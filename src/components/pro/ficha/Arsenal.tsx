import React from 'react';
import { useTranslation } from 'react-i18next';
import { pitchTypeColor, pitchTypeName } from '../../../lib/baseball';
import type { PlayerPro } from '../../../types/pro-liga';
import { GrowBar, ModuleHeader, MOTION_MS, arcPath, motionStyle, useInView, useMotion } from '../kit';

// Repertorio del lanzador (MLB pitchArsenal, solo pitcheos con rastreo): dona con el % de cada tipo dibujándose por
// segmentos y la lista con barras, velocidad media y cuántos.
export const Arsenal: React.FC<{ pro: PlayerPro }> = ({ pro }) => {
    const { t, i18n } = useTranslation();
    const motion = useMotion();
    const [ref, seen] = useInView<HTMLDivElement>();
    const pitches = (pro.arsenal ?? []).filter((pitch) => pitch.pct > 0);
    if (!pitches.length) return null;
    const total = pitches[0].total ?? pitches.reduce((sum, pitch) => sum + pitch.count, 0);
    const name = (code: string, fallback: string) => pitchTypeName({ type: code, typeDesc: fallback }, i18n.language);
    const size = 156;
    const c = size / 2;
    const r = 60;
    const sum = pitches.reduce((value, pitch) => value + pitch.pct, 0) || 100;
    let start = 0;
    const segments = pitches.map((pitch) => {
        const sweep = (pitch.pct / sum) * 360;
        const segment = { pitch, from: start, to: start + Math.max(0.5, sweep - 1.2) };
        start += sweep;
        return segment;
    });
    const top = pitches[0];
    return (
        <section aria-labelledby="pro-ficha-arsenal" className="space-y-3">
            <ModuleHeader id="pro-ficha-arsenal" title={t('pro.ficha.arsenal.title')} aside={t('pro.ficha.arsenal.tracked', { count: total })} />
            <div ref={ref} className="rounded-card bg-surface p-4 shadow-card ring-1 ring-inset ring-line/[0.06]">
                <div className="flex flex-wrap items-center justify-center gap-4">
                    <div className="relative shrink-0" style={{ width: size, height: size }}>
                        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={t('pro.ficha.arsenal.aria', { list: pitches.map((pitch) => `${name(pitch.code, pitch.name)} ${pitch.pct.toFixed(1)} %${pitch.mph ? `, ${pitch.mph.toFixed(1)} mph` : ''}`).join('; ') })}>
                            <circle cx={c} cy={c} r={r} fill="none" className="stroke-line/10" strokeWidth={18} />
                            {segments.map(({ pitch, from, to }, index) => (
                                <path
                                    key={pitch.code}
                                    d={arcPath(c, c, r, from, to)}
                                    pathLength={1}
                                    fill="none"
                                    stroke={pitchTypeColor(pitch.code)}
                                    strokeWidth={18}
                                    className={motion.animate && seen ? 'pro-anim-draw' : ''}
                                    style={{ ...motionStyle(motion, MOTION_MS.count, index, 120), ...(motion.animate && !seen ? { strokeDasharray: '0 1' } : null) }}
                                />
                            ))}
                        </svg>
                        <span className="absolute inset-0 flex flex-col items-center justify-center text-center" aria-hidden="true">
                            <span className="font-condensed text-[26px] font-extrabold leading-none tabular-nums">{top.pct.toFixed(1)}%</span>
                            <span className="mt-0.5 max-w-[80px] truncate text-[11px] font-bold text-muted">{name(top.code, top.name)}</span>
                        </span>
                    </div>
                    <ul className="min-w-[180px] flex-1 space-y-2.5">
                        {pitches.map((pitch, index) => (
                            <li key={pitch.code}>
                                <div className="flex items-baseline justify-between gap-2 text-[13px]">
                                    <span className="flex min-w-0 items-center gap-1.5 font-bold">
                                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: pitchTypeColor(pitch.code) }} aria-hidden="true" />
                                        <span className="truncate">{name(pitch.code, pitch.name)}</span>
                                    </span>
                                    <span className="shrink-0 font-extrabold tabular-nums">
                                        {pitch.pct.toFixed(1)}%
                                        {pitch.mph ? <span className="ml-1.5 font-semibold text-muted">{t('pro.ficha.arsenal.mph', { mph: pitch.mph.toFixed(1) })}</span> : null}
                                    </span>
                                </div>
                                <GrowBar value={pitch.pct / pitches[0].pct} color={pitchTypeColor(pitch.code)} index={index} seen={seen} className="mt-1 h-1.5" />
                                <span className="text-[11px] text-muted">{t('pro.ficha.arsenal.count', { count: pitch.count })}</span>
                            </li>
                        ))}
                    </ul>
                </div>
                <p className="mt-3 text-[11px] leading-snug text-muted">{t('pro.ficha.arsenal.note')}</p>
            </div>
        </section>
    );
};
