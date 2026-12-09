// Reordenar con FLIP: al cambiar el orden de una lista, cada fila se desliza de su lugar viejo al nuevo (300 ms).
import { useCallback, useLayoutEffect, useRef } from 'react';
import { MOTION_EASE, MOTION_MS, useMotion } from '../../../lib/motion';

type Key = string | number;

/**
 * Uso:
 *   const flip = useFlip(rows.map((row) => row.id).join());
 *   rows.map((row) => <tr key={row.id} ref={flip(row.id)}>…)
 * `order` es cualquier texto que cambie cuando cambia el orden (las claves unidas basta).
 */
export const useFlip = <T extends HTMLElement = HTMLElement>(order: string) => {
    const motion = useMotion();
    const nodes = useRef(new Map<Key, T>());
    const refs = useRef(new Map<Key, (node: T | null) => void>());
    const places = useRef(new Map<Key, { left: number; top: number }>());

    useLayoutEffect(() => {
        const scrollX = window.scrollX || 0;
        const scrollY = window.scrollY || 0;
        const next = new Map<Key, { left: number; top: number }>();
        nodes.current.forEach((node, key) => {
            const rect = node.getBoundingClientRect();
            next.set(key, { left: rect.left + scrollX, top: rect.top + scrollY });
        });
        if (motion.animate) {
            nodes.current.forEach((node, key) => {
                const before = places.current.get(key);
                const after = next.get(key);
                if (!before || !after || typeof node.animate !== 'function') return;
                const dx = before.left - after.left;
                const dy = before.top - after.top;
                if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
                node.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: MOTION_MS.flip, easing: MOTION_EASE });
            });
        }
        places.current = next;
        // Solo cuando cambia el orden: medir en cada render costaría sin necesidad
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [order]);

    return useCallback((key: Key) => {
        let ref = refs.current.get(key);
        if (!ref) {
            ref = (node: T | null) => {
                if (node) nodes.current.set(key, node);
                else nodes.current.delete(key);
            };
            refs.current.set(key, ref);
        }
        return ref;
    }, []);
};
