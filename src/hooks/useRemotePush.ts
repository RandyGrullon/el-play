// Avisos con la app cerrada desde el servidor (como el Web Push de la web, lib/push.ts): el teléfono le da al servidor su
// token de Expo y qué seguir (los juegos con campana, tu equipo favorito, qué avisos y el idioma), y el cron del servidor
// (cada minuto) manda el resultado final, el juego sin hit y cada jugada aunque la app esté cerrada.
// Solo en un build de la app (no en la web ni en Expo Go), con el permiso de avisos dado y el proyecto conectado a EAS
// (extra.eas.projectId en app.json, lo pone `eas init`): sin eso no hace nada y todo sigue como antes. Pasos del dueño en
// docs/EXPO-PASO-A-PASO.md, «Avisos con la app cerrada».
//
// Para que nada llegue dos veces:
// - 10 minutos antes y playball: los sigue programando el teléfono (state/preferences.tsx, llegan aunque no haya señal);
//   al servidor se le piden apagados.
// - Final, juego sin hit y jugadas: con la suscripción guardada los manda solo el servidor, con la app abierta o cerrada
//   (lib/notify.ts: postNow ya no saca los de useGameAlerts). Con la app abierta el del servidor sale arriba como
//   cualquier aviso, salvo que «Seguir el juego» del PRO ya haya avisado lo mismo (misma clave: final-123, noHitter-…).
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { useTranslation } from 'react-i18next';
import { API_BASE } from '../lib/config';
import type { AlertKinds } from '../lib/gameAlerts';
import { alertsAllowed, claimNotified, ensureChannel, setRemoteAlerts } from '../lib/notify';
import { onHydrated, readJson, removeItem, writeJson } from '../lib/storage';
import { usePreferences } from '../state/preferences';

const EXPO_SEND = 'https://exp.host/--/api/v2/push/send';
/** El endpoint que el servidor tiene guardado de este teléfono (para borrarlo si cambia el token o se apaga todo) */
const SAVED_KEY = 'el-play-remote-push';
const TIMEOUT_MS = 10000;
/** Lo que manda el servidor a la app (10 minutos antes y playball los programa el teléfono) */
const SERVER_KINDS: (keyof AlertKinds)[] = ['final', 'noHitter', 'runs', 'lead', 'hr', 'hits'];

/** El proyecto de EAS (lo agrega `npx eas-cli@latest init`); null si todavía no está */
const projectId = (): string | null => {
    const id: unknown = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    return typeof id === 'string' && id ? id : null;
};

/** Se puede pedir el token: un build de la app (no la web ni Expo Go) con el proyecto de EAS */
const remotePossible = () => Platform.OS !== 'web' && !isRunningInExpoGo() && projectId() !== null;

// ---------------------------------------------------------------- estado (para Más → Avisos)

/** checking: preguntando; on: el servidor avisa con la app cerrada; off: no se puede (todavía) en este teléfono */
export type RemoteStatus = 'checking' | 'on' | 'off';
let status: RemoteStatus = remotePossible() ? 'checking' : 'off';
const listeners = new Set<() => void>();
const setStatus = (next: RemoteStatus) => {
    if (next === status) return;
    status = next;
    listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};
export const useRemotePushStatus = () => useSyncExternalStore(subscribe, () => status, () => status);

// Si el servidor ya tenía la suscripción, los avisos de juego son suyos desde que abre la app (antes de pedir el token)
onHydrated(() => setRemoteAlerts(remotePossible() && readJson<string | null>(SAVED_KEY, null) !== null));

// ---------------------------------------------------------------- servidor

const withTimeout = <T>(promise: Promise<T>) =>
    new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS);
        promise.then(resolve, reject).finally(() => clearTimeout(timer));
    });

const post = (path: 'subscribe' | 'unsubscribe', body: unknown) =>
    withTimeout(fetch(`${API_BASE}/api/v2/push/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) }));

let enabled: Promise<boolean | null> | null = null;
/** El servidor tiene los avisos con la app cerrada (una vez por sesión); null si no respondió (se vuelve a preguntar) */
const serverEnabled = () =>
    (enabled ??= withTimeout(fetch(`${API_BASE}/api/v2/push/config`, { headers: { Accept: 'application/json' } }))
        .then(async (response) => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return ((await response.json()) as { enabled?: boolean }).enabled === true;
        })
        .catch(() => {
            enabled = null;
            return null;
        }));

let token: Promise<string | null> | null = null;
/** El token de Expo de este teléfono (una vez por sesión; si falla se vuelve a intentar la próxima vez) */
const expoToken = () =>
    (token ??= withTimeout(Notifications.getExpoPushTokenAsync({ projectId: projectId() ?? undefined }))
        .then((result) => result.data)
        .catch(() => {
            token = null;
            return null;
        }));

interface RemotePrefs {
    games: number[];
    teams: number[];
    kinds: AlertKinds;
    lang: 'es' | 'en';
}

/** Lo último que se le mandó al servidor en esta sesión (no se repite mientras no cambie) */
let lastSent: string | null = null;

/** Borra la suscripción del servidor (si había una) */
const forget = async () => {
    setRemoteAlerts(false);
    lastSent = null;
    const saved = readJson<string | null>(SAVED_KEY, null);
    if (!saved) return;
    const response = await post('unsubscribe', { endpoint: saved }).catch(() => null);
    if (response?.ok) removeItem(SAVED_KEY);
};

/** Deja la suscripción del servidor al día con lo que sigue; dice si el servidor avisa con la app cerrada */
const sync = async (prefs: RemotePrefs): Promise<RemoteStatus> => {
    if (!remotePossible()) return 'off';
    if (!(await alertsAllowed())) {
        await forget();
        return 'off';
    }
    let saved = readJson<string | null>(SAVED_KEY, null);
    const server = await serverEnabled();
    // Sin señal: queda como estaba y se intenta al volver a la app
    if (server === null) return saved ? 'on' : 'off';
    if (!server) {
        setRemoteAlerts(false);
        return 'off';
    }
    await ensureChannel();
    const current = await expoToken();
    // Sin token (sin señal, o falta la configuración de push del build): queda como estaba
    if (!current) return saved ? 'on' : 'off';
    const endpoint = `${EXPO_SEND}#${current}`;
    if (saved && saved !== endpoint) {
        // Cambió el token: la suscripción vieja ya no sirve
        await post('unsubscribe', { endpoint: saved }).catch(() => null);
        removeItem(SAVED_KEY);
        saved = null;
        lastSent = null;
    }
    const following = (prefs.games.length > 0 || prefs.teams.length > 0) && SERVER_KINDS.some((kind) => prefs.kinds[kind]);
    if (!following) {
        await forget();
        return 'on';
    }
    // El mismo cuerpo que la web (lib/push.ts); 10 minutos antes y playball apagados: esos los programa el teléfono
    const body = {
        subscription: { endpoint, keys: { p256dh: 'expo', auth: 'expo' } },
        games: prefs.games,
        teams: prefs.teams,
        kinds: { ...prefs.kinds, soon: false, start: false },
        lang: prefs.lang
    };
    const text = JSON.stringify(body);
    if (saved && text === lastSent) {
        setRemoteAlerts(true);
        return 'on';
    }
    const response = await post('subscribe', body).catch(() => null);
    if (response?.ok) {
        writeJson(SAVED_KEY, endpoint);
        lastSent = text;
        setRemoteAlerts(true);
        return 'on';
    }
    // 503: el servidor no tiene los avisos; 400: todavía no acepta los de la app. Siguen los de la app abierta
    if (response && (response.status === 503 || response.status === 400)) {
        removeItem(SAVED_KEY);
        setRemoteAlerts(false);
        return 'off';
    }
    // Sin señal o error del servidor: queda como estaba y se intenta al volver a la app
    return saved ? 'on' : 'off';
};

// Una a la vez y en orden: dos cambios seguidos no se cruzan
let queue: Promise<unknown> = Promise.resolve();
const enqueue = (prefs: RemotePrefs) => {
    queue = queue.then(() =>
        sync(prefs)
            .catch((): RemoteStatus => 'off')
            .then(setStatus)
    );
};

// ---------------------------------------------------------------- el hook (va en useAlerts, en el layout raíz)

const SHOW = { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false };
const HIDE = { shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false };

export const useRemotePush = () => {
    const { i18n } = useTranslation();
    const { subscribedGames, favoriteTeamId, alertKinds } = usePreferences();
    const lang = i18n.language.startsWith('en') ? 'en' : 'es';
    const possible = remotePossible();

    // Con la app abierta todo aviso sale arriba (igual que el de state/preferences.tsx); el del servidor, solo si nadie
    // avisó ya lo mismo con la misma clave. Solo se cambia donde puede llegar push.
    useEffect(() => {
        if (!possible) return;
        Notifications.setNotificationHandler({
            handleNotification: async (notification) => {
                const data = notification.request.content.data;
                // En Android los datos pueden llegar como texto
                const key = String(data?.server) === '1' && typeof data?.key === 'string' ? data.key : null;
                return !key || claimNotified(key) ? SHOW : HIDE;
            }
        });
    }, [possible]);

    useEffect(() => {
        if (!possible) return;
        const prefs: RemotePrefs = { games: subscribedGames, teams: favoriteTeamId !== null ? [favoriteTeamId] : [], kinds: alertKinds, lang };
        enqueue(prefs);
        // Al volver a la app: si dio (o quitó) el permiso en los ajustes, o si no había señal
        const subscription = AppState.addEventListener('change', (state) => {
            if (state === 'active') enqueue(prefs);
        });
        return () => subscription.remove();
    }, [possible, subscribedGames, favoriteTeamId, alertKinds, lang]);
};
