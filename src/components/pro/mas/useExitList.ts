// Lista con salida animada: lo que se quita se queda un momento en su lugar (marcado `leaving`) para colapsarse
// con altura animada, y después se va. Sin movimiento, se va al instante.
import { useEffect, useRef, useState } from 'react';

export interface ExitItem<T> {
    item: T;
    key: string;
    leaving: boolean;
}

export const useExitList = <T>(items: T[], keyOf: (item: T) => string, ms: number, animate: boolean): ExitItem<T>[] => {
    const previous = useRef<T[]>(items);
    const [leaving, setLeaving] = useState<{ item: T; key: string; index: number }[]>([]);
    const timers = useRef<number[]>([]);
    // Solo cuando cambia qué hay en la lista (la lista llega nueva en cada render)
    const keys = items.map(keyOf).join('|');

    useEffect(() => {
        const now = new Set(items.map(keyOf));
        const gone = previous.current.map((item, index) => ({ item, key: keyOf(item), index })).filter((entry) => !now.has(entry.key));
        previous.current = items;
        // Si vuelve a la lista mientras se iba, deja de irse
        setLeaving((list) => (list.some((entry) => now.has(entry.key)) ? list.filter((entry) => !now.has(entry.key)) : list));
        if (!gone.length || !animate) return;
        setLeaving((list) => [...list.filter((entry) => !gone.some((item) => item.key === entry.key)), ...gone]);
        const timer = window.setTimeout(() => setLeaving((list) => list.filter((entry) => !gone.some((item) => item.key === entry.key))), ms);
        timers.current.push(timer);
    }, [keys]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);

    const merged: ExitItem<T>[] = items.map((item) => ({ item, key: keyOf(item), leaving: false }));
    for (const entry of [...leaving].sort((a, b) => a.index - b.index)) {
        merged.splice(Math.min(entry.index, merged.length), 0, { item: entry.item, key: entry.key, leaving: true });
    }
    return merged;
};
