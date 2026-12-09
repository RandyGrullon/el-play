// Piezas pequeñas del Fantasy PRO: mini diamante, chips del desglose de puntos, candado que se cierra, chip flotante
// «+10 HR Lester», confeti de un acierto y flecha de movimiento. Todo respeta «Animaciones» y «reducir movimiento»:
// sin movimiento, cada pieza sale quieta (y nada depende de la animación para entenderse).
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock, Unlock } from 'lucide-react';
import type { Runners } from '../../../types';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { MOTION_EASE, useMotion, type Motion } from '../../../lib/motion';
import { round1, type PointPart } from '../../../lib/pro/fantasy';

export type T = (key: string, options?: Record<string, unknown>) => string;

const MINUS = '−';

/** Puntos con un decimal como mucho y el menos tipográfico: 34.5, −1.5, 26 */
export const fmtPts = (value: number | null | undefined) => {
    if (value === null || value === undefined || !Number.isFinite(value)) return '—';
    const rounded = round1(value);
    return rounded < 0 ? `${MINUS}${Math.abs(rounded)}` : String(rounded);
};

/** Con signo: +10, −2.5, 0 */
export const fmtSignedPts = (value: number | null | undefined) => {
    if (value === null || value === undefined || !Number.isFinite(value)) return '—';
    const rounded = round1(value);
    return rounded > 0 ? `+${rounded}` : rounded < 0 ? `${MINUS}${Math.abs(rounded)}` : '0';
};

/** «14.º» en español, «14th» en inglés */
export const ordinal = (n: number, lang: string) => {
    if (!lang.startsWith('en')) return `${n}.º`;
    const mod100 = n % 100;
    const mod10 = n % 10;
    const suffix = mod100 >= 11 && mod100 <= 13 ? 'th' : mod10 === 1 ? 'st' : mod10 === 2 ? 'nd' : mod10 === 3 ? 'rd' : 'th';
    return `${n}${suffix}`;
};

/** Anima un elemento con Web Animations (sin clases nuevas en styles.css) solo si la app deja animar */
export const animateNode = (node: Element | null, motion: Motion, keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
    if (!node || !motion.animate || typeof (node as HTMLElement).animate !== 'function') return null;
    return (node as HTMLElement).animate(keyframes, { easing: MOTION_EASE, fill: 'both', ...options });
};

// ---------------------------------------------------------------- mini diamante

/** Bases y outs del juego en 18 px: corredores llenos, outs como puntos. Va con su texto para el lector */
export const MiniDiamond: React.FC<{ runners: Runners; outs: number; label: string; className?: string }> = ({ runners, outs, label, className = '' }) => (
    <span role="img" aria-label={label} className={`inline-flex shrink-0 items-center gap-1 ${className}`}>
        <svg width="20" height="15" viewBox="0 0 20 15" aria-hidden="true">
            {(
                [
                    [10, 4, runners.second],
                    [16, 10, runners.first],
                    [4, 10, runners.third]
                ] as const
            ).map(([x, y, on]) => (
                <rect key={`${x}-${y}`} x={x - 2.6} y={y - 2.6} width={5.2} height={5.2} transform={`rotate(45 ${x} ${y})`} fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.3} />
            ))}
        </svg>
        <span className="flex gap-[2px]" aria-hidden="true">
            {[0, 1, 2].map((index) => (
                <span key={index} className={`h-[5px] w-[5px] rounded-full border border-current ${index < outs ? 'bg-current' : ''}`} />
            ))}
        </span>
    </span>
);

export const diamondLabel = (runners: Runners, outs: number, t: T) => {
    const bases = [runners.first && t('pro.fantasy.bases.first'), runners.second && t('pro.fantasy.bases.second'), runners.third && t('pro.fantasy.bases.third')].filter(Boolean) as string[];
    const on = bases.length ? t('pro.fantasy.bases.on', { bases: bases.join(', ') }) : t('pro.fantasy.bases.empty');
    return `${on}, ${t('pro.fantasy.bases.outs', { count: outs })}`;
};

// ---------------------------------------------------------------- desglose de puntos

/**
 * Chips de dónde salen los puntos. `calc`: «1B ×2 = 6», «HR 10», «K −1» (Mi equipo); `plus`: «2 C +4», «HR +10»
 * (días de un fanático). Lo que resta va en rojo suave.
 */
export const PartChips: React.FC<{ parts: PointPart[]; variant?: 'calc' | 'plus'; size?: 'sm' | 'md'; className?: string; extra?: React.ReactNode }> = ({ parts, variant = 'calc', size = 'sm', className = '', extra }) => {
    const { t } = useTranslation();
    if (!parts.length && !extra) return null;
    return (
        <ul className={`flex flex-wrap gap-1 ${className}`} aria-label={t('pro.fantasy.parts.label')}>
            {parts.map((part) => {
                const abbr = t(`pro.fantasy.parts.${part.key}`);
                const text =
                    variant === 'calc'
                        ? part.count > 1
                            ? `${abbr} ×${part.count} = ${fmtPts(part.pts)}`
                            : `${abbr} ${fmtPts(part.pts)}`
                        : `${part.count > 1 ? `${part.count} ` : ''}${abbr} ${fmtSignedPts(part.pts)}`;
                const negative = part.pts < 0;
                return (
                    <li
                        key={part.key}
                        className={`inline-flex items-center whitespace-nowrap rounded-full px-2 font-bold tabular-nums ${size === 'sm' ? 'h-[22px] text-[10px]' : 'h-6 text-[11px]'} ${
                            negative ? 'bg-[rgb(var(--pro-down)/0.08)] text-[rgb(var(--pro-down))]' : 'bg-bg text-ink'
                        }`}
                    >
                        {text}
                    </li>
                );
            })}
            {extra}
        </ul>
    );
};

// ---------------------------------------------------------------- candado

/** Candado abierto hasta la hora del juego; al cerrarse con la pantalla abierta gira y se cierra (600 ms) */
export const LockMark: React.FC<{ locked: boolean; label: string; className?: string }> = ({ locked, label, className = '' }) => {
    const motion = useMotion();
    const ref = useRef<HTMLSpanElement>(null);
    const before = useRef(locked);
    useLayoutEffect(() => {
        if (!before.current && locked) {
            animateNode(ref.current, motion, [{ transform: 'rotate(-35deg) scale(.8)' }, { transform: 'rotate(10deg) scale(1.08)', offset: 0.6 }, { transform: 'none' }], { duration: 600 });
        }
        before.current = locked;
    }, [locked, motion]);
    const Icon = locked ? Lock : Unlock;
    return (
        <span ref={ref} role="img" aria-label={label} className={`inline-flex shrink-0 ${className}`}>
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
    );
};

// ---------------------------------------------------------------- chip flotante

/**
 * «+10 HR Lester» cuando a un pelotero le suben (o bajan) los puntos entre lecturas: sube y se desvanece en 2.6 s.
 * Sin movimiento se queda quieto 3 s y se va. Lo anuncia `liveText` en el padre (aria-live), no este chip.
 */
export const FloatChip: React.FC<{ value: number; text: string; className?: string }> = ({ value, text, className = '' }) => {
    const motion = useMotion();
    const ref = useRef<HTMLSpanElement>(null);
    const [shown, setShown] = useState(true);
    useLayoutEffect(() => {
        const animation = animateNode(
            ref.current,
            motion,
            [
                { opacity: 0, transform: 'translateY(10px) scale(.9)' },
                { opacity: 1, transform: 'none', offset: 0.15 },
                { opacity: 1, transform: 'translateY(-14px)', offset: 0.75 },
                { opacity: 0, transform: 'translateY(-24px)' }
            ],
            { duration: 2600, easing: 'ease-out' }
        );
        if (animation) {
            animation.onfinish = () => setShown(false);
            return () => animation.cancel();
        }
        const timer = window.setTimeout(() => setShown(false), 3000);
        return () => window.clearTimeout(timer);
    }, [motion]);
    if (!shown) return null;
    const up = value >= 0;
    return (
        <span
            ref={ref}
            aria-hidden="true"
            className={`pointer-events-none absolute z-[2] inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-[11px] font-extrabold text-[#0b0c10] shadow-float ${up ? 'bg-[rgb(52_199_120)]' : 'bg-[rgb(255_90_95)]'} ${className}`}
        >
            {text}
        </span>
    );
};

/**
 * Lo que cambió un número entre lecturas (no al montar): { delta, key, before } para pintar un FloatChip nuevo cada
 * vez. `snapshot` (p. ej. el desglose de puntos) se guarda en la MISMA lectura que el número: `before` es el de la
 * lectura anterior, para decir qué jugada trajo el cambio. `reset` (p. ej. la fecha) vuelve a empezar sin chip.
 */
export const usePointsChange = <S,>(value: number, reset: unknown, snapshot?: S) => {
    const previous = useRef<{ value: number; reset: unknown; snapshot: S | undefined }>({ value, reset, snapshot });
    const [change, setChange] = useState<{ delta: number; key: number; before: S | undefined } | null>(null);
    useEffect(() => {
        const before = previous.current;
        previous.current = { value, reset, snapshot };
        if (before.reset !== reset) {
            setChange(null);
            return;
        }
        const delta = round1(value - before.value);
        if (delta !== 0) setChange((current) => ({ delta, key: (current?.key ?? 0) + 1, before: before.snapshot }));
    }, [value, reset, snapshot]);
    return change;
};

// ---------------------------------------------------------------- confeti de un acierto

const PIECES = [
    [-15, -8, 5, 5, 0],
    [12, -13, 4, 7, 37],
    [17, 3, 5, 4, 12],
    [-11, 12, 4, 6, -25],
    [3, -17, 4, 4, 0],
    [-18, 2, 6, 3, 60],
    [9, 14, 5, 5, 20],
    [16, -6, 3, 6, -40]
] as const;

/** Ráfaga corta con los colores del equipo alrededor de la marca de acierto (decorativa, 500 ms, una vez) */
export const Confetti: React.FC<{ color: string; seen: boolean }> = ({ color, seen }) => {
    const motion = useMotion();
    const box = useRef<HTMLSpanElement>(null);
    const played = useRef(false);
    useEffect(() => {
        if (!seen || played.current || !motion.animate || !box.current) return;
        played.current = true;
        Array.from(box.current.children).forEach((piece, index) => {
            const [x, y, , , rotate] = PIECES[index % PIECES.length];
            animateNode(piece, motion, [{ opacity: 0, transform: `translate(${-x}px, ${-y}px) scale(.2)` }, { opacity: 1, transform: `rotate(${rotate}deg)`, offset: 0.7 }, { opacity: 0, transform: `rotate(${rotate}deg)` }], {
                duration: 500,
                delay: 100 + index * 10
            });
        });
    }, [seen, motion]);
    if (!motion.animate) return null;
    return (
        <span ref={box} aria-hidden="true" className="pointer-events-none absolute inset-0">
            {PIECES.map(([x, y, w, h], index) => (
                <span
                    key={index}
                    className="absolute rounded-[2px] opacity-0"
                    style={{ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)`, width: w, height: h, background: index % 2 ? '#ffffff' : color, boxShadow: index % 2 ? `0 0 0 1px ${color}` : undefined }}
                />
            ))}
        </span>
    );
};

// ---------------------------------------------------------------- movimiento en la tabla

/** ▲2 verde, ▼1 rojo o «–» (sin movimiento o primer día); el lector oye «subió 2» */
export const MoveMark: React.FC<{ move: number | null; firstDay?: boolean; className?: string }> = ({ move, firstDay = false, className = '' }) => {
    const { t } = useTranslation();
    if (move === null || move === 0) {
        return (
            <span className={`inline-flex h-5 min-w-5 items-center justify-center text-[11px] font-bold text-muted ${className}`}>
                <span aria-hidden="true">–</span>
                <span className="sr-only">{firstDay || move === null ? t('pro.fantasy.move.first') : t('pro.fantasy.move.same')}</span>
            </span>
        );
    }
    const up = move > 0;
    return (
        <span className={`inline-flex h-5 items-center gap-0.5 text-[11px] font-extrabold tabular-nums ${up ? 'text-[rgb(var(--pro-up))]' : 'text-[rgb(var(--pro-down))]'} ${className}`}>
            <svg aria-hidden="true" width="8" height="8" viewBox="0 0 10 10">
                <path d={up ? 'M5 1 L9.5 8.5 H0.5 Z' : 'M5 9 L9.5 1.5 H0.5 Z'} fill="currentColor" />
            </svg>
            <span aria-hidden="true">{Math.abs(move)}</span>
            <span className="sr-only">{t(up ? 'pro.fantasy.move.up' : 'pro.fantasy.move.down', { count: Math.abs(move) })}</span>
        </span>
    );
};

// ---------------------------------------------------------------- foto con logo

/** Foto del pelotero con el logo de su equipo también en tamaños chicos (PlayerPhoto lo pone solo desde 44 px) */
export const TeamPhoto: React.FC<{ personId: number; name: string; size: number; team: { id: number | null; logo?: string | null; color?: string | null } | null | undefined }> = ({ personId, name, size, team }) => {
    if (size >= 44 || !team?.logo) return <PlayerPhoto personId={personId} name={name} size={size} team={team ?? null} />;
    return (
        <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
            <PlayerPhoto personId={personId} name={name} size={size} team={team} />
            <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-white p-[2px] shadow-card" aria-hidden="true">
                <img src={team.logo} alt="" className="h-full w-full object-contain" loading="lazy" decoding="async" />
            </span>
        </span>
    );
};

// ---------------------------------------------------------------- cifra

/** Número en Barlow Condensed tabular */
export const Num: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => <span className={`font-condensed font-extrabold leading-none tabular-nums ${className}`}>{children}</span>;
