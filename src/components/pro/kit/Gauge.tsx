import React from 'react';
import { MOTION_MS, motionStyle, useMotion } from '../../../lib/motion';
import { useInView } from './hooks';
import { arcPath } from './paths';

interface GaugeProps {
    value: number;
    max: number;
    /** «43 pitcheos de 100», «Game Score 70» */
    label: string;
    /** Diámetro en px (56) */
    size?: number;
    /** Grosor del arco (6) */
    thickness?: number;
    /** Color del arco: hex de equipo o 'rgb(var(--accent))' */
    color?: string;
    /** Grados del arco: 360 anillo completo (empieza arriba); 270 medidor abierto abajo */
    sweep?: number;
    /** Lo de adentro (la cifra en Barlow, un logo) */
    children?: React.ReactNode;
    className?: string;
}

// Arco o medidor circular: pitcheos del lanzador, Game Score, % de victorias en el anillo del logo.
// Se llena al entrar en pantalla (600 ms).
export const Gauge: React.FC<GaugeProps> = ({ value, max, label, size = 56, thickness = 6, color = 'rgb(var(--accent))', sweep = 360, children, className = '' }) => {
    const motion = useMotion();
    const [ref, seen] = useInView<HTMLDivElement>();
    const share = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
    const r = (size - thickness) / 2;
    const c = size / 2;
    // Anillo: desde las 12. Medidor abierto: desde abajo a la izquierda, por arriba, hasta abajo a la derecha
    const from = sweep >= 360 ? 0 : 180 + (360 - sweep) / 2;
    const track = arcPath(c, c, r, from, from + Math.min(sweep, 360));
    const animate = motion.animate;
    return (
        <div ref={ref} className={`relative inline-flex shrink-0 items-center justify-center ${className}`} style={{ width: size, height: size }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className="absolute inset-0">
                <path d={track} fill="none" className="stroke-line/[0.12]" strokeWidth={thickness} strokeLinecap="round" />
                {share > 0 && (
                    <path
                        d={track}
                        pathLength={1}
                        fill="none"
                        stroke={color}
                        strokeWidth={thickness}
                        strokeLinecap="round"
                        strokeDasharray={`${share} 1`}
                        className={animate && seen ? 'pro-anim-ring' : ''}
                        style={{ ...motionStyle(motion, MOTION_MS.count), ['--pro-from' as string]: share, strokeDashoffset: animate && !seen ? share : 0 }}
                    />
                )}
            </svg>
            {children && <span className="relative flex flex-col items-center justify-center text-center leading-none">{children}</span>}
        </div>
    );
};
