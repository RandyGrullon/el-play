import React, { useEffect, useRef } from 'react';
import { useMotion } from '../../kit';

// Confeti del campeonato con los colores del campeón: va por tiempo (cada pieza se mueve según los milisegundos
// que pasaron, no por cuadros), dura 3,5 s y no sale con «menos movimiento» ni con las animaciones apagadas.

const DURATION = 3500;
const PIECES = 120;

export const Confetti: React.FC<{ colors: string[]; storageKey: string }> = ({ colors, storageKey }) => {
    const motion = useMotion();
    const ref = useRef<HTMLCanvasElement>(null);
    const palette = useRef(colors);
    palette.current = colors;

    useEffect(() => {
        const canvas = ref.current;
        if (!motion.animate || !canvas) return;
        // Una vez por juego en esta sesión (se marca al pintar el primer cuadro)
        try {
            if (sessionStorage.getItem(storageKey)) return;
        } catch {
            /* sin almacenamiento: sale cada vez */
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const ratio = Math.min(2, window.devicePixelRatio || 1);
        const width = window.innerWidth;
        const height = window.innerHeight;
        canvas.width = width * ratio;
        canvas.height = height * ratio;
        ctx.scale(ratio, ratio);
        // Posición y velocidad iniciales de cada pieza (px y px/s); caen con gravedad y giran
        const pieces = Array.from({ length: PIECES }, (_, index) => ({
            x: Math.random() * width,
            y: -20 - Math.random() * height * 0.4,
            vx: (Math.random() - 0.5) * 120,
            vy: 120 + Math.random() * 220,
            spin: (Math.random() - 0.5) * 12,
            size: 6 + Math.random() * 6,
            color: palette.current[index % palette.current.length]
        }));
        const start = performance.now();
        let frame = 0;
        let first = true;
        const draw = (now: number) => {
            if (first) {
                first = false;
                try {
                    sessionStorage.setItem(storageKey, '1');
                } catch {
                    /* sin almacenamiento */
                }
            }
            const t = (now - start) / 1000;
            ctx.clearRect(0, 0, width, height);
            const fade = Math.max(0, 1 - Math.max(0, now - start - (DURATION - 800)) / 800);
            ctx.globalAlpha = fade;
            for (const piece of pieces) {
                const x = piece.x + piece.vx * t + Math.sin(t * 3 + piece.size) * 12;
                const y = piece.y + piece.vy * t + 160 * t * t;
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(piece.spin * t);
                ctx.fillStyle = piece.color;
                ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
                ctx.restore();
            }
            if (now - start < DURATION) frame = requestAnimationFrame(draw);
            else ctx.clearRect(0, 0, width, height);
        };
        frame = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(frame);
    }, [motion.animate, storageKey]);

    if (!motion.animate) return null;
    return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 h-full w-full" />;
};
