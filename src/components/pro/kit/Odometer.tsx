import React from 'react';
import { MOTION_MS, motionStyle, useMotion } from '../../../lib/motion';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

interface OdometerProps {
    value: number | string;
    /** Texto para el lector de pantalla (por defecto el valor) */
    label?: string;
    className?: string;
}

// Marcador tipo odómetro: cada dígito es una tira 0-9 que rueda al nuevo valor (400 ms).
// Los dígitos se alinean por la derecha para que 9 → 10 no salte. Usar con font-condensed tabular-nums.
export const Odometer: React.FC<OdometerProps> = ({ value, label, className = '' }) => {
    const motion = useMotion();
    const chars = String(value).split('');
    const style = motion.animate ? motionStyle(motion, MOTION_MS.odometer) : ({ '--pro-d': '0ms' } as React.CSSProperties);
    return (
        <span className={`inline-flex tabular-nums ${className}`}>
            <span aria-hidden="true" className="inline-flex" style={style}>
                {chars.map((char, index) => {
                    const key = chars.length - index;
                    const digit = DIGITS.indexOf(char);
                    if (digit < 0) return <span key={`c${key}`}>{char}</span>;
                    return (
                        <span key={`d${key}`} className="pro-odometer-col">
                            <span className="pro-odometer-strip" style={{ transform: `translateY(${-digit * 10}%)` }}>
                                {DIGITS.map((d) => (
                                    <span key={d}>{d}</span>
                                ))}
                            </span>
                        </span>
                    );
                })}
            </span>
            <span className="sr-only">{label ?? String(value)}</span>
        </span>
    );
};
