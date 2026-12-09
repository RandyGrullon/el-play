import React from 'react';
import { MOTION_EASE, MOTION_MS, motionStyle, useMotion } from '../../../lib/motion';
import { useInView } from './hooks';

interface GrowBarProps {
    /** Largo de 0 a 1 */
    value: number;
    /** Color del relleno (hex de equipo o rgb(var(--token))); acento por defecto */
    color?: string;
    /** Desde dónde crece: izquierda, derecha (barras en espejo) o el centro */
    origin?: 'left' | 'right';
    /** Posición en una lista: crece 40 ms después de la anterior */
    index?: number;
    /** Pinta el carril de fondo */
    track?: boolean;
    /** Alto y forma (h-1.5 por defecto) */
    className?: string;
    /** Ya se vio (si la lista lo controla); si no, la barra mira su propia entrada en pantalla */
    seen?: boolean;
}

// Barra que crece desde 0 al entrar en pantalla (500 ms, escalonada) y se desliza al nuevo largo si cambia.
export const GrowBar: React.FC<GrowBarProps> = ({ value, color = 'rgb(var(--accent))', origin = 'left', index = 0, track = true, className = 'h-1.5', seen: seenProp }) => {
    const motion = useMotion();
    const [ref, seenSelf] = useInView<HTMLSpanElement>();
    const seen = seenProp ?? seenSelf;
    const pct = `${Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0)) * 100}%`;
    const waiting = motion.animate && !seen;
    const style: React.CSSProperties = {
        width: pct,
        background: color,
        transition: motion.animate ? `width ${MOTION_MS.bar}ms ${MOTION_EASE}` : undefined,
        transform: waiting ? 'scaleX(0)' : undefined,
        ...motionStyle(motion, MOTION_MS.bar, index),
        ['--pro-origin' as string]: origin === 'right' ? 'right center' : 'left center'
    };
    return (
        <span ref={ref} aria-hidden="true" className={`relative block overflow-hidden rounded-full ${track ? 'bg-line/10' : ''} ${className}`}>
            <span className={`absolute inset-y-0 rounded-full ${origin === 'right' ? 'right-0' : 'left-0'} ${motion.animate && seen ? 'pro-anim-grow-x' : ''}`} style={style} />
        </span>
    );
};
