const env = require('../utils/env');

// Avisos a la app del teléfono (Expo push). El servicio de Expo los pasa a APNs (iPhone) y FCM (Android) con las llaves
// que el dueño subió a EAS: aquí no hace falta ninguna. Solo si en expo.dev se enciende «enhanced push security» hay que
// poner EXPO_ACCESS_TOKEN en Vercel (va como Authorization: Bearer).
// La suscripción de la app vive en la misma tabla que las del navegador (push_subscriptions): endpoint = la URL de envío
// de Expo con el token después de «#», y p256dh/auth = 'expo'. Así no hace falta otra tabla.

const EXPO_SEND = 'https://exp.host/--/api/v2/push/send';
const TOKEN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{1,200}\]$/;
/** Expo acepta hasta 100 mensajes por pedido */
const BATCH = 100;

const expoEndpoint = (token) => `${EXPO_SEND}#${token}`;

/** El token de una suscripción de la app (null si es del navegador o no sirve) */
const expoToken = (endpoint) => {
    if (typeof endpoint !== 'string' || !endpoint.startsWith(`${EXPO_SEND}#`)) return null;
    const token = endpoint.slice(EXPO_SEND.length + 1);
    return TOKEN.test(token) ? token : null;
};

const isExpo = (sub) => !!expoToken(sub?.endpoint);

/**
 * El mensaje de Expo para un aviso. data: el juego que abre al tocarlo (useAlertTaps de la app), `key` (la misma clave
 * que usa la app para ese aviso, p. ej. final-123: con la app abierta sale uno solo) y server: 1 (viene del servidor).
 */
const expoMessage = (sub, { title, body, key, gamePk }, { ttl = 600 } = {}) => ({
    to: expoToken(sub.endpoint),
    title,
    body,
    data: { gamePk, key: String(key).replace(/^el-play-notified-/, ''), server: 1 },
    sound: 'default',
    priority: 'high',
    channelId: 'juegos',
    ttl
});

const headers = () => {
    const token = env.env('EXPO_ACCESS_TOKEN');
    return { Accept: 'application/json', 'Accept-Encoding': 'gzip, deflate', 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
};

/** ok: salió; gone: el teléfono ya no está (DeviceNotRegistered: hay que borrar la suscripción); error: no salió */
const outcome = (ticket) => (ticket?.status === 'ok' ? 'ok' : ticket?.details?.error === 'DeviceNotRegistered' ? 'gone' : 'error');

const sendChunk = async (messages) => {
    let response;
    try {
        response = await fetch(EXPO_SEND, { method: 'POST', headers: headers(), body: JSON.stringify(messages), signal: AbortSignal.timeout(10000) });
    } catch {
        return messages.map(() => 'error');
    }
    const json = await response.json().catch(() => null);
    if (!response.ok) {
        // Un token de otro proyecto de Expo tumba el pedido entero: se manda de nuevo cada proyecto por su lado
        const mixed = (json?.errors || []).find((error) => error?.code === 'PUSH_TOO_MANY_EXPERIENCE_IDS' && error.details && typeof error.details === 'object');
        if (mixed && messages.length > 1) {
            const results = messages.map(() => 'error');
            for (const tokens of Object.values(mixed.details)) {
                const group = messages.map((message, index) => [message, index]).filter(([message]) => Array.isArray(tokens) && tokens.includes(message.to));
                if (!group.length || group.length === messages.length) continue;
                const sent = await sendChunk(group.map(([message]) => message));
                group.forEach(([, index], i) => (results[index] = sent[i]));
            }
            return results;
        }
        console.error(`[expo] ${response.status} ${(json?.errors || []).map((error) => error?.code).join(', ')}`);
        return messages.map(() => 'error');
    }
    const tickets = Array.isArray(json?.data) ? json.data : [];
    const results = messages.map((_, index) => outcome(tickets[index]));
    // Lo que no es «el teléfono ya no está» (p. ej. InvalidCredentials: faltan las llaves en EAS) queda en los logs
    const problems = [...new Set(tickets.filter((ticket) => ticket?.status === 'error' && ticket.details?.error !== 'DeviceNotRegistered').map((ticket) => ticket.details?.error || ticket.message))];
    if (problems.length) console.error(`[expo] ${problems.join(', ')}`);
    return results;
};

/** Manda los mensajes de a 100 por pedido. Devuelve 'ok', 'gone' o 'error' por mensaje, en el mismo orden */
const sendExpo = async (messages) => {
    const results = [];
    for (let i = 0; i < messages.length; i += BATCH) results.push(...(await sendChunk(messages.slice(i, i + BATCH))));
    return results;
};

module.exports = { EXPO_SEND, expoEndpoint, expoToken, isExpo, expoMessage, sendExpo };
