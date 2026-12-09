import React from 'react';
import { useTranslation } from 'react-i18next';
import { MOTION_MS, motionStyle, useMotion } from '../../../lib/motion';
import { useInView } from './hooks';

export type GameResult = 'W' | 'L';

interface FormDotsProps {
    /** Resultados del más reciente al más viejo */
    results: GameResult[];
    /** Casillas en total (10): las que faltan salen punteadas, «por jugar» */
    slots?: number;
    /** dots: puntos; letters: casillas con G/P (W/L en inglés) */
    variant?: 'dots' | 'letters';
    /** Texto para el lector de pantalla (si no: «Últimos 10: 1 ganado y 0 perdidos») */
    label?: string;
    className?: string;
}

// Puntos de los últimos 10 (G/P): verde ganado, rojo perdido, punteado lo que falta por jugar. Entran en cascada.
export const FormDots: React.FC<FormDotsProps> = ({ results, slots = 10, variant = 'dots', label, className = '' }) => {
    const { t } = useTranslation();
    const motion = useMotion();
    const [ref, seen] = useInView<HTMLSpanElement>();
    const shown = results.slice(0, slots);
    const wins = shown.filter((result) => result === 'W').length;
    const aria = label ?? t('pro.kit.form.aria', { count: slots, wins, losses: shown.length - wins });
    const empty = Math.max(0, slots - shown.length);
    const anim = (index: number) => ({
        className: motion.animate && seen ? 'pro-anim-pop' : '',
        style: { ...motionStyle(motion, MOTION_MS.flip, index, 30), opacity: motion.animate && !seen ? 0 : undefined }
    });

    return (
        <span ref={ref} role="img" aria-label={aria} className={`inline-flex items-center ${variant === 'letters' ? 'gap-1' : 'gap-[3px]'} ${className}`}>
            {shown.map((result, index) => {
                const win = result === 'W';
                const { className: a, style } = anim(index);
                return variant === 'letters' ? (
                    <span key={index} className={`flex h-[18px] w-[18px] items-center justify-center rounded-md text-[10px] font-extrabold ${win ? 'bg-[rgb(var(--pro-up)/0.15)] text-[rgb(var(--pro-up))]' : 'bg-[rgb(var(--pro-down)/0.15)] text-[rgb(var(--pro-down))]'} ${a}`} style={style}>
                        {win ? t('pro.kit.form.win') : t('pro.kit.form.loss')}
                    </span>
                ) : (
                    <span key={index} className={`h-2 w-2 rounded-full ${win ? 'bg-ball' : 'bg-strike'} ${a}`} style={style} />
                );
            })}
            {Array.from({ length: empty }, (_, index) => (
                <span key={`e${index}`} className={variant === 'letters' ? 'h-[18px] w-[18px] rounded-md border border-dashed border-line/25' : 'h-2 w-2 rounded-full border border-dashed border-line/30'} />
            ))}
        </span>
    );
};
