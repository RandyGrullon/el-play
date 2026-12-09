// Estado del permiso de avisos del navegador, al día: se vuelve a leer al volver a la app, cuando el navegador
// avisa que cambió (Permissions API) y con «Revisar permiso».
import { useEffect, useSyncExternalStore } from 'react';
import { isIOS, isStandalone } from '../../../lib/install';

/** granted / denied / default del navegador; needs-install en iPhone sin instalar; unsupported sin avisos */
export type PermissionState = 'granted' | 'denied' | 'default' | 'needs-install' | 'unsupported';

export const readPermission = (): PermissionState => {
    if (typeof window === 'undefined') return 'unsupported';
    if (!('Notification' in window)) return isIOS() && !isStandalone() ? 'needs-install' : 'unsupported';
    return Notification.permission;
};

const listeners = new Set<() => void>();
let current: PermissionState = readPermission();
const refresh = () => {
    const next = readPermission();
    if (next === current) return;
    current = next;
    listeners.forEach((listener) => listener());
};

/** Vuelve a preguntar al navegador (devuelve lo que dice ahora) */
export const recheckPermission = () => {
    refresh();
    return current;
};

/** Pide el permiso (solo si todavía no se ha decidido) */
export const askPermission = async (): Promise<PermissionState> => {
    if (readPermission() === 'default') await Notification.requestPermission().catch(() => undefined);
    return recheckPermission();
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const useNotificationPermission = () => {
    useEffect(() => {
        const onVisible = () => document.visibilityState === 'visible' && refresh();
        document.addEventListener('visibilitychange', onVisible);
        let status: PermissionStatus | null = null;
        navigator.permissions
            ?.query({ name: 'notifications' as PermissionName })
            .then((result) => {
                status = result;
                result.onchange = refresh;
            })
            .catch(() => undefined);
        return () => {
            document.removeEventListener('visibilitychange', onVisible);
            if (status) status.onchange = null;
        };
    }, []);
    return useSyncExternalStore(subscribe, () => current, () => 'unsupported' as PermissionState);
};
