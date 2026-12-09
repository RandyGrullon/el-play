import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const crypto = require('crypto');
const push = require('../services/pushAlerts');
const expo = require('../services/expoPush');
const { b64url } = require('../services/webPush');

// Todo ficticio: tokens, secreto, Supabase y llaves
const TOKEN = 'ExponentPushToken[prueba123]';
const GONE = 'ExponentPushToken[prueba456]';
const endpointOf = (token) => `https://exp.host/--/api/v2/push/send#${token}`;
const appSubscription = (token = TOKEN) => ({ endpoint: endpointOf(token), keys: { p256dh: 'expo', auth: 'expo' } });

describe('la app del teléfono se suscribe con su token de Expo (misma tabla)', () => {
    it('acepta el token de Expo con las llaves «expo» y nada más', () => {
        const sub = push.cleanSubscription({ subscription: appSubscription(), games: [5], teams: [669], kinds: { soon: false, start: false }, lang: 'es' });
        expect(sub).toMatchObject({ endpoint: endpointOf(TOKEN), p256dh: 'expo', auth: 'expo', games: [5], teams: [669], kinds: { soon: false, start: false, final: true, hr: true } });
        expect(push.cleanSubscription({ subscription: appSubscription('ExpoPushToken[Prueba_123-x]') })).not.toBeNull();
        // Token raro, sin token, otro host, sin las llaves «expo» o con las de un navegador: no
        expect(push.cleanSubscription({ subscription: appSubscription('ExponentPushToken[prueba 123]') })).toBeNull();
        expect(push.cleanSubscription({ subscription: appSubscription('ExponentPushToken[]') })).toBeNull();
        expect(push.cleanSubscription({ subscription: { ...appSubscription(), endpoint: 'https://exp.host/--/api/v2/push/send' } })).toBeNull();
        expect(push.cleanSubscription({ subscription: { ...appSubscription(), endpoint: `https://exp.host.example.com/--/api/v2/push/send#${TOKEN}` } })).toBeNull();
        expect(push.cleanSubscription({ subscription: { endpoint: endpointOf(TOKEN), keys: { p256dh: 'expo', auth: 'otra' } } })).toBeNull();
        expect(push.cleanSubscription({ subscription: { endpoint: endpointOf(TOKEN), keys: { p256dh: 'A'.repeat(87), auth: 'B'.repeat(22) } } })).toBeNull();
        // Y las del navegador siguen igual
        expect(push.cleanSubscription({ subscription: { endpoint: 'https://fcm.googleapis.com/fcm/send/prueba', keys: { p256dh: 'A'.repeat(87), auth: 'B'.repeat(22) } } })).not.toBeNull();
        expect(push.cleanSubscription({ subscription: { endpoint: 'https://fcm.googleapis.com/fcm/send/prueba', keys: { p256dh: 'expo', auth: 'expo' } } })).toBeNull();
    });

    it('el mensaje lleva el juego, la clave del aviso de la app y el canal de Android', () => {
        expect(expo.expoMessage({ endpoint: endpointOf(TOKEN) }, { title: 'Final', body: 'Ganó Equipo Uno', key: 'el-play-notified-final-5', gamePk: 5 }, { ttl: 3600 })).toEqual({
            to: TOKEN,
            title: 'Final',
            body: 'Ganó Equipo Uno',
            data: { gamePk: 5, key: 'final-5', server: 1 },
            sound: 'default',
            priority: 'high',
            channelId: 'juegos',
            ttl: 3600
        });
    });
});

describe('envío por Expo', () => {
    const calls = [];
    let reply;
    beforeEach(() => {
        calls.length = 0;
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        vi.stubGlobal(
            'fetch',
            vi.fn(async (url, init) => {
                const messages = JSON.parse(init.body);
                calls.push({ url, headers: init.headers, messages });
                return reply(messages);
            })
        );
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        delete process.env.EXPO_ACCESS_TOKEN;
    });

    const ticketsFor = (messages) => messages.map((message) => (message.to === GONE ? { status: 'error', message: 'no está', details: { error: 'DeviceNotRegistered' } } : { status: 'ok', id: 'recibo-prueba' }));

    it('de a 100 por pedido, con el token de acceso si hay, y dice qué pasó con cada uno', async () => {
        process.env.EXPO_ACCESS_TOKEN = 'token-de-acceso-de-prueba';
        reply = (messages) => new Response(JSON.stringify({ data: ticketsFor(messages) }), { status: 200 });
        const messages = Array.from({ length: 150 }, (_, i) => ({ to: i === 120 ? GONE : TOKEN, title: `Aviso ${i}`, body: 'x' }));
        const results = await expo.sendExpo(messages);
        expect(calls.map((call) => [call.url, call.messages.length])).toEqual([
            ['https://exp.host/--/api/v2/push/send', 100],
            ['https://exp.host/--/api/v2/push/send', 50]
        ]);
        expect(calls[0].headers.Authorization).toBe('Bearer token-de-acceso-de-prueba');
        expect(results).toHaveLength(150);
        expect(results[120]).toBe('gone');
        expect(results.filter((result) => result === 'ok')).toHaveLength(149);
    });

    it('si Expo rechaza el pedido entero no salió ninguno; un token de otro proyecto no tumba a los demás', async () => {
        reply = () => new Response(JSON.stringify({ errors: [{ code: 'INTERNAL_SERVER_ERROR' }] }), { status: 500 });
        expect(await expo.sendExpo([{ to: TOKEN }, { to: GONE }])).toEqual(['error', 'error']);

        const ajeno = 'ExponentPushToken[ajeno789]';
        reply = (messages) =>
            messages.some((message) => message.to === ajeno) && messages.length > 1
                ? new Response(JSON.stringify({ errors: [{ code: 'PUSH_TOO_MANY_EXPERIENCE_IDS', details: { '@prueba/el-play': [TOKEN, GONE], '@otro/app': [ajeno] } }] }), { status: 400 })
                : new Response(JSON.stringify({ data: ticketsFor(messages) }), { status: 200 });
        calls.length = 0;
        expect(await expo.sendExpo([{ to: TOKEN }, { to: ajeno }, { to: GONE }])).toEqual(['ok', 'ok', 'gone']);
        expect(calls.map((call) => call.messages.map((message) => message.to))).toEqual([[TOKEN, ajeno, GONE], [TOKEN, GONE], [ajeno]]);
    });
});

describe('una pasada del cron con suscripciones de la app y del navegador', () => {
    const ENV_NAMES = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'PUSH_SECRET', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'];
    const calls = [];
    beforeEach(() => {
        const server = crypto.createECDH('prime256v1');
        server.generateKeys();
        Object.assign(process.env, {
            SUPABASE_URL: 'https://prueba.supabase.co',
            SUPABASE_ANON_KEY: 'llave-publica-de-prueba',
            PUSH_SECRET: 'secreto-de-prueba-largo-123456',
            VAPID_PUBLIC_KEY: b64url(server.getPublicKey()),
            VAPID_PRIVATE_KEY: b64url(server.getPrivateKey())
        });
        calls.length = 0;
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        for (const name of ENV_NAMES) delete process.env[name];
    });

    it('los de la app salen juntos por Expo, los del navegador por Web Push y el teléfono que ya no está se borra', async () => {
        const browser = crypto.createECDH('prime256v1');
        browser.generateKeys();
        const kinds = { soon: false, start: false };
        const subs = [
            { endpoint: endpointOf(TOKEN), p256dh: 'expo', auth: 'expo', games: [5], teams: [], kinds, lang: 'es' },
            { endpoint: endpointOf(GONE), p256dh: 'expo', auth: 'expo', games: [], teams: [8], kinds, lang: 'en' },
            { endpoint: 'https://fcm.googleapis.com/fcm/send/prueba', p256dh: b64url(browser.getPublicKey()), auth: b64url(crypto.randomBytes(16)), games: [5], teams: [], kinds: {}, lang: 'es' }
        ];
        vi.stubGlobal(
            'fetch',
            vi.fn(async (url, init) => {
                const path = String(url);
                calls.push({ url: path, body: init?.body });
                if (path.endsWith('/rpc/push_targets')) return new Response(JSON.stringify(subs), { status: 200 });
                if (path.endsWith('/rpc/push_claim')) return new Response('true', { status: 200 });
                if (path.endsWith('/rpc/push_forget')) return new Response('', { status: 200 });
                if (path.startsWith('https://exp.host/')) {
                    const messages = JSON.parse(init.body);
                    return new Response(JSON.stringify({ data: messages.map((message) => (message.to === GONE ? { status: 'error', details: { error: 'DeviceNotRegistered' } } : { status: 'ok', id: 'recibo' })) }), { status: 200 });
                }
                if (path.startsWith('https://fcm.googleapis.com/')) return new Response('', { status: 201 });
                throw new Error(`sin stub: ${path}`);
            })
        );
        const now = Date.parse('2026-12-09T03:00:00Z');
        const game = {
            gamePk: 5,
            state: 'final',
            date: '2026-12-09T00:00:00Z',
            away: { id: 7, abbrev: 'AAA', name: 'Equipo Uno', score: 2, isWinner: false },
            home: { id: 8, abbrev: 'BBB', name: 'Equipo Dos', score: 5, isWinner: true }
        };
        const result = await push.runPush({ fetchSchedule: async () => ({ games: [game] }), now });
        expect(result).toEqual({ events: 1, plays: 0, sent: 2, removed: 1 });

        const expoCalls = calls.filter((call) => call.url.startsWith('https://exp.host/'));
        expect(expoCalls).toHaveLength(1);
        const messages = JSON.parse(expoCalls[0].body);
        expect(messages).toEqual([
            { to: TOKEN, title: 'Final: AAA 2 - 5 BBB', body: 'Ganó Equipo Dos', data: { gamePk: 5, key: 'final-5', server: 1 }, sound: 'default', priority: 'high', channelId: 'juegos', ttl: 3600 },
            { to: GONE, title: 'Final: AAA 2 - 5 BBB', body: 'Equipo Dos won', data: { gamePk: 5, key: 'final-5', server: 1 }, sound: 'default', priority: 'high', channelId: 'juegos', ttl: 3600 }
        ]);
        expect(calls.filter((call) => call.url.startsWith('https://fcm.googleapis.com/'))).toHaveLength(1);
        const forgotten = calls.filter((call) => call.url.endsWith('/rpc/push_forget')).map((call) => JSON.parse(call.body).sub_endpoint);
        expect(forgotten).toEqual([endpointOf(GONE)]);
    });
});
