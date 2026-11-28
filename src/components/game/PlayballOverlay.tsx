import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { LightTower } from './BlackoutOverlay';

// Empezó el juego: la app se oscurece, bajan las luces del play, los focos prenden uno a uno en orden al azar (cada uno
// con su chispazo), estalla la luz y sale «¡Playball!». Dura ~4 s y se va sola. Estilos: .playball en styles.css.

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Cuándo pasa cada cosa (ms desde que aparece) */
export const PLAYBALL_TIMES = { lightsFrom: 1000, lightsTo: 1950, burst: 2100, leave: 3800, done: 4400 };

export const PlayballOverlay: React.FC<{ away: string; home: string; onDone: () => void }> = ({ away, home, onDone }) => {
    const { t } = useTranslation();
    const root = useRef<HTMLDivElement>(null);
    const done = useRef(onDone);
    done.current = onDone;

    useEffect(() => {
        const node = root.current;
        if (!node) return;
        const timers: number[] = [];
        const at = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));
        const bulbs = Array.from(node.querySelectorAll<SVGElement>('[data-bulb]')).sort(() => Math.random() - 0.5);
        const span = PLAYBALL_TIMES.lightsTo - PLAYBALL_TIMES.lightsFrom;
        bulbs.forEach((bulb, index) => {
            // Cada foco prende a su tiempo, con un chispazo antes de quedarse
            const start = PLAYBALL_TIMES.lightsFrom + (span / bulbs.length) * index + between(-60, 60);
            at(start, () => bulb.setAttribute('opacity', between(0.5, 0.9).toFixed(2)));
            at(start + between(50, 90), () => bulb.setAttribute('opacity', '0.1'));
            at(start + between(120, 200), () => bulb.setAttribute('opacity', '1'));
        });
        at(PLAYBALL_TIMES.burst, () => node.classList.add('playball-on'));
        at(PLAYBALL_TIMES.leave, () => node.classList.add('playball-leave'));
        at(PLAYBALL_TIMES.done, () => done.current());
        return () => timers.forEach((timer) => window.clearTimeout(timer));
    }, []);

    return createPortal(
        <div ref={root} className="playball" aria-hidden="true" data-testid="playball-overlay">
            <div className="playball-dark" />
            <div className="playball-flash" />
            <div className="blackout-drop">
                <div className="blackout-sway">
                    <LightTower />
                </div>
            </div>
            <div className="playball-text">
                <span className="playball-word">{t('lights.playball')}</span>
                <span className="playball-teams">
                    {away} · {home}
                </span>
            </div>
        </div>,
        document.body
    );
};
