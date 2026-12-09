// Movimiento del modo PRO: si animar y cuánto, según «Animaciones» (Más) y «reducir movimiento» del sistema.
// Con «Apagadas» o con reducir movimiento cada pieza muestra su estado final (como mucho un fundido de 150 ms).
import { useMemo, useSyncExternalStore, type CSSProperties } from 'react';
import { usePreferences } from '../store/preferences';

/** Duraciones de referencia del diseño PRO (ms) */
export const MOTION_MS = {
    /** Salida al tocar y fundido que queda sin movimiento */
    fade: 150,
    /** Cambio de pestaña y segmentado */
    tab: 200,
    /** Filas que se reordenan (FLIP) y tarjetas que entran */
    flip: 300,
    /** Marcador tipo odómetro */
    odometer: 400,
    /** Hojas con resorte */
    sheet: 450,
    /** Barras que crecen */
    bar: 500,
    /** Cifras que cuentan */
    count: 600,
    /** «+1» del marcador */
    plusOne: 700,
    /** Líneas que se dibujan */
    line: 900
} as const;

/** Pausa entre elementos de una entrada escalonada (ms) */
export const MOTION_STAGGER = { row: 30, list: 35, bar: 40 } as const;

/** Curva de salida suave (la misma de las animaciones de la app) */
export const MOTION_EASE = 'cubic-bezier(.2,.8,.2,1)';

// En listas largas la fila 40 no espera más de medio segundo
const MAX_STAGGERED = 12;

export type MotionReason = 'reduced' | 'off' | null;

export interface Motion {
    /** true: las piezas se mueven (cuentan, crecen, se dibujan, se deslizan) */
    animate: boolean;
    /** Por qué no se anima: «reducir movimiento» del sistema o «Animaciones: Apagadas» */
    reason: MotionReason;
    /** La preferencia tal cual: all, smart u off (y «cine» si algún día existe) */
    mode: string;
    /** Duración de una pieza de interfaz: la de referencia si anima; 0 si no */
    ms: (reference: number) => number;
    /** Retraso de la pieza `index` en una entrada escalonada (0 si no anima) */
    delay: (index: number, step?: number) => number;
    /** Duración de una jugada (2–3,5 s): «cine» la alarga un 30 % */
    playMs: (reference: number) => number;
}

/** Regla pura (se prueba sin React): qué hacer con este modo y esta preferencia del sistema */
export const motionFor = (mode: string, reduced: boolean): Motion => {
    const reason: MotionReason = reduced ? 'reduced' : mode === 'off' ? 'off' : null;
    const animate = reason === null;
    const playScale = mode === 'cine' ? 1.3 : 1;
    return {
        animate,
        reason,
        mode,
        ms: (reference) => (animate ? reference : 0),
        delay: (index, step = MOTION_STAGGER.bar) => (animate ? Math.min(Math.max(Math.floor(index), 0), MAX_STAGGERED) * step : 0),
        playMs: (reference) => (animate ? Math.round(reference * playScale) : 0)
    };
};

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
const reducedList = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(REDUCED_QUERY) : null);
const subscribeReduced = (callback: () => void) => {
    const list = reducedList();
    if (!list) return () => undefined;
    list.addEventListener?.('change', callback);
    return () => list.removeEventListener?.('change', callback);
};

/** «Reducir movimiento» del sistema, al día si se cambia con la app abierta */
export const useReducedMotion = () =>
    useSyncExternalStore(
        subscribeReduced,
        () => reducedList()?.matches ?? false,
        () => false
    );

// Fuera del proveedor de preferencias (pruebas, imágenes para compartir) se anima como en «smart»
const useAnimationMode = (): string => {
    try {
        return usePreferences().animationMode;
    } catch {
        return 'smart';
    }
};

/** Cuánto animar en el modo PRO. Toda pieza animada del kit lo respeta. */
export const useMotion = (): Motion => {
    const mode = useAnimationMode();
    const reduced = useReducedMotion();
    return useMemo(() => motionFor(mode, reduced), [mode, reduced]);
};

/** Variables CSS de las clases pro-anim-* (styles.css): duración y retraso escalonado */
export const motionStyle = (motion: Motion, reference: number, index = 0, step?: number): CSSProperties =>
    ({ '--pro-d': `${motion.ms(reference)}ms`, '--pro-delay': `${motion.delay(index, step)}ms` }) as CSSProperties;
