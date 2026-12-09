import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MOTION_EASE, MOTION_MS, useMotion } from '../../../lib/motion';

export interface SegmentedOption<T extends string> {
    value: T;
    label: React.ReactNode;
    /** Número o chip pequeño junto al texto («Jugadas 87») */
    badge?: React.ReactNode;
    /** Nombre completo si el texto visible es corto */
    ariaLabel?: string;
    disabled?: boolean;
}

export interface ProSegmentedProps<T extends string> {
    value: T;
    options: SegmentedOption<T>[];
    onChange: (value: T) => void;
    /** Nombre del grupo de pestañas */
    label: string;
    /** solid: indicador en tinta (blanco en oscuro, negro en claro); gradient: indicador con el degradado */
    variant?: 'solid' | 'gradient';
    /** Fondo del carril: raised (sobre tarjetas) o surface (sobre la página) */
    track?: 'raised' | 'surface';
    /** md: botones de 44 px; sm: 36 px (solo dentro de algo que ya da el área táctil) */
    size?: 'md' | 'sm';
    /** Los botones reparten el ancho (true) o miden su texto (false, desplazable) */
    fill?: boolean;
    /** Prefijo de ids: cada pestaña es `${idPrefix}-tab-${value}` y controla `${idPrefix}-panel` */
    idPrefix?: string;
    className?: string;
}

/** Props del panel que controla un ProSegmented con `idPrefix` */
export const segmentedPanelProps = (idPrefix: string, value: string) => ({
    id: `${idPrefix}-panel`,
    role: 'tabpanel' as const,
    'aria-labelledby': `${idPrefix}-tab-${value}`
});

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

// Control segmentado PRO: el indicador se desliza a la opción elegida (200 ms). Flechas, Inicio y Fin cambian de pestaña.
export function ProSegmented<T extends string>({ value, options, onChange, label, variant = 'solid', track = 'raised', size = 'md', fill = true, idPrefix, className = '' }: ProSegmentedProps<T>) {
    const motion = useMotion();
    const listRef = useRef<HTMLDivElement>(null);
    const buttons = useRef(new Map<string, HTMLButtonElement>());
    const [box, setBox] = useState<{ left: number; width: number } | null>(null);
    const keys = options.map((option) => option.value).join('|');

    useIsoLayoutEffect(() => {
        const list = listRef.current;
        const measure = () => {
            const active = buttons.current.get(value);
            if (active) setBox({ left: active.offsetLeft, width: active.offsetWidth });
        };
        measure();
        // La opción elegida queda a la vista si la franja se desliza
        const active = buttons.current.get(value);
        if (list && active && list.scrollWidth > list.clientWidth) {
            const target = active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2;
            list.scrollTo?.({ left: Math.max(0, target), behavior: motion.animate ? 'smooth' : 'auto' });
        }
        if (!list || typeof window.ResizeObserver !== 'function') return;
        const observer = new ResizeObserver(measure);
        observer.observe(list);
        return () => observer.disconnect();
    }, [value, keys, motion.animate]);

    const enabled = options.filter((option) => !option.disabled);
    const move = (event: React.KeyboardEvent) => {
        const index = enabled.findIndex((option) => option.value === value);
        let next = -1;
        if (event.key === 'ArrowRight') next = (index + 1) % enabled.length;
        else if (event.key === 'ArrowLeft') next = (index - 1 + enabled.length) % enabled.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = enabled.length - 1;
        if (next < 0 || !enabled[next]) return;
        event.preventDefault();
        onChange(enabled[next].value);
        buttons.current.get(enabled[next].value)?.focus();
    };

    const indicator = variant === 'gradient' ? 'bg-[image:var(--pro-gradient)]' : 'bg-ink';
    const activeText = variant === 'gradient' ? 'text-white' : 'text-bg';

    return (
        <div
            ref={listRef}
            role="tablist"
            aria-label={label}
            onKeyDown={move}
            className={`relative flex max-w-full overflow-x-auto rounded-full p-1 scrollbar-none ${track === 'surface' ? 'bg-surface' : 'bg-raised'} ${className}`}
        >
            {box && (
                <span
                    aria-hidden="true"
                    className={`absolute bottom-1 top-1 rounded-full shadow-card ${indicator}`}
                    style={{
                        left: box.left,
                        width: box.width,
                        transition: motion.animate ? `left ${MOTION_MS.tab}ms ${MOTION_EASE}, width ${MOTION_MS.tab}ms ${MOTION_EASE}` : 'none'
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
                        role="tab"
                        id={idPrefix ? `${idPrefix}-tab-${option.value}` : undefined}
                        aria-controls={idPrefix ? `${idPrefix}-panel` : undefined}
                        aria-selected={active}
                        aria-label={option.ariaLabel}
                        tabIndex={active ? 0 : -1}
                        disabled={option.disabled}
                        onClick={() => onChange(option.value)}
                        className={`relative z-[1] inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-bold transition-colors disabled:opacity-40 ${fill ? 'flex-1 px-1.5 min-[360px]:px-3' : 'px-4'} ${
                            size === 'md' ? 'h-11 text-[13px]' : 'h-9 text-xs'
                        } ${active ? activeText : 'text-ink/70 hover:text-ink'} ${active && !box ? (variant === 'gradient' ? 'bg-[image:var(--pro-gradient)]' : 'bg-ink') : ''}`}
                        style={{ transitionDuration: `${motion.ms(MOTION_MS.tab)}ms` }}
                    >
                        {option.label}
                        {option.badge}
                    </button>
                );
            })}
        </div>
    );
}
