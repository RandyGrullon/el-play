import { useSyncExternalStore } from 'react';

// Quién ocupa la capa de las animaciones del PRO: el director (una animación en vivo o «Te lo perdiste», en AppShell)
// o una repetición pedida desde «Jugadas» (en la página del juego). Viven en lugares distintos del árbol, así que se
// avisan por aquí: mientras sale una en vivo no se puede pedir una repetición, y lo que llegue en vivo mientras sale
// una repetición espera en la cola del director.

export interface ProStage {
    live: boolean;
    replay: boolean;
}

let state: ProStage = { live: false, replay: false };
const listeners = new Set<() => void>();

export const setProStage = (part: keyof ProStage, on: boolean) => {
    if (state[part] === on) return;
    state = { ...state, [part]: on };
    listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

const snapshot = () => state;

export const useProStage = () => useSyncExternalStore(subscribe, snapshot, snapshot);
