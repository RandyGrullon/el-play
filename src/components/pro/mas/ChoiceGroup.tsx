import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MOTION_EASE, useMotion } from '../../../lib/motion';

// Selector de una opción (radiogroup) con botones de 44 px y un indicador que se desliza con resorte.
// Flechas, Inicio y Fin cambian la opción. `special` pinta con el degradado PRO la opción elegida que lo pida (Cine).
// `wrapBelow`: bajo ese ancho de la pantalla las opciones pasan a dos filas (4 opciones a 320 px).

export interface Choice<T extends string> {
    value: T;
    label: React.ReactNode;
    /** Al elegirla, el indicador va con el degradado de la marca */
    special?: boolean;
}

interface ChoiceGroupProps<T extends string> {
    value: T;
    options: Choice<T>[];
    onChange: (value: T) => void;
    label: string;
    /** Con 4 opciones: dos filas en pantallas angostas */
    grid?: boolean;
    className?: string;
}

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
const SPRING = 'cubic-bezier(.3,1.35,.5,1)';

export function ChoiceGroup<T extends string>({ value, options, onChange, label, grid = false, className = '' }: ChoiceGroupProps<T>) {
    const motion = useMotion();
    const box = useRef<HTMLDivElement>(null);
    const buttons = useRef(new Map<string, HTMLButtonElement>());
    const [spot, setSpot] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
    const keys = options.map((option) => option.value).join('|');

    useIsoLayoutEffect(() => {
        const measure = () => {
            const active = buttons.current.get(value);
            if (active) setSpot({ left: active.offsetLeft, top: active.offsetTop, width: active.offsetWidth, height: active.offsetHeight });
        };
        measure();
        const node = box.current;
        if (!node || typeof window.ResizeObserver !== 'function') return;
        const observer = new ResizeObserver(measure);
        observer.observe(node);
        return () => observer.disconnect();
    }, [value, keys]);

    const move = (event: React.KeyboardEvent) => {
        const index = options.findIndex((option) => option.value === value);
        let next = -1;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % options.length;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + options.length) % options.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = options.length - 1;
        if (next < 0) return;
        event.preventDefault();
        onChange(options[next].value);
        buttons.current.get(options[next].value)?.focus();
    };

    const chosen = options.find((option) => option.value === value);
    const fill = chosen?.special ? 'bg-[image:var(--pro-gradient)]' : 'bg-ink';
    const layout = grid ? 'grid grid-cols-2 min-[370px]:grid-cols-4' : 'flex';

    return (
        <div ref={box} role="radiogroup" aria-label={label} onKeyDown={move} className={`relative gap-0.5 rounded-[22px] bg-raised p-1 ${layout} ${className}`}>
            {spot && (
                <span
                    aria-hidden="true"
                    className={`absolute rounded-full shadow-card ${fill}`}
                    style={{
                        left: spot.left,
                        top: spot.top,
                        width: spot.width,
                        height: spot.height,
                        transition: motion.animate ? `left 380ms ${SPRING}, top 380ms ${SPRING}, width 380ms ${SPRING}, background 200ms ${MOTION_EASE}` : 'none'
                    }}
                />
            )}
            {options.map((option) => {
                const active = option.value === value;
                return (
                    <button
                        key={option.value}
                        ref={(node) => {
                            if (node) buttons.current.set(option.value, node);
                            else buttons.current.delete(option.value);
                        }}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        tabIndex={active ? 0 : -1}
                        onClick={() => onChange(option.value)}
                        className={`relative z-[1] flex h-11 min-w-0 flex-1 items-center justify-center whitespace-nowrap rounded-full px-2 text-[13px] transition-colors duration-200 min-[360px]:text-sm ${
                            active ? `font-extrabold ${option.special ? 'text-white' : 'text-bg'}` : 'font-bold text-ink/75 hover:text-ink'
                        } ${active && !spot ? fill : ''}`}
                    >
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}
