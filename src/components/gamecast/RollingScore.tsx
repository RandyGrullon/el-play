import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { usePreferences } from '../../store/preferences';

// Marcador de estadio: cuando cambian las carreras, el número viejo sube y se va y el nuevo entra desde abajo con un
// rebote, y la mitad del equipo destella. Solo cuando cambia de verdad en el mismo juego: no al abrirlo ni al pasar a
// otro juego (cambia el equipo). Sin animaciones (preferencia o sistema) queda el número quieto.

const ROLL_MS = 650;

/** Sube cada vez que el valor cambia (mismo equipo); 0 al empezar o si cambió el equipo */
const useChange = (value: number, teamId: number) => {
    const last = useRef({ value, teamId });
    const [change, setChange] = useState({ count: 0, from: value, up: true });
    useEffect(() => {
        const before = last.current;
        last.current = { value, teamId };
        if (before.teamId !== teamId || before.value === value) return;
        setChange((current) => ({ count: current.count + 1, from: before.value, up: value > before.value }));
    }, [value, teamId]);
    return change;
};

const useAnimate = () => {
    const reduced = useReducedMotion();
    const { playAnimations } = usePreferences();
    return playAnimations && !reduced;
};

export const RollingScore: React.FC<{ value: number; teamId: number; className?: string }> = ({ value, teamId, className = '' }) => {
    const animate = useAnimate();
    const change = useChange(value, teamId);
    const [rolling, setRolling] = useState(false);
    useEffect(() => {
        if (!change.count || !animate) return;
        setRolling(true);
        const timer = window.setTimeout(() => setRolling(false), ROLL_MS + 50);
        return () => window.clearTimeout(timer);
    }, [change.count, animate]);

    if (!rolling) return <span className={className}>{value}</span>;
    return (
        <span className={`score-roll ${className}`} aria-label={String(value)}>
            <span key={`out-${change.count}`} className={change.up ? 'score-roll-out' : 'score-roll-out-down'} aria-hidden="true">
                {change.from}
            </span>
            <span key={`in-${change.count}`} className={change.up ? 'score-roll-in' : 'score-roll-in-down'} aria-hidden="true">
                {value}
            </span>
        </span>
    );
};

/** Destello sobre la mitad del equipo cuando anota (solo si subió) */
export const ScoreFlash: React.FC<{ value: number; teamId: number }> = ({ value, teamId }) => {
    const animate = useAnimate();
    const change = useChange(value, teamId);
    if (!animate || !change.count || !change.up) return null;
    return <span key={change.count} className="score-flash" aria-hidden="true" />;
};
