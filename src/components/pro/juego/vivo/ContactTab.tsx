import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import { battedBalls, eventName, type BattedBall } from '../../../../lib/baseball';
import { fenceDistances } from '../../../../lib/pro/vivo';
import { AXIS_TEXT, ChipButton, ChipRow, DrawPath, ProNote, ProSection, heatColor, lastName, linearScale, useChartBox, useInView, useMotion } from '../../kit';
import { fmtMph, halfInning } from './parts';

// Pestaña «Contacto»: velocidad de salida contra ángulo (con la franja barrel de Statcast como referencia), el mapa
// de batazos con el jardín a la escala del parque (si MLB da sus medidas) y los puntos de frío a caliente según la
// velocidad de salida, y los 5 batazos más duros. Se filtra por equipo o por bateador.

interface ContactTabProps {
    game: GameDetail;
    pro?: GamePro;
}

type Filter = 'all' | 'away' | 'home';

const EV_MIN = 60;
const EV_MAX = 112;
const evColor = (ev: number | null | undefined) => (typeof ev === 'number' ? heatColor((Math.min(EV_MAX, Math.max(EV_MIN, ev)) - EV_MIN) / (EV_MAX - EV_MIN), 'heat') : 'rgb(var(--faint))');
const KIND_COLOR = { hr: 'rgb(var(--live))', hit: 'rgb(var(--accent))', out: 'rgb(var(--muted))' };

// Gameday: home en (125.42, 198.27) y unos 2.5 pies por unidad
const HOME_X = 125.42;
const HOME_Y = 198.27;
const FT = 2.5;

/** Franja barrel de Statcast: desde 98 mph entre 26° y 30°, y se abre 1-3° por mph hasta 8°-50° a 116 mph */
const BARREL = [
    [26, 98],
    [30, 98],
    [50, 116],
    [50, 120],
    [8, 120],
    [8, 116]
];

const EvLaChart: React.FC<{ balls: BattedBall[]; selected: number | null; onSelect: (i: number) => void; label: string }> = ({ balls, selected, onSelect, label }) => {
    const { t } = useTranslation();
    const motion = useMotion();
    const [ref, { width, seen }] = useChartBox<HTMLDivElement>();
    const height = 230;
    const pad = { top: 10, right: 10, bottom: 34, left: 40 };
    const x = linearScale([-40, 70], [pad.left, width - pad.right]);
    const y = linearScale([50, 120], [height - pad.bottom, pad.top]);
    const tracked = balls.filter((ball) => typeof ball.pitch.hit?.ev === 'number' && typeof ball.pitch.hit?.la === 'number');
    const pick = (event: React.MouseEvent<SVGSVGElement>) => {
        const box = event.currentTarget.getBoundingClientRect();
        let best: { i: number; d: number } | null = null;
        for (const ball of tracked) {
            const d = Math.hypot(x(ball.pitch.hit!.la as number) - (event.clientX - box.left), y(Math.min(120, ball.pitch.hit!.ev as number)) - (event.clientY - box.top));
            if (d <= 24 && (!best || d < best.d)) best = { i: ball.atBat.i, d };
        }
        if (best) onSelect(best.i);
    };
    return (
        <div ref={ref} className="relative w-full">
            <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="block cursor-pointer overflow-visible" onClick={pick}>
                <path d={`${BARREL.map(([la, ev], index) => `${index ? 'L' : 'M'} ${x(la)} ${y(Math.min(120, ev))}`).join(' ')} Z`} className="fill-[rgb(var(--pro-warn)/0.16)] stroke-[rgb(var(--pro-warn)/0.5)]" strokeDasharray="4 3" />
                <text x={x(29)} y={y(112)} className="fill-[rgb(var(--pro-warn))] text-[10px] font-extrabold" textAnchor="middle">
                    {t('pro.vivo.contact.barrel')}
                </text>
                {[-30, 0, 30, 60].map((tick) => (
                    <g key={`x${tick}`}>
                        <line x1={x(tick)} x2={x(tick)} y1={pad.top} y2={height - pad.bottom} className="stroke-line/[0.08]" />
                        <text x={x(tick)} y={height - pad.bottom + 14} textAnchor="middle" className={AXIS_TEXT}>
                            {tick}°
                        </text>
                    </g>
                ))}
                {[60, 80, 100, 120].map((tick) => (
                    <g key={`y${tick}`}>
                        <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} className="stroke-line/[0.08]" />
                        <text x={pad.left - 6} y={y(tick)} dy="0.35em" textAnchor="end" className={AXIS_TEXT}>
                            {tick}
                        </text>
                    </g>
                ))}
                <text x={(pad.left + width - pad.right) / 2} y={height - 2} textAnchor="middle" className="fill-muted text-[11px] font-bold">
                    {t('pro.vivo.contact.la')}
                </text>
                <text x={11} y={(pad.top + height - pad.bottom) / 2} textAnchor="middle" transform={`rotate(-90 11 ${(pad.top + height - pad.bottom) / 2})`} className="fill-muted text-[11px] font-bold">
                    {t('pro.vivo.contact.ev')}
                </text>
                {tracked.map((ball, index) => {
                    const cx = x(Math.max(-40, Math.min(70, ball.pitch.hit!.la as number)));
                    const cy = y(Math.max(50, Math.min(120, ball.pitch.hit!.ev as number)));
                    const active = selected === ball.atBat.i;
                    return (
                        <g key={ball.atBat.i} className={motion.animate && seen ? 'pro-anim-pop' : ''} style={{ ['--pro-delay' as string]: `${motion.delay(index, 15)}ms`, opacity: motion.animate && !seen ? 0 : selected !== null && !active ? 0.35 : 1 }}>
                            {active && <circle cx={cx} cy={cy} r={10} fill="none" className="stroke-ink" strokeWidth={2} />}
                            <circle cx={cx} cy={cy} r={ball.kind === 'hr' ? 6 : 5} fill={KIND_COLOR[ball.kind]} className="stroke-surface" strokeWidth={1.5} />
                        </g>
                    );
                })}
            </svg>
        </div>
    );
};

const SprayField: React.FC<{ balls: BattedBall[]; selected: number | null; fence: number[] | null; label: string; venue: string }> = ({ balls, selected, fence, label, venue }) => {
    const { t } = useTranslation();
    const [ref, seen] = useInView<HTMLElement>();
    // Cerca por ángulo: línea izquierda (−45°) a línea derecha (+45°), en unidades de Gameday
    const fencePts = (fence ?? [330, 375, 400, 375, 330]).map((feet, index) => {
        const angle = ((-45 + index * 22.5) * Math.PI) / 180;
        return [Math.sin(angle) * (feet / FT), -Math.cos(angle) * (feet / FT)];
    });
    const fencePath = `M 0 0 L ${fencePts.map(([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`).join(' L ')} Z`;
    const smooth = `M 0 0 L ${fencePts[0][0].toFixed(1)} ${fencePts[0][1].toFixed(1)} ${fencePts
        .slice(1)
        .map(([px, py], index) => {
            const [qx, qy] = fencePts[index];
            return `Q ${((qx + px) / 2).toFixed(1)} ${(Math.min(qy, py) - 6).toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)}`;
        })
        .join(' ')} Z`;
    const maxR = Math.max(...fencePts.map(([px, py]) => Math.hypot(px, py))) + 12;
    return (
        <figure ref={ref}>
            <svg viewBox={`${-maxR * 0.78} ${-maxR - 4} ${maxR * 1.56} ${maxR + 14}`} className="mx-auto block h-auto w-full max-w-[420px]" role="img" aria-label={label}>
                <path d={fence ? smooth : fencePath} fill="#3f9b63" fillOpacity={0.18} stroke="#3f9b63" strokeOpacity={0.6} strokeWidth={1.2} />
                <path d="M0 0 L-38 -38 Q0 -84 38 -38 Z" fill="#c08a52" fillOpacity={0.28} />
                <path d="M0 -5 L-21 -26 L0 -47 L21 -26 Z" fill="#3f9b63" fillOpacity={0.26} />
                <g className="stroke-line/40" strokeWidth={0.8}>
                    <line x1={0} y1={0} x2={fencePts[0][0]} y2={fencePts[0][1]} />
                    <line x1={0} y1={0} x2={fencePts[4][0]} y2={fencePts[4][1]} />
                </g>
                {fence &&
                    fencePts.map(([px, py], index) =>
                        index % 2 === 0 ? (
                            <text key={index} x={px * 0.9} y={py * 0.9 - 3} textAnchor="middle" className="fill-muted text-[7px] font-bold">
                                {fence[index]}
                            </text>
                        ) : null
                    )}
                {balls.map((ball, index) => {
                    const bx = ball.x - HOME_X;
                    const by = ball.y - HOME_Y;
                    const active = selected === ball.atBat.i;
                    const color = evColor(ball.pitch.hit?.ev);
                    // Arco desde home: la curva sube más con el ángulo de salida
                    const lift = Math.max(4, Math.min(40, (ball.pitch.hit?.la ?? 10) * 0.6));
                    const arc = `M 0 0 Q ${bx / 2} ${by / 2 - lift} ${bx} ${by}`;
                    return (
                        <g key={ball.atBat.i} opacity={selected !== null && !active ? 0.3 : 1}>
                            <DrawPath d={arc} seen={seen} index={index} fill="none" stroke={color} strokeWidth={active ? 1.6 : 0.8} strokeOpacity={0.7} />
                            <circle cx={bx} cy={by} r={ball.kind === 'hr' ? 4.4 : 3.4} fill={color} className="stroke-surface" strokeWidth={0.9} />
                            {active && <circle cx={bx} cy={by} r={7} fill="none" className="stroke-ink" strokeWidth={1.2} />}
                        </g>
                    );
                })}
            </svg>
            <figcaption className="mt-2 flex items-center gap-2 text-[11px] font-semibold text-muted">
                <span className="tabular-nums">{EV_MIN}</span>
                <span className="h-1.5 flex-1 rounded-full" style={{ background: `linear-gradient(90deg, ${evColor(EV_MIN)}, ${evColor((EV_MIN + EV_MAX) / 2)}, ${evColor(EV_MAX)})` }} />
                <span className="tabular-nums">{EV_MAX}+ mph</span>
            </figcaption>
            <p className="mt-1 text-xs text-muted">{fence ? t('pro.vivo.contact.park', { venue }) : t('pro.vivo.contact.genericPark')}</p>
        </figure>
    );
};

export const ContactTab: React.FC<ContactTabProps> = ({ game, pro }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const [filter, setFilter] = useState<Filter>('all');
    const [batter, setBatter] = useState<number | 'all'>('all');
    const [selected, setSelected] = useState<number | null>(null);
    const all = useMemo(() => battedBalls(game.atBats), [game.atBats]);
    const batters = useMemo(() => {
        const map = new Map<number, string>();
        for (const ball of all) if (filter === 'all' || ball.side === filter) map.set(ball.atBat.batter.id, ball.atBat.batter.name);
        return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
    }, [all, filter]);
    const balls = all.filter((ball) => (filter === 'all' || ball.side === filter) && (batter === 'all' || ball.atBat.batter.id === batter));
    const hardest = balls.filter((ball) => typeof ball.pitch.hit?.ev === 'number').sort((a, b) => (b.pitch.hit!.ev as number) - (a.pitch.hit!.ev as number)).slice(0, 5);
    const current = balls.find((ball) => ball.atBat.i === selected) ?? null;
    const fence = fenceDistances(pro?.game.venue.field ?? null);
    const tracked = balls.some((ball) => typeof ball.pitch.hit?.ev === 'number');

    if (!all.length) return <ProNote tone="neutral">{t('pro.vivo.contact.none')}</ProNote>;

    const pickTeam = (value: Filter) => {
        setFilter(value);
        setBatter('all');
        setSelected(null);
    };
    const detail = (ball: BattedBall) =>
        [
            fmtMph(ball.pitch.hit?.ev, lang) ? `${fmtMph(ball.pitch.hit?.ev, lang)} mph` : null,
            typeof ball.pitch.hit?.la === 'number' ? `${ball.pitch.hit.la}°` : null,
            ball.pitch.hit?.dist && ball.pitch.hit.dist > 30 ? t('pro.zona.feet', { value: ball.pitch.hit.dist }) : null
        ]
            .filter(Boolean)
            .join(' · ');

    return (
        <div className="space-y-4">
            <div className="space-y-2">
                <ChipRow label={t('pro.vivo.contact.teams')}>
                    {(['all', 'away', 'home'] as const).map((value) => (
                        <ChipButton key={value} active={filter === value} onClick={() => pickTeam(value)}>
                            {value === 'all' ? t('pro.vivo.contact.both') : game[value].abbrev}
                        </ChipButton>
                    ))}
                </ChipRow>
                <label className="flex items-center gap-2 text-xs font-bold text-muted">
                    {t('pro.vivo.contact.batter')}
                    <select
                        value={batter}
                        onChange={(event) => {
                            setBatter(event.target.value === 'all' ? 'all' : Number(event.target.value));
                            setSelected(null);
                        }}
                        className="h-11 min-w-0 flex-1 rounded-full bg-raised px-4 text-[13px] font-bold text-ink"
                    >
                        <option value="all">{t('pro.vivo.contact.allBatters')}</option>
                        {batters.map(([id, name]) => (
                            <option key={id} value={id}>
                                {name}
                            </option>
                        ))}
                    </select>
                </label>
            </div>

            {current && (
                <div className="rounded-2xl bg-raised p-3 text-sm" aria-live="polite">
                    <p className="font-extrabold">
                        {current.atBat.batter.name} · <span style={{ color: KIND_COLOR[current.kind] }}>{eventName(current.atBat, lang)}</span>
                    </p>
                    <p className="text-muted">{[halfInning(current.atBat.inning, current.atBat.top, lang), detail(current)].filter(Boolean).join(' · ')}</p>
                </div>
            )}

            <ProSection title={t('pro.vivo.contact.evla')} bodyClassName="p-4 space-y-2">
                {tracked ? (
                    <>
                        <EvLaChart balls={balls} selected={selected} onSelect={(i) => setSelected(selected === i ? null : i)} label={t('pro.vivo.contact.evlaAria', { count: balls.length })} />
                        <p className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-muted">
                            {(['hit', 'hr', 'out'] as const).map((kind) => (
                                <span key={kind} className="inline-flex items-center gap-1.5">
                                    <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: KIND_COLOR[kind] }} />
                                    {t(`pro.vivo.contact.kind.${kind}`, { count: balls.filter((ball) => ball.kind === kind).length })}
                                </span>
                            ))}
                        </p>
                        <p className="text-xs text-muted">{t('pro.vivo.contact.barrelNote')}</p>
                    </>
                ) : (
                    <ProNote tone="pending">{t('pro.kit.game.noTracking')} {t('pro.vivo.contact.noEv')}</ProNote>
                )}
            </ProSection>

            <ProSection title={t('pro.vivo.contact.spray')} bodyClassName="p-4">
                <SprayField balls={balls} selected={selected} fence={fence} venue={game.venue} label={t('pro.vivo.contact.sprayAria', { count: balls.length })} />
            </ProSection>

            {hardest.length > 0 && (
                <ProSection title={t('pro.vivo.contact.hardest')} bodyClassName="p-2">
                    <ol>
                        {hardest.map((ball, index) => (
                            <li key={ball.atBat.i}>
                                <button
                                    type="button"
                                    onClick={() => setSelected(selected === ball.atBat.i ? null : ball.atBat.i)}
                                    aria-pressed={selected === ball.atBat.i}
                                    className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left ${selected === ball.atBat.i ? 'bg-accent/15' : ''}`}
                                >
                                    <span className="w-4 text-center font-condensed text-lg font-extrabold text-muted">{index + 1}</span>
                                    <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: game[ball.side].color }} />
                                    <span className="min-w-0 flex-1 leading-tight">
                                        <span className="block truncate text-sm font-extrabold">{lastName(ball.atBat.batter.name)}</span>
                                        <span className="block truncate text-xs text-muted">
                                            {eventName(ball.atBat, lang)} · {halfInning(ball.atBat.inning, ball.atBat.top, lang)}
                                        </span>
                                    </span>
                                    <span className="text-right leading-none">
                                        <span className="block font-condensed text-xl font-extrabold tabular-nums" style={{ color: evColor(ball.pitch.hit?.ev) }}>
                                            {fmtMph(ball.pitch.hit?.ev, lang)}
                                        </span>
                                        <span className="text-[10px] font-bold uppercase text-muted">mph</span>
                                    </span>
                                    <span className="w-14 text-right text-xs tabular-nums text-muted">
                                        {typeof ball.pitch.hit?.la === 'number' ? `${ball.pitch.hit.la}°` : ''}
                                        {ball.pitch.hit?.dist && ball.pitch.hit.dist > 30 ? <span className="block">{t('pro.zona.feet', { value: ball.pitch.hit.dist })}</span> : null}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ol>
                </ProSection>
            )}
        </div>
    );
};
