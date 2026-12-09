// Ganchos del kit PRO: ver si algo entró en pantalla, medir el ancho de una gráfica, reloj y cambios de un dato.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

// En el navegador el efecto de diseño evita el parpadeo; en pruebas sin DOM no avisa
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/** El elemento entró en pantalla (una vez, salvo `once: false`). Sin IntersectionObserver se da por visto. */
export const useInView = <T extends Element>(options: { once?: boolean; rootMargin?: string } = {}): [(node: T | null) => void, boolean] => {
    const { once = true, rootMargin = '0px 0px -10% 0px' } = options;
    const [node, setNode] = useState<T | null>(null);
    const [seen, setSeen] = useState(() => typeof window === 'undefined' || typeof window.IntersectionObserver !== 'function');

    useEffect(() => {
        if (!node || typeof window.IntersectionObserver !== 'function') return;
        if (once && seen) return;
        const observer = new IntersectionObserver(
            (entries) => {
                const visible = entries.some((entry) => entry.isIntersecting);
                if (visible) {
                    setSeen(true);
                    if (once) observer.disconnect();
                } else if (!once) setSeen(false);
            },
            { rootMargin }
        );
        observer.observe(node);
        return () => observer.disconnect();
    }, [node, once, rootMargin, seen]);

    return [setNode, seen];
};

/** Ancho en píxeles de un contenedor, al día si cambia (rotar el teléfono). `fallback` antes de medir. */
export const useElementWidth = <T extends HTMLElement>(fallback = 320): [(node: T | null) => void, number] => {
    const [node, setNode] = useState<T | null>(null);
    const [width, setWidth] = useState(fallback);

    useIsoLayoutEffect(() => {
        if (!node) return;
        const measure = () => {
            const next = Math.round(node.clientWidth);
            if (next > 0) setWidth(next);
        };
        measure();
        if (typeof window.ResizeObserver !== 'function') return;
        const observer = new ResizeObserver(measure);
        observer.observe(node);
        return () => observer.disconnect();
    }, [node]);

    return [setNode, width];
};

/** Lo que necesita una gráfica: su ancho y si ya se vio (para dibujarse al entrar) */
export const useChartBox = <T extends HTMLElement>(fallback = 320): [(node: T | null) => void, { width: number; seen: boolean }] => {
    const [measureRef, width] = useElementWidth<T>(fallback);
    const [viewRef, seen] = useInView<T>();
    const ref = useCallback(
        (node: T | null) => {
            measureRef(node);
            viewRef(node);
        },
        [measureRef, viewRef]
    );
    return [ref, { width, seen }];
};

/** La hora actual, al día cada `interval` ms (para «hace 7 s» y cuentas regresivas). null pausa el reloj. */
export const useNow = (interval: number | null = 1000) => {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (interval === null) return;
        setNow(Date.now());
        const id = window.setInterval(() => setNow(Date.now()), interval);
        return () => window.clearInterval(id);
    }, [interval]);
    return now;
};

/**
 * Cuántas veces cambió `value` desde que se montó (0 al principio). Sirve de `key` para repetir
 * una animación de resaltado cada vez que llega un dato nuevo.
 */
export const useChanged = (value: unknown) => {
    const previous = useRef(value);
    const [count, setCount] = useState(0);
    useEffect(() => {
        if (Object.is(previous.current, value)) return;
        previous.current = value;
        setCount((current) => current + 1);
    }, [value]);
    return count;
};

/** Dirección del último cambio de un número: 1 subió, −1 bajó, 0 igual (para flechas y destellos verde/rojo) */
export const useTrend = (value: number | null | undefined) => {
    const previous = useRef(value);
    const [trend, setTrend] = useState<1 | -1 | 0>(0);
    useEffect(() => {
        const before = previous.current;
        previous.current = value;
        if (before === null || before === undefined || value === null || value === undefined || before === value) return;
        setTrend(value > before ? 1 : -1);
    }, [value]);
    return trend;
};
