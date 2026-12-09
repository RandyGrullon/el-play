import React, { useMemo } from 'react';
import { DrawPath, AXIS_TEXT, fmtSigned, linePath, linearScale, luminance, mix, useChartBox, useMotion, MOTION_EASE, MOTION_MS, type Point } from '../kit';
import { fitAxisLabels, freeBox, labelSpan, raceTicks, spreadLabels, textWidth, tickPriority, type AxisLabel, type Box, type RaceModel } from '../../../lib/pro/posiciones';

export interface RaceTeam {
    id: number;
    abbrev: string;
    name: string;
    color: string;
    logo: string;
}

interface RaceChartProps {
    model: RaceModel;
    teams: Record<number, RaceTeam>;
    /** Texto completo para el lector de pantalla */
    label: string;
    /** Equipo aislado (las demás líneas al 25 %) */
    selected: number | null;
    favorite: number | null;
    onSelect: (teamId: number) => void;
    /** Rótulo de cada fecha del eje (índice de `model.dates`) */
    dateLabel: (day: string) => string;
    startLabel: string;
    /** Zona de lo que falta por jugar: sus días (hoy primero) y el texto de arriba */
    pending?: { ticks: { label: string; strong?: boolean }[]; title: string; sub?: string } | null;
    cutLabel?: string;
    height?: number;
}

const PAD = { top: 12, bottom: 26, left: 34 };
const LABEL_GAP = 20;
/** Letra de los rótulos del eje x (AXIS_TEXT) y del rótulo del corte */
const AXIS_SIZE = 11;
const CUT_SIZE = 10;

/**
 * Tres franjas de izquierda a derecha, como el diseño: las líneas, la columna de logos y la zona «por jugar»
 * (cuando hay juegos pendientes). En el teléfono angosto las dos últimas se encogen para dejarle sitio a las líneas.
 */
const bands = (width: number, pending: boolean, dates: number) => {
    const narrow = width < 300;
    const labels = narrow ? 66 : 92;
    if (!pending) return { zoneLeft: width, zoneRight: width, plotRight: Math.max(PAD.left + 40, width - labels) };
    const zone = narrow ? 64 : dates <= 5 ? 86 : 74;
    const zoneRight = width - 4;
    const zoneLeft = zoneRight - zone;
    return { zoneLeft, zoneRight, plotRight: Math.max(PAD.left + 40, zoneLeft - labels) };
};

// Carrera por la clasificación: una línea por equipo (juegos sobre .500 por fecha) que se dibuja al entrar, la franja
// del corte, la columna con el logo de cada equipo (que viaja al final de su línea) y, aparte, la zona «por jugar».
// Tocar cerca de una línea la aísla (con el teclado se usan los botones de equipo que van debajo).
export const RaceChart: React.FC<RaceChartProps> = ({ model, teams, label, selected, favorite, onSelect, dateLabel, startLabel, pending = null, cutLabel, height = 200 }) => {
    const motion = useMotion();
    const [ref, { width, seen }] = useChartBox<HTMLDivElement>(340);
    const last = model.dates.length;
    const { zoneLeft, zoneRight, plotRight } = bands(width, !!pending, last);
    const x = linearScale([0, last], [PAD.left, plotRight]);
    const y = linearScale(model.domain, [height - PAD.bottom, PAD.top]);
    const yTicks = raceTicks(model.domain);

    const ends = model.lines.map((line) => y(line.values[last]));
    // Los rótulos van en su propia columna, entre las líneas y la zona «por jugar», a todo lo alto
    const labelY = useMemo(() => spreadLabels(ends, LABEL_GAP, PAD.top + 8, height - PAD.bottom - 8), [ends.join(','), height]); // eslint-disable-line react-hooks/exhaustive-deps

    const cutPath = model.cut
        ? (() => {
              const top: Point[] = model.cut.map((value, index) => [x(index), y(value + 0.5)]);
              const bottom: Point[] = model.cut.map((value, index) => [x(index), y(value - 0.5)]).reverse() as Point[];
              return `${linePath(top)} ${linePath(bottom).replace(/^M/, 'L')} Z`;
          })()
        : null;

    // Rótulos del eje x que caben sin pisarse: la última fecha, el inicio y las de en medio que quepan (repartidas),
    // sin tocar «Hoy» ni el día siguiente de la zona por jugar
    const pendingTicks = (pending?.ticks.slice(0, 2) ?? []).map((tick, index) => ({ ...tick, x: index === 0 ? zoneLeft : zoneRight, anchor: (index === 0 ? 'middle' : 'end') as AxisLabel['anchor'] }));
    const dateText = (tick: number) => (tick === 0 ? startLabel : dateLabel(model.dates[tick - 1]));
    const xTicks = fitAxisLabels(
        tickPriority(last).map((tick) => ({ key: tick, x: x(tick), width: textWidth(dateText(tick), AXIS_SIZE), anchor: tick === 0 ? 'start' : 'middle' })),
        pendingTicks.map((tick) => labelSpan({ x: tick.x, width: textWidth(tick.label, CUT_SIZE), anchor: tick.anchor })),
        6,
        [0, width]
    );

    // El rótulo del corte va pegado a la franja (debajo o encima) donde no pise ninguna línea: primero al final, como
    // el diseño, y si no cabe, más atrás. Si en ningún sitio queda libre no sale (la nota de arriba ya explica la franja).
    const cutText = (() => {
        if (!model.cut || !cutLabel) return null;
        const cut = model.cut;
        const labelWidth = textWidth(cutLabel.toUpperCase(), CUT_SIZE);
        // Valor del corte en cualquier x (entre dos fechas, interpolado)
        const cutAt = (px: number) => {
            const at = Math.min(last, Math.max(0, x.invert(px)));
            const low = Math.floor(at);
            const high = Math.min(last, low + 1);
            return cut[low] + (cut[high] - cut[low]) * (at - low);
        };
        const lines = model.lines.map((line) => line.values.map((value, point) => [x(point), y(value)] as Point));
        const candidates: (Box & { textX: number; baseline: number; anchor: 'start' | 'end' })[] = [];
        for (let index = last; index >= 0; index--) {
            const anchor: 'start' | 'end' = x(index) - 4 - labelWidth >= PAD.left + 2 ? 'end' : 'start';
            const textX = anchor === 'end' ? x(index) - 4 : x(index) + 4;
            const [from, to] = labelSpan({ x: textX, width: labelWidth, anchor });
            if (to > plotRight) continue;
            const samples = [from, to, ...model.dates.map((_, point) => x(point + 1)).filter((px) => px > from && px < to)];
            const bandBottom = Math.max(...samples.map((px) => y(cutAt(px) - 0.5)));
            const bandTop = Math.min(...samples.map((px) => y(cutAt(px) + 0.5)));
            for (const baseline of [bandBottom + 12, bandTop - 4]) {
                const box = { x0: from, x1: to, y0: baseline - 8, y1: baseline + 1 };
                if (box.y0 < PAD.top || box.y1 > height - PAD.bottom - 1) continue;
                candidates.push({ ...box, textX, baseline, anchor });
            }
        }
        const chosen = freeBox(candidates, lines);
        return chosen === null ? null : candidates[chosen];
    })();

    // Tocar la gráfica: la línea más cercana en la fecha más cercana (a menos de 24 px)
    const pick = (event: React.MouseEvent<HTMLDivElement>) => {
        const box = event.currentTarget.getBoundingClientRect();
        const px = event.clientX - box.left;
        const py = event.clientY - box.top;
        if (px > zoneLeft) return;
        const index = Math.min(last, Math.max(0, Math.round(x.invert(Math.min(px, plotRight)))));
        let bestId: number | null = null;
        let bestDistance = 24;
        for (const [lineIndex, line] of model.lines.entries()) {
            const atPoint = Math.abs(y(line.values[index]) - py);
            const atLabel = px > plotRight ? Math.abs(labelY[lineIndex] - py) : Infinity;
            const distance = Math.min(atPoint, atLabel);
            if (distance < bestDistance) {
                bestDistance = distance;
                bestId = line.teamId;
            }
        }
        if (bestId !== null) onSelect(bestId);
    };

    // El favorito y el aislado van encima de las demás líneas
    const weight = (id: number) => (id === selected ? 2 : id === favorite ? 1 : 0);
    const drawOrder = model.lines.map((line, index) => ({ line, index })).sort((a, b) => weight(a.line.teamId) - weight(b.line.teamId));

    const travel = motion.animate ? `transform ${MOTION_MS.line}ms ${MOTION_EASE}, opacity ${MOTION_MS.tab}ms ease` : undefined;

    return (
        <div ref={ref} className="relative w-full select-none" onClick={pick}>
            <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="block overflow-visible">
                {pending && (
                    <g>
                        <rect x={zoneLeft} y={PAD.top - 6} width={zoneRight - zoneLeft} height={height - PAD.bottom - PAD.top + 14} rx={8} className="fill-line/[0.05]" />
                        <line x1={zoneLeft} x2={zoneLeft} y1={PAD.top - 2} y2={height - PAD.bottom + 4} className="stroke-accent-ink" strokeWidth={1.25} strokeDasharray="2 4" opacity={0.6} />
                        <text x={zoneLeft + 7} y={PAD.top + 9} className="fill-muted text-[10px] font-extrabold uppercase tracking-[0.6px]">
                            {pending.title}
                        </text>
                        {pending.sub && (
                            <text x={zoneLeft + 7} y={PAD.top + 22} className="fill-accent-ink text-[10px] font-extrabold">
                                {pending.sub}
                            </text>
                        )}
                    </g>
                )}
                {yTicks.map((tick) => (
                    <g key={tick}>
                        <line x1={PAD.left} x2={pending ? zoneRight : plotRight} y1={y(tick)} y2={y(tick)} className={tick === 0 ? 'stroke-line/30' : 'stroke-line/[0.08]'} strokeDasharray={tick === 0 ? '4 4' : undefined} />
                        <text x={PAD.left - 6} y={y(tick)} dy="0.35em" textAnchor="end" className={AXIS_TEXT}>
                            {tick === 0 ? '.500' : fmtSigned(tick)}
                        </text>
                    </g>
                ))}
                {cutPath && (
                    <g>
                        <path d={cutPath} className="fill-accent/[0.14]" />
                        {cutText && (
                            <text x={cutText.textX} y={cutText.baseline} textAnchor={cutText.anchor} className="fill-accent-ink text-[10px] font-extrabold uppercase">
                                {cutLabel}
                            </text>
                        )}
                    </g>
                )}
                {xTicks.map((tick) => (
                    <text key={tick} x={x(tick)} y={height - 7} textAnchor={tick === 0 ? 'start' : 'middle'} className={AXIS_TEXT}>
                        {dateText(tick)}
                    </text>
                ))}
                {/* Hoy en el borde de la zona y el día siguiente al final, como el diseño */}
                {pendingTicks.map((tick) => (
                    <text key={tick.label} x={tick.x} y={height - 7} textAnchor={tick.anchor} className={`text-[10px] font-bold ${tick.strong ? 'fill-accent-ink font-extrabold' : 'fill-muted'}`}>
                        {tick.label}
                    </text>
                ))}
                {drawOrder.map(({ line, index }) => {
                    const team = teams[line.teamId];
                    const color = team?.color ?? '#64748b';
                    const points = line.values.map((value, point) => [x(point), y(value)] as Point);
                    const d = linePath(points);
                    const thick = line.teamId === favorite ? 4.5 : 2.5;
                    const dim = selected !== null && selected !== line.teamId;
                    // Los colores claros (AGU) llevan un borde más oscuro para verse sobre fondo claro
                    const edge = luminance(color) > 0.45 ? mix(color, '#000000', 0.35) : null;
                    return (
                        <g key={line.teamId} style={{ opacity: dim ? 0.25 : 1, transition: motion.animate ? `opacity ${MOTION_MS.tab}ms ease` : undefined }}>
                            {edge && <DrawPath d={d} seen={seen} index={index} fill="none" stroke={edge} strokeWidth={thick + 1.5} strokeLinecap="round" strokeLinejoin="round" />}
                            <DrawPath d={d} seen={seen} index={index} fill="none" stroke={color} strokeWidth={thick} strokeLinecap="round" strokeLinejoin="round" />
                            <circle cx={points[points.length - 1][0]} cy={points[points.length - 1][1]} r={thick / 2 + 2} fill={color} className="stroke-surface" strokeWidth={1.5} style={{ opacity: motion.animate && !seen ? 0 : 1, transition: travel }} />
                        </g>
                    );
                })}
                {model.lines.map((line, index) => {
                    const team = teams[line.teamId];
                    if (!team) return null;
                    const endX = x(last);
                    const endY = ends[index];
                    const ly = labelY[index];
                    const lx = endX + 12;
                    const dim = selected !== null && selected !== line.teamId;
                    const startOffset = motion.animate && !seen ? `translate(${x(0) - endX}px, ${y(0) - ly}px)` : 'translate(0px, 0px)';
                    return (
                        <g key={`label-${line.teamId}`} style={{ opacity: dim ? 0.35 : 1, transition: travel }}>
                            {Math.abs(ly - endY) > 3 && <line x1={endX + 4} y1={endY} x2={lx - 1} y2={ly} stroke={team.color} strokeWidth={1.25} opacity={0.8} />}
                            <g style={{ transform: startOffset, transition: travel, ...(motion.animate ? { transitionDelay: `${motion.delay(index, 40)}ms` } : null) }}>
                                <circle cx={lx + 9} cy={ly} r={9.5} fill="#ffffff" stroke={team.color} strokeWidth={1.5} />
                                <image href={team.logo} x={lx + 2.5} y={ly - 6.5} width={13} height={13} preserveAspectRatio="xMidYMid meet" />
                                <text x={lx + 22} y={ly} dy="0.35em" className={`fill-ink text-[11px] ${line.teamId === favorite || line.teamId === selected ? 'font-black' : 'font-extrabold'}`}>
                                    {team.abbrev}
                                </text>
                            </g>
                        </g>
                    );
                })}
            </svg>
        </div>
    );
};
