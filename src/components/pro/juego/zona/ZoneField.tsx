import React from 'react';
import type { Pitch } from '../../../../types';
import type { ProPitch } from '../../../../lib/pro/juego';
import { RESULT_COLORS, pitchTypeColor } from '../../../../lib/baseball';
import { BatterFigure, type UniformColors } from '../../../game/BatterFigure';
import { MOTION_MS, motionStyle, readableInk, useMotion } from '../../kit';

// Zona de strike PRO en pies reales, vista del receptor (la misma geometría que la zona del Lite): bateador
// uniformado, puntos del color del tipo de pitcheo con el número o la velocidad dentro, anillo ✓/✗ en los
// pitcheos retados por ABS y el último pitcheo con un pulso y una estela corta. Es una sola imagen (role="img"):
// los toques van en botones encima, y la lista de pitcheos de al lado es la vía con teclado.

const UNIT = 100;
const HALF_WIDTH = 2.35;
const TOP_FT = 5.45;
const GROUND = TOP_FT * UNIT + 20;
const VIEW_W = HALF_WIDTH * 2 * UNIT;
const VIEW_H = GROUND + 40;
const HALF_PLATE = 17 / 12 / 2;
const STD_TOP = 3.4;
const STD_BOT = 1.6;

const sx = (pX: number) => VIEW_W / 2 + pX * UNIT;
const sy = (pZ: number) => GROUND - pZ * UNIT;
const clampTo = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const median = (values: number[], fallback: number) => {
    const list = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
    return list.length ? list[Math.floor(list.length / 2)] : fallback;
};

export interface ZoneItem {
    pitch: Pitch;
    pro: ProPitch | null;
}

interface ZoneFieldProps {
    items: ZoneItem[];
    /** 'sequence': un turno (número o velocidad dentro); 'cloud': muchos bateadores, zona normalizada y puntos chicos */
    mode?: 'sequence' | 'cloud';
    /** Qué va dentro de cada punto en 'sequence' */
    inner?: 'number' | 'speed';
    batterSide?: string | null;
    uniform?: UniformColors;
    selected?: number | null;
    onSelect?: (index: number) => void;
    /** Nombre de cada punto para el botón de tocar */
    pitchLabel?: (index: number) => string;
    /** Rótulos del tope y el fondo de la zona («3.3 pies») */
    heights?: (feet: number) => string;
    label: string;
    className?: string;
}

/** Color de un pitcheo: su tipo; sin tipo (estadio sin rastreo), su resultado */
export const pitchColor = (pitch: Pick<Pitch, 'type' | 'r'>, typed: boolean) => (typed ? pitchTypeColor(pitch.type) : RESULT_COLORS[pitch.r]);

/** Texto legible sobre el color del punto (los del resultado son variables del tema: texto blanco) */
const inkOn = (color: string) => (color.startsWith('#') ? readableInk(color) : '#ffffff');

export const ZoneField: React.FC<ZoneFieldProps> = ({ items, mode = 'sequence', inner = 'number', batterSide, uniform, selected = null, onSelect, pitchLabel, heights, label, className = '' }) => {
    const motion = useMotion();
    const cloud = mode === 'cloud';
    const top = cloud ? STD_TOP : median(items.map(({ pitch }) => pitch.top ?? NaN), STD_TOP);
    const bot = cloud ? STD_BOT : median(items.map(({ pitch }) => pitch.bot ?? NaN), STD_BOT);
    const zoneLeft = sx(-HALF_PLATE);
    const zoneWidth = HALF_PLATE * 2 * UNIT;
    const zoneTop = sy(top);
    const zoneHeight = (top - bot) * UNIT;
    const typed = items.some(({ pitch }) => pitch.type);
    const radius = cloud ? 11 : inner === 'speed' ? 21 : 18;
    const side = batterSide === 'L' ? 'L' : batterSide === 'R' ? 'R' : null;

    const located = items
        .map((item, index) => ({ ...item, index }))
        .filter(({ pitch }) => pitch.x !== null && pitch.z !== null)
        .map((item) => {
            let z = item.pitch.z as number;
            if (cloud && item.pitch.top && item.pitch.bot && item.pitch.top > item.pitch.bot) {
                z = STD_BOT + ((z - item.pitch.bot) / (item.pitch.top - item.pitch.bot)) * (STD_TOP - STD_BOT);
            }
            const x = item.pitch.x as number;
            return { ...item, cx: sx(clampTo(x, -HALF_WIDTH + 0.2, HALF_WIDTH - 0.2)), cy: sy(clampTo(z, 0.2, TOP_FT - 0.2)) };
        });
    const lastIndex = located.length ? located[located.length - 1].index : -1;

    return (
        <div className={`relative mx-auto w-full max-w-[340px] ${className}`}>
            <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="block h-auto w-full select-none" role="img" aria-label={label}>
                {side && !cloud && <BatterFigure side={side} top={top} bot={bot} colors={uniform ?? { jersey: 'rgb(var(--faint))', trim: 'rgb(var(--muted))', pants: 'rgb(var(--raised))' }} sx={sx} sy={sy} unit={UNIT} />}

                {/* Una bola por fuera de la zona (lo que todavía puede ser strike) y la zona 3 × 3 */}
                <rect x={zoneLeft - 15} y={zoneTop - 15} width={zoneWidth + 30} height={zoneHeight + 30} rx={10} fill="rgb(var(--zone-bg) / 0.03)" stroke="rgb(var(--zone-bg) / 0.14)" strokeDasharray="6 6" />
                <rect x={zoneLeft} y={zoneTop} width={zoneWidth} height={zoneHeight} fill="rgb(var(--zone-bg) / 0.05)" stroke="rgb(var(--zone-bg) / 0.6)" strokeWidth={3} />
                {[1, 2].map((step) => (
                    <g key={step} stroke="rgb(var(--zone-bg) / 0.2)" strokeWidth={1.5}>
                        <line x1={zoneLeft + (zoneWidth * step) / 3} y1={zoneTop} x2={zoneLeft + (zoneWidth * step) / 3} y2={zoneTop + zoneHeight} />
                        <line x1={zoneLeft} y1={zoneTop + (zoneHeight * step) / 3} x2={zoneLeft + zoneWidth} y2={zoneTop + (zoneHeight * step) / 3} />
                    </g>
                ))}
                {heights && !cloud && (
                    <g className="fill-muted text-[19px] font-semibold">
                        <text x={zoneLeft - 26} y={zoneTop} dy="0.35em" textAnchor="end">
                            {heights(top)}
                        </text>
                        <text x={zoneLeft - 26} y={zoneTop + zoneHeight} dy="0.35em" textAnchor="end">
                            {heights(bot)}
                        </text>
                    </g>
                )}
                <path d={`M ${sx(-HALF_PLATE)} ${GROUND + 6} L ${sx(HALF_PLATE)} ${GROUND + 6} L ${sx(HALF_PLATE)} ${GROUND + 16} L ${sx(0)} ${GROUND + 28} L ${sx(-HALF_PLATE)} ${GROUND + 16} Z`} fill="rgb(var(--zone-bg) / 0.2)" />

                {located.map(({ pitch, pro, index, cx, cy }) => {
                    const color = pitchColor(pitch, typed);
                    const isLast = index === lastIndex && !cloud;
                    const isSelected = selected === index;
                    const dim = selected !== null && !isSelected;
                    // Bola: punto hueco; strike: lleno; en juego: lleno con anillo de tinta
                    const ball = pitch.r === 'ball' || pitch.r === 'hbp';
                    const review = pro?.rev && pro.rev.type === 'MJ' ? pro.rev : null;
                    return (
                        <g key={`${index}-${pitch.n}`} opacity={dim ? 0.3 : cloud ? 0.85 : 1}>
                            {/* Estela corta y pulso del pitcheo que acaba de entrar */}
                            {isLast && motion.animate && (
                                <g key={`${index}-${items.length}`}>
                                    <line x1={cx} y1={cy - radius * 4.2} x2={cx} y2={cy - radius} stroke={color} strokeWidth={radius * 0.7} strokeLinecap="round" opacity={0.35} className="pro-anim-fade" style={{ ...motionStyle(motion, MOTION_MS.bar), animationDirection: 'reverse', animationFillMode: 'both' }} />
                                    <circle cx={cx} cy={cy} r={radius} fill={color} className="pro-anim-ping" style={{ transformBox: 'fill-box', transformOrigin: 'center', animationIterationCount: 1, animationFillMode: 'forwards' }} />
                                </g>
                            )}
                            {(isSelected || (isLast && selected === null)) && <circle cx={cx} cy={cy} r={radius + 8} fill="none" stroke={color} strokeWidth={3.5} opacity={0.6} />}
                            {review && <circle cx={cx} cy={cy} r={radius + 5} fill="none" className="stroke-ink" strokeWidth={3} strokeDasharray={review.over ? undefined : '5 4'} />}
                            <g className={isLast && motion.animate ? 'pro-anim-pop' : undefined} style={isLast ? motionStyle(motion, MOTION_MS.flip) : undefined}>
                                <circle
                                    cx={cx}
                                    cy={cy}
                                    r={radius}
                                    fill={color}
                                    fillOpacity={ball && !cloud ? 0.28 : 1}
                                    stroke={ball && !cloud ? color : pitch.r === 'inplay' && !cloud ? 'rgb(var(--ink))' : 'rgb(var(--surface))'}
                                    strokeWidth={ball && !cloud ? 4 : 3}
                                />
                                {!cloud && (
                                    <text x={cx} y={cy} dy="0.36em" textAnchor="middle" fontSize={inner === 'speed' ? 15 : 19} fontWeight={800} fill={ball ? 'rgb(var(--ink))' : inkOn(color)} className="tabular-nums">
                                        {inner === 'speed' ? (typeof pitch.mph === 'number' ? pitch.mph.toFixed(1) : pitch.n ?? index + 1) : pitch.n ?? index + 1}
                                    </text>
                                )}
                            </g>
                            {review && !cloud && (
                                <g transform={`translate(${cx + radius * 0.85} ${cy - radius * 0.85})`}>
                                    <circle r={10} fill={review.over ? 'rgb(var(--pro-up))' : 'rgb(var(--pro-down))'} stroke="rgb(var(--surface))" strokeWidth={2.5} />
                                    <path d={review.over ? 'M -4.5 0.5 L -1.5 3.5 L 4.5 -3' : 'M -3.5 -3.5 L 3.5 3.5 M 3.5 -3.5 L -3.5 3.5'} fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
                                </g>
                            )}
                        </g>
                    );
                })}
            </svg>
            {onSelect &&
                !cloud &&
                located.map(({ index, cx, cy }) => (
                    <button
                        key={index}
                        type="button"
                        tabIndex={-1}
                        aria-hidden="true"
                        onClick={() => onSelect(index)}
                        title={pitchLabel?.(index)}
                        className="absolute h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full"
                        style={{ left: `${(cx / VIEW_W) * 100}%`, top: `${(cy / VIEW_H) * 100}%` }}
                    />
                ))}
        </div>
    );
};
