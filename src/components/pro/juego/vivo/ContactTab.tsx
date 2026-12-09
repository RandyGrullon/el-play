import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import { battedBalls, eventName, type BattedBall } from '../../../../lib/baseball';
import { contactByBatter, fenceDistances, inBarrel, teamShortName } from '../../../../lib/pro/vivo';
import { AXIS_TEXT, ChipButton, ChipRow, DrawPath, GrowBar, ProNote, ProSection, heatColor, lastName, linearScale, useChartBox, useInView, useMotion } from '../../kit';
import { PlayerLink } from '../../../ui/PlayerLink';
import { TeamLink } from '../../../ui/TeamLink';
import { TeamLogo } from '../../../ui/TeamLogo';
import { fmtMph, halfInning } from './parts';

// Pestaña «Contacto»: velocidad de salida contra ángulo (con la franja barrel de Statcast como referencia), el mapa
// de batazos con el jardín a la escala del parque (si MLB da sus medidas) y los puntos de frío a caliente según la
// velocidad de salida, los 5 batazos más duros y el promedio por bateador. Se filtra por equipo y por bateador.

interface ContactTabProps {
    game: GameDetail;
    pro?: GamePro;
}

type Filter = 'all' | 'away' | 'home';

const EV_MIN = 60;
const EV_MAX = 112;
const evColor = (ev: number | null | undefined) => (typeof ev === 'number' ? heatColor((Math.min(EV_MAX, Math.max(EV_MIN, ev)) - EV_MIN) / (EV_MAX - EV_MIN), 'heat') : 'rgb(var(--faint))');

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

const hitOf = (ball: BattedBall) => ball.pitch.hit;

const EvLaChart: React.FC<{ game: GameDetail; balls: BattedBall[]; selected: number | null; onSelect: (i: number) => void; label: string }> = ({ game, balls, selected, onSelect, label }) => {
    const { t } = useTranslation();
    const motion = useMotion();
    const [ref, { width, seen }] = useChartBox<HTMLDivElement>();
    const height = 230;
    const pad = { top: 10, right: 10, bottom: 34, left: 40 };
    const x = linearScale([-40, 70], [pad.left, width - pad.right]);
    const y = linearScale([50, 120], [height - pad.bottom, pad.top]);
    const tracked = balls.filter((ball) => typeof hitOf(ball)?.ev === 'number' && typeof hitOf(ball)?.la === 'number');
    const spot = (ball: BattedBall) => ({ cx: x(Math.max(-40, Math.min(70, hitOf(ball)!.la as number))), cy: y(Math.max(50, Math.min(120, hitOf(ball)!.ev as number))) });
    // Toque: el batazo más cercano a menos de 24 px (los batazos también se tocan en la lista de los más duros)
    const pick = (event: React.MouseEvent<SVGSVGElement>) => {
        const box = event.currentTarget.getBoundingClientRect();
        let best: { i: number; d: number } | null = null;
        for (const ball of tracked) {
            const { cx, cy } = spot(ball);
            const d = Math.hypot(cx - (event.clientX - box.left), cy - (event.clientY - box.top));
            if (d <= 24 && (!best || d < best.d)) best = { i: ball.atBat.i, d };
        }
        if (best) onSelect(best.i);
    };
    return (
        <div ref={ref} className="relative w-full">
            <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="block cursor-pointer overflow-visible" onClick={pick}>
                <path d={`${BARREL.map(([la, ev], index) => `${index ? 'L' : 'M'} ${x(la)} ${y(Math.min(120, ev))}`).join(' ')} Z`} className="fill-[rgb(var(--pro-warn)/0.16)] stroke-[rgb(var(--pro-warn)/0.5)]" strokeDasharray="4 3" />
                <text x={x(29)} y={y(112)} dy="0.35em" className="fill-[rgb(var(--pro-warn))] text-[10px] font-extrabold" textAnchor="middle">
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
                    const { cx, cy } = spot(ball);
                    const active = selected === ball.atBat.i;
                    // Cada equipo en su color: los hits rellenos y los outs huecos
                    const color = game[ball.side].color;
                    const hollow = ball.kind === 'out';
                    return (
                        <g key={ball.atBat.i} className={motion.animate && seen ? 'pro-anim-pop' : ''} style={{ ['--pro-delay' as string]: `${motion.delay(index, 15)}ms`, opacity: motion.animate && !seen ? 0 : selected !== null && !active ? 0.35 : 1 }}>
                            {active && <circle cx={cx} cy={cy} r={10} fill="none" className="stroke-ink" strokeWidth={2} />}
                            <circle cx={cx} cy={cy} r={ball.kind === 'hr' ? 6 : 5} fill={hollow ? 'rgb(var(--surface))' : color} stroke={color} strokeWidth={hollow ? 2 : 1.5} />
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
                    const color = evColor(hitOf(ball)?.ev);
                    // Arco desde home: la curva sube más con el ángulo de salida
                    const lift = Math.max(4, Math.min(40, (hitOf(ball)?.la ?? 10) * 0.6));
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
        return [...map.entries()].sort((a, b) => lastName(a[1]).localeCompare(lastName(b[1])));
    }, [all, filter]);
    const balls = all.filter((ball) => (filter === 'all' || ball.side === filter) && (batter === 'all' || ball.atBat.batter.id === batter));
    const withEv = balls.filter((ball) => typeof hitOf(ball)?.ev === 'number');
    const hardest = [...withEv].sort((a, b) => (hitOf(b)!.ev as number) - (hitOf(a)!.ev as number)).slice(0, 5);
    const current = balls.find((ball) => ball.atBat.i === selected) ?? null;
    const fence = fenceDistances(pro?.game.venue.field ?? null);
    const tracked = withEv.length > 0;
    const barrels = balls.filter((ball) => inBarrel(hitOf(ball)?.ev, hitOf(ball)?.la)).length;
    const untracked = balls.length - withEv.length;
    // Promedio y máxima por bateador (solo batazos con velocidad)
    const byBatter = contactByBatter(withEv);

    if (!all.length) return <ProNote tone="neutral">{t('pro.vivo.contact.none')}</ProNote>;

    const pickTeam = (value: Filter) => {
        setFilter(value);
        setBatter('all');
        setSelected(null);
    };
    const pickBatter = (value: number | 'all') => {
        setBatter(value);
        setSelected(null);
    };
    const toggle = (i: number) => setSelected(selected === i ? null : i);
    const detail = (ball: BattedBall) =>
        [
            fmtMph(hitOf(ball)?.ev, lang) ? `${fmtMph(hitOf(ball)?.ev, lang)} mph` : null,
            typeof hitOf(ball)?.la === 'number' ? `${hitOf(ball)!.la}°` : null,
            hitOf(ball)?.dist && hitOf(ball)!.dist! > 30 ? t('pro.zona.feet', { value: hitOf(ball)!.dist }) : null
        ]
            .filter(Boolean)
            .join(' · ');
    const count = (side: Filter) => all.filter((ball) => side === 'all' || ball.side === side).length;
    const evMin = byBatter.length ? Math.min(80, ...byBatter.map((row) => Math.floor(row.avg))) : 80;
    const evMax = byBatter.length ? Math.max(...byBatter.map((row) => row.max)) : 110;

    return (
        <div className="space-y-4">
            <div className="space-y-2">
                <ChipRow label={t('pro.vivo.contact.teams')}>
                    {(['all', 'away', 'home'] as const).map((value) => (
                        <ChipButton
                            key={value}
                            active={filter === value}
                            onClick={() => pickTeam(value)}
                            icon={value === 'all' ? undefined : <TeamLogo team={game[value]} size={18} />}
                            ariaLabel={`${value === 'all' ? t('pro.vivo.contact.both') : game[value].name}: ${count(value)}`}
                        >
                            <span>
                                {value === 'all' ? t('pro.vivo.contact.both') : teamShortName(game[value])}
                                <span className={`font-semibold ${filter === value ? 'text-bg/70' : 'text-muted'}`}>{` ${count(value)}`}</span>
                            </span>
                        </ChipButton>
                    ))}
                </ChipRow>
                <ChipRow label={t('pro.vivo.contact.batter')}>
                    <ChipButton active={batter === 'all'} onClick={() => pickBatter('all')}>
                        {t('pro.vivo.contact.allBatters')}
                    </ChipButton>
                    {batters.map(([id, name]) => (
                        <ChipButton key={id} active={batter === id} onClick={() => pickBatter(id)} ariaLabel={name}>
                            {lastName(name)}
                        </ChipButton>
                    ))}
                </ChipRow>
            </div>

            {current && (
                <div className="rounded-2xl bg-raised p-3 text-sm" aria-live="polite">
                    <p className="font-extrabold">
                        <PlayerLink id={current.atBat.batter.id}>{current.atBat.batter.name}</PlayerLink> · <span className="text-accent-ink">{eventName(current.atBat, lang)}</span>
                    </p>
                    <p className="text-muted">{[halfInning(current.atBat.inning, current.atBat.top, lang), detail(current)].filter(Boolean).join(' · ')}</p>
                </div>
            )}

            <ProSection title={t('pro.vivo.contact.evla')} aside={tracked ? t('pro.vivo.contact.balls', { count: withEv.length }) : undefined} bodyClassName="p-4 space-y-2">
                {tracked ? (
                    <>
                        <EvLaChart game={game} balls={balls} selected={selected} onSelect={toggle} label={t('pro.vivo.contact.evlaAria', { count: withEv.length })} />
                        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-muted">
                            <span className="inline-flex items-center gap-1.5">
                                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-ink" />
                                {t('pro.vivo.contact.legendHit')}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full border-2 border-ink" />
                                {t('pro.vivo.contact.legendOut')}
                            </span>
                            <span>{t('pro.vivo.contact.teamColors', { away: teamShortName(game.away), home: teamShortName(game.home) })}</span>
                            <span>{t('pro.vivo.contact.inBarrel', { count: barrels })}</span>
                        </p>
                        <p className="text-xs text-muted">{t('pro.vivo.contact.barrelNote')}</p>
                    </>
                ) : (
                    <ProNote tone="pending">{`${t('pro.kit.game.noTracking')} ${t('pro.vivo.contact.noEv')}`}</ProNote>
                )}
            </ProSection>

            <ProSection title={t('pro.vivo.contact.spray')} bodyClassName="p-4">
                <SprayField balls={balls} selected={selected} fence={fence} venue={game.venue} label={t('pro.vivo.contact.sprayAria', { count: balls.length })} />
            </ProSection>

            {hardest.length > 0 && (
                <ProSection title={t('pro.vivo.contact.hardest')} bodyClassName="p-2">
                    <ol>
                        {hardest.map((ball, index) => {
                            const active = selected === ball.atBat.i;
                            const hit = hitOf(ball)!;
                            const barrel = inBarrel(hit.ev, hit.la);
                            const team = game[ball.side];
                            return (
                                <li key={ball.atBat.i} className="relative">
                                    {/* Toda la fila marca el batazo; el apellido y la sigla siguen llevando a su página (encima del botón) */}
                                    <button
                                        type="button"
                                        onClick={() => toggle(ball.atBat.i)}
                                        aria-pressed={active}
                                        aria-label={`${index + 1}. ${ball.atBat.batter.name}, ${eventName(ball.atBat, lang)}, ${halfInning(ball.atBat.inning, ball.atBat.top, lang)}, ${detail(ball)}`}
                                        className={`absolute inset-0 rounded-2xl transition-colors ${active ? 'bg-accent/15' : 'hover:bg-line/[0.04]'}`}
                                    />
                                    <div aria-hidden="true" className="pointer-events-none relative flex min-h-12 items-center gap-2.5 px-2.5 py-2">
                                        <span className="w-4 shrink-0 text-center font-condensed text-lg font-extrabold text-muted">{index + 1}</span>
                                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: team.color }} />
                                        <span className="min-w-0 flex-1 leading-tight">
                                            <span className="block truncate text-sm font-extrabold">
                                                <PlayerLink id={ball.atBat.batter.id} decorative className="pointer-events-auto">
                                                    {lastName(ball.atBat.batter.name)}
                                                </PlayerLink>{' '}
                                                <TeamLink id={team.id} decorative className="pointer-events-auto text-[11px] text-muted">
                                                    {team.abbrev}
                                                </TeamLink>
                                            </span>
                                            <span className="block truncate text-xs text-muted">
                                                {halfInning(ball.atBat.inning, ball.atBat.top, lang)} · {eventName(ball.atBat, lang)}
                                                {barrel ? ` · ${t('pro.vivo.contact.barrel')}` : ''}
                                            </span>
                                        </span>
                                        <span className="max-w-[92px] shrink-0 truncate text-right text-xs tabular-nums text-muted">
                                            {[typeof hit.la === 'number' ? `${hit.la}°` : null, hit.dist && hit.dist > 30 ? t('pro.zona.feet', { value: hit.dist }) : null].filter(Boolean).join(' · ')}
                                        </span>
                                        <span className="min-w-[44px] shrink-0 text-right font-condensed text-xl font-extrabold tabular-nums" style={{ color: evColor(hit.ev) }}>
                                            {fmtMph(hit.ev, lang)}
                                        </span>
                                    </div>
                                </li>
                            );
                        })}
                    </ol>
                </ProSection>
            )}

            {byBatter.length > 1 && (
                <ProSection title={t('pro.vivo.contact.byBatter')} aside={t('pro.vivo.contact.byBatterAside')}>
                    <ul className="space-y-2.5">
                        {byBatter.map((row, index) => {
                            const span = Math.max(1, evMax - evMin);
                            const share = Math.max(0.02, (row.avg - evMin) / span);
                            const mark = Math.min(1, (row.max - evMin) / span);
                            return (
                                <li key={row.id}>
                                    <PlayerLink
                                        id={row.id}
                                        label={t('pro.vivo.contact.byBatterAria', { name: row.name, avg: fmtMph(row.avg, lang), max: fmtMph(row.max, lang), count: row.evs.length })}
                                        className="flex items-center gap-2.5 hover:no-underline"
                                    >
                                        <span className="w-24 shrink-0 truncate text-[13px] font-extrabold">
                                            {lastName(row.name)} <span className="text-[11px] font-semibold text-muted">{row.evs.length}</span>
                                        </span>
                                        <span className="relative h-2.5 min-w-0 flex-1">
                                            <GrowBar value={share} color={game[row.side].color} index={index} className="h-2.5" />
                                            <span aria-hidden="true" className="absolute -top-[3px] -ml-px h-4 w-0.5 bg-ink" style={{ left: `${mark * 100}%` }} />
                                        </span>
                                        <span className="w-10 shrink-0 text-right font-condensed text-[17px] font-extrabold tabular-nums">{fmtMph(row.avg, lang)}</span>
                                    </PlayerLink>
                                </li>
                            );
                        })}
                    </ul>
                    <p className="mt-2.5 text-xs text-muted">{t('pro.vivo.contact.byBatterNote')}</p>
                </ProSection>
            )}

            {untracked > 0 && tracked && <ProNote tone="pending">{t('pro.vivo.contact.untracked', { count: untracked })}</ProNote>}
        </div>
    );
};
