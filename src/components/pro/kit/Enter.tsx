import React from 'react';
import { MOTION_MS, MOTION_STAGGER, motionStyle, useMotion } from '../../../lib/motion';
import { useChanged } from './hooks';

type EnterTag = 'div' | 'li' | 'section' | 'article' | 'span' | 'tr';

interface EnterProps extends React.HTMLAttributes<HTMLElement> {
    as?: EnterTag;
    /** Posición en la lista: entra 30 ms (o `step`) después de la anterior */
    index?: number;
    step?: number;
}

// Entrada escalonada: sube 8 px y aparece (300 ms). Sin movimiento, aparece tal cual.
export const Enter: React.FC<EnterProps> = ({ as = 'div', index = 0, step = MOTION_STAGGER.row, className = '', style, children, ...rest }) => {
    const motion = useMotion();
    return React.createElement(
        as,
        {
            ...rest,
            className: `${motion.animate ? 'pro-anim-enter' : ''} ${className}`,
            style: motion.animate ? { ...motionStyle(motion, MOTION_MS.flip, index, step), ...style } : style
        },
        children
    );
};

export type FlashTone = 'accent' | 'up' | 'down' | 'live';

const FLASH_VAR: Record<FlashTone, string> = {
    accent: 'var(--accent)',
    up: 'var(--pro-up)',
    down: 'var(--pro-down)',
    live: 'var(--live)'
};

interface FlashProps {
    /** El dato que se vigila: cuando cambia, el fondo destella una vez (900 ms) */
    value: unknown;
    tone?: FlashTone;
    as?: 'span' | 'div' | 'td';
    className?: string;
    children: React.ReactNode;
}

// Resaltado del dato que cambió (marcador, puntos, puesto). No destella al montarse, solo al cambiar.
export const Flash: React.FC<FlashProps> = ({ value, tone = 'accent', as = 'span', className = '', children }) => {
    const motion = useMotion();
    const changes = useChanged(value);
    return React.createElement(
        as,
        {
            key: changes,
            className: `rounded-md ${changes > 0 && motion.animate ? 'pro-anim-flash' : ''} ${className}`,
            style: { ['--pro-flash' as string]: FLASH_VAR[tone] }
        },
        children
    );
};

interface PlusOneProps {
    /** Contador de eventos (p. ej. carreras): cada vez que sube salta el texto */
    trigger: number;
    children: React.ReactNode;
    className?: string;
}

// «+1» que salta sobre el marcador al anotar (700 ms) y se va. Posición absoluta: el padre va con `relative`.
export const PlusOne: React.FC<PlusOneProps> = ({ trigger, children, className = '' }) => {
    const motion = useMotion();
    if (!motion.animate || trigger <= 0) return null;
    return (
        <span key={trigger} aria-hidden="true" className={`pro-anim-plus-one pointer-events-none absolute ${className}`} style={motionStyle(motion, MOTION_MS.plusOne)}>
            {children}
        </span>
    );
};
