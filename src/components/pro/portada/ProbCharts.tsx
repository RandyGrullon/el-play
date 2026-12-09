// Probabilidad de ganar en la portada PRO (datos de MLB, turno por turno): la barra de ahora, la tira de la tarjeta
// en vivo (por entradas, con sitio para las que faltan), el vaivén de la tarjeta final y la minigráfica de las finales
// compactas. Arriba el visitante y abajo el local, cada uno con su color; la línea se dibuja al entrar en pantalla.
import React from 'react';
import { useTranslation } from 'react-i18next';
import { inningPoints, inningSpans, inningsShown, playPoints, teamText, type ProbPoint, type PortadaWinProb } from '../../../lib/pro/portada';
import { DrawPath, MOTION_EASE, MOTION_MS, areaPath, clamp, fmtPercent, linePath, linearScale, motionStyle, useChartBox, useInView, useMotion, useSvgId, type Domain, type Point } from '../kit';

interface Side {
    abbrev: string;
    name: string;
    color: string;
}

interface AreaProps {
    points: ProbPoint[];
    xDomain: Domain;
    width: number;
    height: number;
    away: Side;
    home: Side;
    seen: boolean;
    /** x de las rayas verticales (entradas) */
    grid?: number[];
    /** Siglas a la izquierda, arriba y abajo */
    labels?: boolean;
    /** Punto de la jugada del juego (late una vez) */
    marker?: ProbPoint | null;
    markerColor?: string;
    radius?: number;
}

// Área partida en el 50 %: lo de arriba con el color del visitante y lo de abajo con el del local
const ProbArea: React.FC<AreaProps> = ({ points, xDomain, width, height, away, home, seen, grid = [], labels = false, marker, markerColor, radius = 8 }) => {
    const motion = useMotion();
    const clipTop = useSvgId('pp-top');
    const clipBottom = useSvgId('pp-bottom');
    const x = linearScale(xDomain, [0, width]);
    const y = linearScale([0, 100], [height, 0]);
    const mid = height / 2;
    const pts: Point[] = points.map((point) => [x(point.x), y(clamp(point.top, 0, 100))]);
    const area = areaPath(pts, mid);
    const fade = motion.animate ? { className: seen ? 'pro-anim-fade' : '', style: { ...motionStyle(motion, MOTION_MS.count, 0), ['--pro-delay' as string]: '500ms', opacity: seen ? undefined : 0 } } : { className: '', style: {} };
    return (
        <>
            <defs>
                <clipPath id={clipTop}>
                    <rect x={0} y={0} width={width} height={mid} />
                </clipPath>
                <clipPath id={clipBottom}>
                    <rect x={0} y={mid} width={width} height={height - mid} />
                </clipPath>
            </defs>
            <rect x={0} y={0} width={width} height={height} rx={radius} className="fill-line/[0.04]" />
            {grid.map((value) => (
                <line key={value} x1={x(value)} x2={x(value)} y1={0} y2={height} className="stroke-line/[0.08]" strokeWidth={1} />
            ))}
            {area && (
                <g className={fade.className} style={fade.style}>
                    <path d={area} fill={away.color} fillOpacity={0.85} clipPath={`url(#${clipTop})`} />
                    <path d={area} fill={home.color} fillOpacity={0.85} clipPath={`url(#${clipBottom})`} />
                </g>
            )}
            <line x1={0} x2={width} y1={mid} y2={mid} className="stroke-line/30" strokeWidth={1} strokeDasharray="3 3" />
            {pts.length > 1 && <DrawPath d={linePath(pts)} seen={seen} fill="none" className="stroke-ink" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />}
            {labels && (
                <g className="fill-ink text-[9px] font-extrabold" aria-hidden="true">
                    <text x={5} y={Math.min(11, mid - 3)}>
                        {away.abbrev}
                    </text>
                    <text x={5} y={height - 4}>
                        {home.abbrev}
                    </text>
                </g>
            )}
            {marker && (
                <g>
                    {motion.animate && seen && (
                        <circle
                            cx={x(marker.x)}
                            cy={y(marker.top)}
                            r={5}
                            fill="none"
                            className="stroke-ink"
                            strokeWidth={2}
                            style={{ transformBox: 'fill-box', transformOrigin: 'center', animation: `pro-ping 1100ms ${MOTION_EASE} 1200ms 1 both` }}
                        />
                    )}
                    <circle cx={x(marker.x)} cy={y(marker.top)} r={4.5} fill="#ffffff" stroke={markerColor ?? 'rgb(var(--ink))'} strokeWidth={2} />
                </g>
            )}
        </>
    );
};

interface ProbProps {
    winProb: PortadaWinProb;
    away: Side;
    home: Side;
    className?: string;
}

const pct = (value: number, lang: string) => fmtPercent(value, 1, lang, true);

/** Barra de ahora en los dos colores: «LIC 38 % · EST 62 %»; se desliza (600 ms) cuando cambia */
export const ProbBar: React.FC<ProbProps> = ({ winProb, away, home, className = '' }) => {
    const { t, i18n } = useTranslation();
    const motion = useMotion();
    const last = winProb.last;
    if (!last) return null;
    const transition = motion.animate ? `flex-grow ${MOTION_MS.count}ms ${MOTION_EASE}` : undefined;
    return (
        <div className={`flex flex-col gap-[7px] ${className}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <span className="text-[11px] font-extrabold uppercase tracking-[1.4px] text-muted">{t('pro.portada.live.winProb')}</span>
                <span className="whitespace-nowrap text-[13px] font-extrabold tabular-nums">
                    <span style={{ color: teamText(away.color) }}>
                        {away.abbrev} {pct(last.away, i18n.language)}
                    </span>
                    <span className="text-muted"> · </span>
                    <span style={{ color: teamText(home.color) }}>
                        {home.abbrev} {pct(last.home, i18n.language)}
                    </span>
                </span>
            </div>
            <div
                role="img"
                aria-label={t('pro.portada.live.winProbAria', { away: away.name, awayPct: pct(last.away, i18n.language), home: home.name, homePct: pct(last.home, i18n.language) })}
                className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-raised"
            >
                <span className={`min-w-1 ${motion.animate ? 'pro-anim-grow-x' : ''}`} style={{ flexGrow: Math.max(0.1, last.away), flexBasis: 0, background: away.color, transition, ...motionStyle(motion, MOTION_MS.count) }} />
                <span className="min-w-1" style={{ flexGrow: Math.max(0.1, last.home), flexBasis: 0, background: home.color, transition }} />
            </div>
        </div>
    );
};

/** Tira de la tarjeta en vivo (30 px): por entradas, con el sitio de las que faltan */
export const ProbStrip: React.FC<ProbProps & { scheduled?: number }> = ({ winProb, away, home, scheduled = 9, className = '' }) => {
    const { t, i18n } = useTranslation();
    const [ref, { width, seen }] = useChartBox<HTMLDivElement>(326);
    const innings = inningsShown(winProb, scheduled);
    const points = inningPoints(winProb);
    const last = winProb.last;
    const height = 30;
    return (
        <div className={className}>
            <div ref={ref} className="w-full">
                <svg
                    width={width}
                    height={height}
                    viewBox={`0 0 ${width} ${height}`}
                    role="img"
                    aria-label={t('pro.portada.live.stripAria', {
                        away: away.name,
                        home: home.name,
                        awayPct: last ? pct(last.away, i18n.language) : '—',
                        homePct: last ? pct(last.home, i18n.language) : '—'
                    })}
                    className="block overflow-visible"
                >
                    <ProbArea points={points} xDomain={[0, innings]} width={width} height={height} away={away} home={home} seen={seen} grid={Array.from({ length: innings - 1 }, (_, index) => index + 1)} labels />
                </svg>
            </div>
            <div className="mt-1.5 flex justify-between gap-2 text-[11px] font-semibold text-muted" aria-hidden="true">
                <span>{t('pro.portada.live.firstInning')}</span>
                <span>{t('pro.portada.live.byPlay')}</span>
                <span>{t('pro.portada.live.lastInning', { n: innings })}</span>
            </div>
        </div>
    );
};

/** Vaivén de la tarjeta final (60 px + entradas): un punto por turno y la jugada del juego marcada */
export const ProbSwing: React.FC<ProbProps & { keyAt?: number | null; markerColor?: string; ariaLabel: string }> = ({ winProb, away, home, keyAt, markerColor, ariaLabel, className = '' }) => {
    const [ref, { width, seen }] = useChartBox<HTMLDivElement>(326);
    const points = playPoints(winProb);
    const spans = inningSpans(winProb);
    const domain: Domain = [-0.5, Math.max(points.length - 0.5, 0.5)];
    const x = linearScale(domain, [0, width]);
    const chart = 60;
    const marker = keyAt !== null && keyAt !== undefined && points[keyAt] ? points[keyAt] : null;
    return (
        <div ref={ref} className={`w-full ${className}`}>
            <svg width={width} height={chart + 16} viewBox={`0 0 ${width} ${chart + 16}`} role="img" aria-label={ariaLabel} className="block overflow-visible">
                <ProbArea
                    points={points}
                    xDomain={domain}
                    width={width}
                    height={chart}
                    away={away}
                    home={home}
                    seen={seen}
                    grid={spans.slice(1).map((span) => span.from - 0.5)}
                    labels
                    marker={marker}
                    markerColor={markerColor}
                    radius={10}
                />
                {spans.map((span) => (
                    <text key={span.inning} x={x((span.from + span.to) / 2)} y={chart + 12} textAnchor="middle" className="fill-muted text-[9px] font-bold" aria-hidden="true">
                        {span.inning}
                    </text>
                ))}
            </svg>
        </div>
    );
};

/** Minigráfica de las finales compactas (76 × 30) */
export const ProbSpark: React.FC<ProbProps & { ariaLabel: string }> = ({ winProb, away, home, ariaLabel, className = '' }) => {
    const [ref, seen] = useInView<SVGSVGElement>();
    const points = playPoints(winProb);
    return (
        <svg ref={ref} width={76} height={30} viewBox="0 0 76 30" role="img" aria-label={ariaLabel} className={`block shrink-0 overflow-visible ${className}`}>
            <ProbArea points={points} xDomain={[0, Math.max(points.length - 1, 1)]} width={76} height={30} away={away} home={home} seen={seen} radius={6} />
        </svg>
    );
};
