import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Gauge } from 'lucide-react';
import type { AtBat, GameDetail, Pitch } from '../../../../types';
import type { Swing } from '../../../../lib/pro/jugadas';
import { eventName, eventTone, pitchCallName, pitchTypeName, type EventTone } from '../../../../lib/baseball';
import { MOTION_EASE, MOTION_MS, luminance, teamInk, useMotion } from '../../kit';

// Piezas comunes de la jugada a jugada PRO: píldora del cambio de probabilidad, chip del evento, presión,
// marcador con los colores de los equipos, outs, burbujas de pitcheo y el plegado con altura animada.

/**
 * Texto con el color del equipo que se lee en los dos temas: el color se mezcla con la tinta del tema
 * (más tinta en los colores claros como AGU). Pasa 4.5:1 en claro y en oscuro con los 6 equipos de LIDOM.
 */
export const teamText = (hex: string) => `color-mix(in srgb, ${hex} ${luminance(hex) > 0.45 ? 45 : 55}%, rgb(var(--ink)))`;

/**
 * Texto de un tono (pro-up, pro-warn, accent-ink…) un poco más cerca de la tinta del tema: en los chips chicos con
 * su fondo al 15 % pasa 4.5:1 en claro (oscurece) y en oscuro (aclara).
 */
export const toneInk = (token: string) => `color-mix(in srgb, rgb(var(--${token})) 80%, rgb(var(--ink)))`;

/** «+9.8 %» (español) o «+9.8%» (inglés) */
export const fmtSwing = (value: number, lang: string) => `${value === 0 ? '±0' : `+${value.toFixed(1)}`}${lang.startsWith('en') ? '%' : ' %'}`;

interface WpaPillProps {
    swing: Swing | null;
    game: Pick<GameDetail, 'away' | 'home'>;
    /** Fondo sólido con el color del equipo (jugadas grandes) */
    strong?: boolean;
    className?: string;
}

// Cambio en la probabilidad de ganar: sigla del equipo al que favoreció y los puntos («LIC +9.8 %»)
export const WpaPill: React.FC<WpaPillProps> = ({ swing, game, strong = false, className = '' }) => {
    const { t, i18n } = useTranslation();
    if (!swing) return null;
    const team = swing.side ? game[swing.side] : null;
    const value = fmtSwing(swing.value, i18n.language);
    const label = team ? t('pro.jugadas.wpa.aria', { team: team.abbrev, value }) : t('pro.jugadas.wpa.even');
    const style: React.CSSProperties | undefined = team ? (strong ? { backgroundColor: team.color, color: teamInk(team.color) } : { color: teamText(team.color) }) : undefined;
    return (
        <span
            role="img"
            aria-label={label}
            className={`inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 font-condensed text-[13px] font-bold tabular-nums ${strong && team ? '' : 'bg-raised'} ${team ? '' : 'text-muted'} ${className}`}
            style={style}
        >
            {team && <span className="font-sans text-[10px] font-extrabold">{team.abbrev}</span>}
            {value}
        </span>
    );
};

// Fondo y tinta de cada tono del chip del evento (el error va en ámbar como «otro»)
const EVENT_TONES: Record<EventTone, { bg: string; ink: string | null }> = {
    hr: { bg: 'bg-gold/15', ink: 'pro-warn' },
    hit: { bg: 'bg-inplay/15', ink: 'accent-ink' },
    walk: { bg: 'bg-ball/15', ink: 'pro-up' },
    k: { bg: 'bg-strike/15', ink: 'pro-down' },
    out: { bg: 'bg-line/10 text-ink/80', ink: null },
    other: { bg: 'bg-[rgb(var(--pro-warn)/0.15)]', ink: 'pro-warn' }
};

/** Tono del chip del evento (el error va en ámbar como «otro») */
export const toneOf = (atBat: Pick<AtBat, 'event'>): EventTone => eventTone(atBat.event);

// Chip del resultado de la jugada: «JONRÓN», «PONCHE», «RODADO DE OUT»
export const EventBadge: React.FC<{ atBat: AtBat; inProgress?: boolean; className?: string }> = ({ atBat, inProgress = false, className = '' }) => {
    const { t, i18n } = useTranslation();
    const text = inProgress ? t('pro.jugadas.inProgress') : eventName(atBat, i18n.language) || t('pro.jugadas.play');
    const tone = inProgress ? { bg: 'bg-live/15', ink: 'pro-live' } : EVENT_TONES[toneOf(atBat)];
    return (
        <span
            className={`inline-flex h-[22px] shrink-0 items-center whitespace-nowrap rounded-full px-2 text-[10.5px] font-extrabold uppercase tracking-[0.5px] ${tone.bg} ${className}`}
            style={tone.ink ? { color: toneInk(tone.ink) } : undefined}
        >
            {text}
        </span>
    );
};

// «Presión ×2.04»: índice de presión (leverage) alto
export const PressureChip: React.FC<{ li: number }> = ({ li }) => {
    const { t } = useTranslation();
    return (
        <span className="inline-flex h-[22px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[rgb(var(--pro-warn)/0.15)] px-2 text-[11px] font-bold" style={{ color: toneInk('pro-warn') }}>
            <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
            {t('pro.jugadas.pressure', { value: li.toFixed(2) })}
        </span>
    );
};

// Marcador después de la jugada con un punto del color de cada equipo: «● 1 – 0 ●»
export const ScorePill: React.FC<{ atBat: AtBat; game: Pick<GameDetail, 'away' | 'home'>; className?: string }> = ({ atBat, game, className = '' }) => {
    const { t } = useTranslation();
    if (atBat.away === null || atBat.home === null) return null;
    return (
        <span
            role="img"
            aria-label={t('pro.jugadas.score', { away: game.away.abbrev, awayRuns: atBat.away, home: game.home.abbrev, homeRuns: atBat.home })}
            className={`inline-flex h-[22px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-raised px-2 font-condensed text-sm font-bold tabular-nums ${className}`}
        >
            <span className="h-[7px] w-[7px] rounded-full" style={{ backgroundColor: game.away.color }} />
            {atBat.away} – {atBat.home}
            <span className="h-[7px] w-[7px] rounded-full" style={{ backgroundColor: game.home.color }} />
        </span>
    );
};

// Tres puntos de outs (rojos los hechos)
export const OutDots: React.FC<{ outs: number; className?: string }> = ({ outs, className = '' }) => {
    const { t } = useTranslation();
    return (
        <span role="img" aria-label={t('pro.kit.game.outs', { count: outs })} className={`inline-flex shrink-0 gap-[3px] ${className}`}>
            {[0, 1, 2].map((index) => (
                <span key={index} className={`h-1.5 w-1.5 rounded-full ${index < outs ? 'bg-strike' : 'bg-line/20'}`} />
            ))}
        </span>
    );
};

const BUBBLE: Record<Pitch['r'], { bg: string; ink: string }> = {
    ball: { bg: 'bg-ball/15', ink: 'pro-up' },
    strike: { bg: 'bg-strike/15', ink: 'pro-down' },
    inplay: { bg: 'bg-inplay/15', ink: 'accent-ink' },
    hbp: { bg: 'bg-hbp/15', ink: 'pro-warn' }
};
// El último pitcheo va sólido: tinta oscura sobre los colores claros (bola, golpeado y, en oscuro, todos); sobre el
// rojo y el azul del tema claro va el blanco de la tarjeta (en oscuro esa misma variable es casi negra)
const SOLID: Record<Pitch['r'], { bg: string; ink: string }> = {
    ball: { bg: 'bg-ball', ink: '#14151a' },
    strike: { bg: 'bg-strike', ink: 'rgb(var(--surface))' },
    inplay: { bg: 'bg-inplay', ink: 'rgb(var(--surface))' },
    hbp: { bg: 'bg-hbp', ink: '#14151a' }
};

// Burbuja de un pitcheo (como la cronología del Lite): «2 · Bola · Cambio 85.2»; el último va sólido.
// Si no cabe en una línea se parte (no se corta el tipo de pitcheo).
export const PitchPill: React.FC<{ pitch: Pitch; index: number; last?: boolean; challenged?: boolean }> = ({ pitch, index, last = false, challenged = false }) => {
    const { i18n } = useTranslation();
    const kind = pitch.type || pitch.typeDesc ? ` · ${pitchTypeName(pitch, i18n.language)}` : '';
    const tone = last ? SOLID[pitch.r] : BUBBLE[pitch.r];
    return (
        <span
            className={`inline-flex min-h-[30px] max-w-full items-center gap-1.5 rounded-[15px] px-3 py-1 text-[12.5px] font-bold leading-4 ${tone.bg} ${challenged ? 'ring-2 ring-[rgb(var(--pro-grad-2))]' : ''}`}
            style={{ color: last ? tone.ink : toneInk(tone.ink) }}
        >
            <span className="min-w-0">
                {pitch.n ?? index + 1} · {pitchCallName(pitch, i18n.language)}
                {kind}
            </span>
            {pitch.mph != null && <span className="shrink-0 font-condensed text-sm tabular-nums">{pitch.mph.toFixed(1)}</span>}
        </span>
    );
};

/**
 * Plegado con altura animada (grid 0fr → 1fr). Al cerrar espera la transición y desmonta el contenido,
 * así lo cerrado no queda para el lector de pantalla ni para el tabulador.
 */
export const Collapse: React.FC<{ open: boolean; children: React.ReactNode; id?: string; className?: string }> = ({ open, children, id, className = '' }) => {
    const motion = useMotion();
    const [mounted, setMounted] = useState(open);
    const [shown, setShown] = useState(open);
    const frame = useRef(0);
    useEffect(() => {
        if (!motion.animate) {
            setMounted(open);
            setShown(open);
            return;
        }
        if (open) {
            setMounted(true);
            frame.current = requestAnimationFrame(() => (frame.current = requestAnimationFrame(() => setShown(true))));
            return () => cancelAnimationFrame(frame.current);
        }
        setShown(false);
        const timer = window.setTimeout(() => setMounted(false), MOTION_MS.flip);
        return () => window.clearTimeout(timer);
    }, [open, motion.animate]);
    if (!mounted) return null;
    return (
        <div
            id={id}
            className={`grid ${className}`}
            style={{
                gridTemplateRows: shown ? '1fr' : '0fr',
                opacity: shown ? 1 : 0,
                transition: motion.animate ? `grid-template-rows ${MOTION_MS.flip}ms ${MOTION_EASE}, opacity ${MOTION_MS.flip}ms ease` : 'none'
            }}
        >
            <div className="min-h-0 overflow-hidden">{children}</div>
        </div>
    );
};

/** Primer antepasado que se desplaza (la hoja), o null si es la página */
const scrollParent = (node: HTMLElement | null): HTMLElement | null => {
    for (let parent = node?.parentElement ?? null; parent && parent !== document.body; parent = parent.parentElement) {
        const overflow = window.getComputedStyle(parent).overflowY;
        if (overflow === 'auto' || overflow === 'scroll') return parent;
    }
    return null;
};

/**
 * El encabezado pegajoso ya está pegado arriba (para ponerle sombra). Pegado = el navegador lo corrió hacia abajo de
 * donde iría (el tope de su sección ya pasó). Se mide en cada desplazamiento (uno por cuadro), así también cuenta
 * cuando la hoja salta de golpe (scrollIntoView, desplazamiento rápido, animaciones apagadas).
 */
export const useStuck = <T extends HTMLElement>(enabled: boolean) => {
    const ref = useRef<T>(null);
    const [stuck, setStuck] = useState(false);
    useEffect(() => {
        const node = ref.current;
        const parent = node?.parentElement;
        if (!enabled || !node || !parent) return;
        const root: HTMLElement | Window = scrollParent(node) ?? window;
        let frame = 0;
        const measure = () => {
            frame = 0;
            setStuck(node.getBoundingClientRect().top - parent.getBoundingClientRect().top > 0.5);
        };
        const schedule = () => {
            if (!frame) frame = requestAnimationFrame(measure);
        };
        measure();
        root.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', schedule);
        return () => {
            cancelAnimationFrame(frame);
            root.removeEventListener('scroll', schedule);
            window.removeEventListener('resize', schedule);
        };
    }, [enabled]);
    return [ref, stuck] as const;
};
