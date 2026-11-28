import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { Easing, useSharedValue, withTiming } from 'react-native-reanimated';
import { useIsFocused } from 'expo-router';

// Montar y desmontar una capa a pantalla completa del juego (lluvia, tormenta, niebla, apagón) con fundido, como
// useOverlayMount de la web. Solo corre con la pantalla a la vista y la app abierta: fuera de la pantalla o en segundo
// plano se desvanece y se desmonta (al volver, entra otra vez).

/** La app está a la vista (no en segundo plano) */
export const useAppActive = () => {
    const [active, setActive] = useState(AppState.currentState !== 'background');
    useEffect(() => {
        const subscription = AppState.addEventListener('change', (status) => setActive(status !== 'background'));
        return () => subscription?.remove();
    }, []);
    return active;
};

/**
 * `active`: la capa toca. Devuelve si está montada, la opacidad del fundido (shared value, 0 → 1 al entrar) y si se
 * mueve (mientras se desvanece sigue andando si la pantalla está a la vista; en segundo plano ya no se ve: se detiene).
 */
export const useOverlayMount = (active: boolean, fadeMs = 600) => {
    const focused = useIsFocused();
    const appActive = useAppActive();
    const running = active && focused && appActive;
    const [mounted, setMounted] = useState(running);
    const opacity = useSharedValue(0);
    // Montarla en cuanto toca (el patrón de React para ajustar estado con las props)
    if (running && !mounted) setMounted(true);

    useEffect(() => {
        if (running) {
            opacity.set(withTiming(1, { duration: fadeMs, easing: Easing.out(Easing.quad) }));
            return;
        }
        opacity.set(withTiming(0, { duration: fadeMs, easing: Easing.in(Easing.quad) }));
        const timer = setTimeout(() => setMounted(false), fadeMs + 50);
        return () => clearTimeout(timer);
    }, [running, opacity, fadeMs]);

    return { mounted, opacity, moving: appActive && (running || focused) };
};
