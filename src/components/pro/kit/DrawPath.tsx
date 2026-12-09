import React from 'react';
import { MOTION_MS, motionStyle, useMotion } from '../../../lib/motion';

interface DrawPathProps extends React.SVGProps<SVGPathElement> {
    d: string;
    /** La gráfica ya entró en pantalla: empieza a dibujarse (900 ms) */
    seen: boolean;
    /** Para escalonar varias líneas (40 ms cada una) */
    index?: number;
    duration?: number;
}

// Línea que se dibuja de izquierda a derecha (stroke-dashoffset con pathLength 1). Sin movimiento sale entera.
// No sirve para líneas punteadas: el trazo animado usa su propio stroke-dasharray.
export const DrawPath: React.FC<DrawPathProps> = ({ d, seen, index = 0, duration = MOTION_MS.line, className = '', style, ...rest }) => {
    const motion = useMotion();
    const waiting = motion.animate && !seen;
    return (
        <path
            {...rest}
            d={d}
            pathLength={1}
            className={`${motion.animate && seen ? 'pro-anim-draw' : ''} ${className}`}
            style={{ ...(motion.animate ? motionStyle(motion, duration, index) : null), ...(waiting ? { strokeDasharray: '0 1' } : null), ...style }}
        />
    );
};
