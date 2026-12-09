import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RotateCcw } from 'lucide-react';
import { pitchTypeName } from '../../../../lib/baseball';
import { PLATE_FRONT, flightPath, tunnelSplit, type FlightPoint, type PitchItem } from '../../../../lib/pro/vivo';
import { ProButton, ProNote, ProSection, linePath, useMotion, type Point } from '../../kit';
import { fmtMph } from '../vivo/parts';
import { pitchColor } from './ZoneField';

// Vuelo del pitcheo desde atrás del receptor con la física real de MLB (salida, velocidad y aceleración), y el
// pitcheo anterior en fantasma para ver el túnel: hasta dónde se parecen y dónde se separan. Se repite 3 veces
// más lento que el tiempo real; con «menos movimiento» sale dibujado de una vez.

interface PitchFlightProps {
    current: PitchItem | null;
    ghost: PitchItem | null;
    /** Número de cada pitcheo en el turno (o en el juego) para los rótulos */
    currentNumber: number;
    ghostNumber: number | null;
}

const W = 320;
const H = 260;
const CAMERA = 12; // pies detrás del frente del plato
const HORIZON = 14;
const GROUND = 236;
const PX = 42; // píxeles por pie en el plato
const SLOW = 3;

const depth = (y: number) => CAMERA / (CAMERA + y);
const project = (x: number, y: number, z: number): Point => {
    const k = depth(y);
    const ground = HORIZON + (GROUND - HORIZON) * k;
    return [W / 2 + x * k * PX, ground - z * k * PX];
};
const projectPath = (path: FlightPoint[]) => path.map((point) => project(point.x, point.y, point.z));

export const PitchFlight: React.FC<PitchFlightProps> = ({ current, ghost, currentNumber, ghostNumber }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const motion = useMotion();
    const path = useMemo(() => (current?.pro ? flightPath(current.pro, 40) : null), [current?.pro]);
    const ghostPath = useMemo(() => (ghost?.pro ? flightPath(ghost.pro, 40) : null), [ghost?.pro]);
    const [progress, setProgress] = useState(1);
    const [run, setRun] = useState(0);
    const frame = useRef<number | null>(null);
    const duration = path ? path[path.length - 1].t * 1000 * SLOW : 0;

    // Vuela al entrar, al llegar un pitcheo nuevo y al tocar «Repetir»
    useEffect(() => {
        if (!path || !motion.animate) {
            setProgress(1);
            return;
        }
        const start = performance.now();
        const tick = (now: number) => {
            const value = Math.min(1, (now - start) / duration);
            setProgress(value);
            if (value < 1) frame.current = requestAnimationFrame(tick);
        };
        setProgress(0);
        frame.current = requestAnimationFrame(tick);
        return () => {
            if (frame.current !== null) cancelAnimationFrame(frame.current);
        };
    }, [path, duration, motion.animate, run]);

    if (!current) return null;
    const color = pitchColor(current.pitch, true);
    const name = (item: PitchItem) => `${pitchTypeName(item.pitch, lang)} ${fmtMph(item.pitch.mph, lang) ?? ''}`.trim();

    if (!path) {
        return (
            <ProSection title={t('pro.zona.flight.title')} bodyClassName="p-4">
                <ProNote tone="pending">{t('pro.kit.game.noTracking')} {t('pro.zona.flight.none')}</ProNote>
            </ProSection>
        );
    }

    const screen = projectPath(path);
    const ghostScreen = ghostPath ? projectPath(ghostPath) : null;
    const shown = Math.max(1, Math.round(progress * (screen.length - 1)));
    const ball = screen[shown];
    const split = ghostPath ? tunnelSplit(path, ghostPath) : null;
    const splitPoint = split !== null ? path.reduce((best, point, index) => (Math.abs(point.y - split) < Math.abs(path[best].y - split) ? index : best), 0) : null;
    const release = screen[0];
    const ext = current.pro?.ext;
    const plateTime = current.pro?.pt ?? path[path.length - 1].t;
    // Zona y plato en el frente del plato
    const top = current.pitch.top ?? 3.4;
    const bot = current.pitch.bot ?? 1.6;
    const [zx1, zy1] = project(-17 / 24, PLATE_FRONT, top);
    const [zx2, zy2] = project(17 / 24, PLATE_FRONT, bot);
    const plate = [project(-17 / 24, PLATE_FRONT, 0), project(17 / 24, PLATE_FRONT, 0), project(17 / 24, 0.7, 0), project(0, 0, 0), project(-17 / 24, 0.7, 0)];
    const mound = project(0, 59, 0);
    const label = t('pro.zona.flight.aria', {
        current: `${currentNumber} · ${name(current)}`,
        ghost: ghost ? `${ghostNumber} · ${name(ghost)}` : t('pro.zona.flight.noGhost'),
        split: split !== null ? t('pro.zona.flight.split', { feet: split }) : ''
    });

    return (
        <ProSection title={t('pro.zona.flight.title')} bodyClassName="p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <p className="text-[17px] font-black leading-tight">{t('pro.zona.flight.pitch', { n: currentNumber, name: name(current) })}</p>
                    {ghost && ghostNumber !== null && <p className="text-xs text-muted">{t('pro.zona.flight.ghost', { n: ghostNumber, name: name(ghost) })}</p>}
                </div>
                {motion.animate && (
                    <ProButton variant="soft" icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />} onClick={() => setRun((value) => value + 1)}>
                        {t('pro.zona.flight.replay')}
                    </ProButton>
                )}
            </div>
            <div className="overflow-hidden rounded-[20px] bg-[#13281b]">
                <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={label}>
                    <rect x={0} y={0} width={W} height={HORIZON + 30} fill="#0e1a12" />
                    <ellipse cx={mound[0]} cy={mound[1] + 6} rx={46} ry={9} fill="#7a5a3a" opacity={0.85} />
                    <rect x={mound[0] - 7} y={mound[1] + 2} width={14} height={2.5} fill="#f3f4f6" />
                    <path d={`M 0 ${GROUND - 4} Q ${W / 2} ${GROUND - 26} ${W} ${GROUND - 4} L ${W} ${H} L 0 ${H} Z`} fill="#8a6440" opacity={0.75} />
                    <path d={linePath(plate)} fill="#f3f4f6" />
                    <rect x={zx1} y={zy1} width={zx2 - zx1} height={zy2 - zy1} fill="rgb(255 255 255 / 0.06)" stroke="rgb(255 255 255 / 0.85)" strokeWidth={1.5} />
                    {[1, 2].map((step) => (
                        <g key={step} stroke="rgb(255 255 255 / 0.25)" strokeWidth={0.8}>
                            <line x1={zx1 + ((zx2 - zx1) * step) / 3} x2={zx1 + ((zx2 - zx1) * step) / 3} y1={zy1} y2={zy2} />
                            <line x1={zx1} x2={zx2} y1={zy1 + ((zy2 - zy1) * step) / 3} y2={zy1 + ((zy2 - zy1) * step) / 3} />
                        </g>
                    ))}
                    {ghostScreen && (
                        <g opacity={0.75}>
                            <path d={linePath(ghostScreen)} fill="none" stroke="#e5e7eb" strokeWidth={2} strokeDasharray="4 4" />
                            <circle cx={ghostScreen[ghostScreen.length - 1][0]} cy={ghostScreen[ghostScreen.length - 1][1]} r={6} fill="none" stroke="#e5e7eb" strokeWidth={1.5} strokeDasharray="2 2" />
                            <text x={ghostScreen[ghostScreen.length - 1][0] + 10} y={ghostScreen[ghostScreen.length - 1][1]} dy="0.35em" fill="#e5e7eb" className="text-[11px] font-extrabold">
                                {ghostNumber} · {ghost?.pitch.type ?? ''} {fmtMph(ghost?.pitch.mph, lang)}
                            </text>
                        </g>
                    )}
                    <path d={linePath(screen.slice(0, shown + 1))} fill="none" stroke={color} strokeWidth={3.5} strokeLinecap="round" />
                    <circle cx={ball[0]} cy={ball[1]} r={3 + 5 * depth(path[shown].y)} fill={color} stroke="#fff" strokeWidth={1.5} />
                    <circle cx={release[0]} cy={release[1]} r={3} fill="#fff" />
                    {typeof ext === 'number' && (
                        <text x={release[0] - 8} y={release[1] + 4} textAnchor="end" fill="#f3f4f6" className="text-[10px] font-bold">
                            {t('pro.zona.flight.ext', { feet: fmtMph(ext, lang) })}
                        </text>
                    )}
                    {splitPoint !== null && progress >= 1 && (
                        <g>
                            <circle cx={screen[splitPoint][0]} cy={screen[splitPoint][1]} r={7} fill="none" stroke="#fff" strokeWidth={1.2} strokeDasharray="2 2" />
                            <text x={screen[splitPoint][0] + 11} y={screen[splitPoint][1]} dy="0.35em" fill="#fff" className="text-[10px] font-bold">
                                {t('pro.zona.flight.split', { feet: split })}
                            </text>
                        </g>
                    )}
                    {progress >= 1 && (
                        <text x={ball[0] + 12} y={ball[1]} dy="0.35em" fill={color} className="text-[12px] font-extrabold" stroke="#0b0c10" strokeWidth={3} paintOrder="stroke">
                            {currentNumber} · {current.pitch.type ?? ''} {fmtMph(current.pitch.mph, lang)}
                        </text>
                    )}
                </svg>
            </div>
            <p className="text-xs text-muted">{t('pro.zona.flight.caption', { time: fmtMph(plateTime, lang, 2), slow: SLOW })}</p>
            {ghost && split === null && ghostPath && <p className="text-xs text-muted">{t('pro.zona.flight.apart')}</p>}
        </ProSection>
    );
};
