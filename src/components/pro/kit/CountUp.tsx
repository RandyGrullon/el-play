import React, { useEffect, useRef, useState } from 'react';
import { MOTION_MS, useMotion } from '../../../lib/motion';
import { useInView } from './hooks';
import { decimalsOf, tween } from './tween';

interface CountUpProps {
    value: number;
    /** Cómo se escribe el número (por defecto con los decimales del valor final) */
    format?: (value: number) => string;
    /** Desde dónde cuenta la primera vez (0) */
    from?: number;
    duration?: number;
    className?: string;
}

// Número que cuenta hacia arriba al entrar en pantalla (600 ms) y del valor viejo al nuevo cuando cambia.
// El lector de pantalla oye solo el valor final.
export const CountUp: React.FC<CountUpProps> = ({ value, format, from = 0, duration = MOTION_MS.count, className = '' }) => {
    const motion = useMotion();
    const [ref, seen] = useInView<HTMLSpanElement>();
    const [shown, setShown] = useState(() => (motion.animate ? from : value));
    const shownRef = useRef(shown);
    shownRef.current = shown;
    const write = format ?? ((n: number) => n.toFixed(decimalsOf(value)));

    useEffect(() => {
        if (!motion.animate) {
            setShown(value);
            return;
        }
        if (!seen) return;
        const start = shownRef.current;
        if (start === value) return;
        let frame = 0;
        const began = performance.now();
        const step = (now: number) => {
            const next = tween(start, value, now - began, duration);
            setShown(next);
            if (next !== value) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
        return () => cancelAnimationFrame(frame);
    }, [value, seen, motion.animate, duration]);

    return (
        <span ref={ref} className={`tabular-nums ${className}`}>
            <span aria-hidden="true">{write(shown)}</span>
            <span className="sr-only">{write(value)}</span>
        </span>
    );
};
