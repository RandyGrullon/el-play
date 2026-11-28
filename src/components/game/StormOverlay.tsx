import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useOverlayMount } from './useOverlayMount';

// Juego detenido por tormenta eléctrica: cielo cargado arriba y relámpagos al azar (cuándo, dónde caen, cuántos
// destellos y sus ramas se deciden en vivo: nunca se repite igual). Va junto con la lluvia. No se toca
// (pointer-events: none). Estilos: .storm en styles.css.

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Un rayo quebrado de arriba hacia abajo, con alguna rama; en px de la pantalla */
export const boltPath = (width: number, height: number) => {
    let x = width * between(0.12, 0.88);
    let y = 0;
    const end = height * between(0.42, 0.75);
    const main = [`M${x.toFixed(0)} 0`];
    const branches: string[] = [];
    while (y < end) {
        y += between(16, 46);
        x += between(-34, 34);
        main.push(`L${x.toFixed(0)} ${y.toFixed(0)}`);
        if (Math.random() < 0.2) {
            const dir = Math.random() < 0.5 ? -1 : 1;
            let bx = x;
            let by = y;
            const branch = [`M${bx.toFixed(0)} ${by.toFixed(0)}`];
            const steps = 2 + Math.floor(Math.random() * 4);
            for (let index = 0; index < steps; index++) {
                by += between(12, 30);
                bx += dir * between(8, 30);
                branch.push(`L${bx.toFixed(0)} ${by.toFixed(0)}`);
            }
            branches.push(branch.join(' '));
        }
    }
    return [main.join(' '), ...branches].join(' ');
};

const useLightning = (root: React.RefObject<HTMLDivElement | null>, on: boolean) => {
    useEffect(() => {
        const node = root.current;
        if (!on || !node) return;
        const flash = node.querySelector<HTMLElement>('.storm-flash');
        const svg = node.querySelector<SVGSVGElement>('.storm-bolt');
        const path = svg?.querySelector('path');
        if (!flash || !svg || !path) return;
        const timers: number[] = [];
        const at = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));
        const set = (element: HTMLElement | SVGElement, opacity: number, fade = 0) => {
            element.style.transition = fade ? `opacity ${fade}ms ease-out` : 'none';
            element.style.opacity = opacity.toFixed(2);
        };

        const strike = () => {
            const width = window.innerWidth;
            const height = window.innerHeight;
            svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
            path.setAttribute('d', boltPath(width, height));
            // Uno a tres destellos seguidos, cada uno con su fuerza
            const pulses = 1 + Math.floor(Math.random() * 3);
            let t = 0;
            for (let index = 0; index < pulses; index++) {
                const peak = between(0.4, 0.85);
                const last = index === pulses - 1;
                at(t, () => {
                    set(flash, peak);
                    set(svg, 1);
                });
                t += between(45, 110);
                at(t, () => {
                    set(flash, between(0.04, 0.18));
                    set(svg, last ? 0.7 : 0.25);
                });
                t += between(50, 150);
            }
            at(t, () => {
                set(flash, 0, 550);
                set(svg, 0, 380);
            });
            // El próximo: a veces enseguida (un doble), casi siempre entre 2 y 9 s
            at(t + (Math.random() < 0.18 ? between(500, 1200) : between(2000, 9000)), strike);
        };
        at(between(700, 1600), strike);
        return () => timers.forEach((timer) => window.clearTimeout(timer));
    }, [root, on]);
};

export const StormOverlay: React.FC<{ active: boolean }> = ({ active }) => {
    const { mounted, visible } = useOverlayMount(active);
    const root = useRef<HTMLDivElement>(null);
    useLightning(root, mounted);
    if (!mounted) return null;
    return createPortal(
        <div ref={root} className="storm" style={{ opacity: visible ? 1 : 0 }} aria-hidden="true" data-testid="storm-overlay">
            <div className="storm-sky" />
            <div className="storm-clouds" />
            <div className="storm-flash" />
            <svg className="storm-bolt" preserveAspectRatio="none">
                <path d="" />
            </svg>
        </div>,
        document.body
    );
};
