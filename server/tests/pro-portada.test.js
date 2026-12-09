import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { gunzipSync } from 'zlib';
import { fileURLToPath } from 'url';
import path from 'path';

// Portada PRO (server/services/pro/portada.js) con respuestas reales de MLB: 851491 (LIC 12-2 ESC, 16 oct 2026)
// terminado y en la 1.ª entrada, más su winProbability.
const require = createRequire(import.meta.url);
const dir = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) => JSON.parse(gunzipSync(readFileSync(path.join(dir, 'fixtures', `${name}.json.gz`))).toString('utf8'));

const http = require('../services/http');
const { resetLiveFeeds } = require('../services/liveFeed');
const { clearCache } = require('../utils/cache');
const { transformWinProb } = require('../services/pro/juegoWinProb');
const { summarizeGame, parseGames, ttlForPortada, fetchPortada, PORTADA_TTL } = require('../services/pro/portada');

const realGet = http.mlbGet;
afterEach(() => {
    http.mlbGet = realGet;
    resetLiveFeeds();
    clearCache();
});

const FINAL = fixture('feed-851491-final');
const LIVE = fixture('feed-851491-vivo-sin-rastreo');
const WINPROB = fixture('winprob-851491');
const wp = { gamePk: 851491, state: 'final', ...transformWinProb(WINPROB) };

describe('resumen de un juego terminado (851491, LIC 12-2 ESC)', () => {
    const game = summarizeGame(FINAL, wp);

    it('probabilidad de ganar turno por turno en arreglos cortos, con la presión más alta', () => {
        expect(game.state).toBe('final');
        expect(game.winProb.home).toHaveLength(87);
        expect(game.winProb.inning).toHaveLength(87);
        expect(game.winProb.top.slice(0, 5)).toEqual([1, 1, 1, 1, 0]);
        expect(game.winProb.last).toEqual({ home: 0, away: 100, li: 0 });
        expect(game.winProb.maxLi).toBe(2.04);
    });

    it('jugada del juego: el sencillo de Mejía en la alta de la 2.ª (mayor |WPA|), con el marcador antes y después', () => {
        expect(game.keyPlay).toMatchObject({
            i: 12,
            at: 12,
            inning: 2,
            top: true,
            batter: { id: 642336, name: 'Francisco Mejía' },
            event: 'single',
            label: 'Single',
            before: { away: 1, home: 1 },
            after: { away: 2, home: 1 },
            scored: ['Kevin Alcántara'],
            wpa: -12.4,
            li: 2.04
        });
    });

    it('decisiones con récord y EFE de la temporada; sin salvado no sale', () => {
        expect(game.decisions.winner).toEqual({ id: 658431, name: 'Adonis Medina', teamId: 672, wins: 1, losses: 0, saves: 0, era: '1.80' });
        expect(game.decisions.loser).toMatchObject({ name: 'Jeremy Rhoades', teamId: 671, wins: 0, losses: 1, era: '19.29' });
        expect(game.decisions.save).toBeNull();
    });

    it('figuras de MLB con su gameScore, su línea de hoy y la decisión', () => {
        expect(game.top.map((item) => [item.name, item.gameScore, item.decision])).toEqual([
            ['Adonis Medina', 70, 'W'],
            ['Jesús Made', 66, null],
            ['Mel Rojas Jr.', 65, null]
        ]);
        expect(game.top[0].pitching).toEqual({ ip: '5.0', outs: 15, h: 3, r: 1, er: 1, bb: 0, k: 9, hr: 0, np: 74 });
        expect(game.top[2].hitting).toMatchObject({ ab: 4, h: 3, d: 1, hr: 0, rbi: 3, bb: 1 });
        expect(game.duel).toBeNull();
        expect(game.weather).toEqual({ tempC: 29, condition: 'Cloudy' });
    });

    it('sin probabilidad de MLB no hay vaivén ni jugada del juego (no se inventan)', () => {
        const bare = summarizeGame(FINAL, null);
        expect(bare.winProb).toBeNull();
        expect(bare.keyPlay).toBeNull();
        expect(bare.decisions.winner.name).toBe('Adonis Medina');
    });
});

describe('resumen de un juego en vivo (851491 en la 1.ª)', () => {
    const game = summarizeGame(LIVE, null);

    it('duelo con los pitcheos e IP de hoy del lanzador, quién batea y quiénes siguen', () => {
        expect(game.state).toBe('live');
        expect(game.duel.pitcher).toMatchObject({ id: 658431, name: 'Adonis Medina', teamId: 672, hand: 'R', line: { ip: '0.1', np: 7, k: 1 } });
        expect(game.duel.batter).toMatchObject({ id: 570481, name: 'Erik González', teamId: 671, side: 'R', line: null });
        expect(game.duel.onDeck).toEqual({ id: 593647, name: 'Sócrates Brito' });
        expect(game.duel.inHole).toEqual({ id: 516809, name: 'Junior Lake' });
    });

    it('la temperatura que MLB manda ya en °C al empezar no se convierte otra vez (29, no −2)', () => {
        expect(game.weather.tempC).toBe(29);
        expect(game.decisions).toBeNull();
        expect(game.top).toEqual([]);
    });
});

describe('ruta /v2/pro/portada', () => {
    it('acepta de 1 a 12 juegos sin repetir y rechaza lo demás', () => {
        expect(parseGames('851509,851491,851491')).toEqual([851509, 851491]);
        expect(parseGames('')).toBeNull();
        expect(parseGames(undefined)).toBeNull();
        expect(parseGames('abc')).toBeNull();
        expect(parseGames(Array.from({ length: 13 }, (_, i) => 851400 + i).join(','))).toBeNull();
    });

    it('caché según el juego más vivo de la respuesta', () => {
        expect(ttlForPortada({ 1: { state: 'final' }, 2: { state: 'live' } })).toBe(PORTADA_TTL.live);
        expect(ttlForPortada({ 1: { state: 'final' } })).toBe(PORTADA_TTL.final);
        expect(ttlForPortada({ 1: { state: 'preview' }, 2: { state: 'final' } })).toBe(PORTADA_TTL.preview);
        // Un juego que falló (null) se vuelve a pedir pronto
        expect(ttlForPortada({ 1: null })).toBe(PORTADA_TTL.live);
    });

    it('lee el feed y la probabilidad de MLB; un juego que falla sale en null y el resto sí', async () => {
        const calls = [];
        http.mlbGet = async (url) => {
            calls.push(url);
            if (url.includes('/game/851491/winProbability')) return WINPROB;
            if (url.includes('/game/851491/feed/live')) return FINAL;
            throw Object.assign(new Error('falla'), { response: { status: 500 } });
        };
        const data = await fetchPortada([851491, 999999]);
        expect(data.games['851491'].keyPlay.i).toBe(12);
        expect(data.games['851491'].top).toHaveLength(3);
        expect(data.games['999999']).toBeNull();
        expect(calls.filter((url) => url.includes('851491'))).toHaveLength(2);
        // Se guarda: la segunda lectura no vuelve a MLB
        await fetchPortada([851491]);
        expect(calls.filter((url) => url.includes('851491'))).toHaveLength(2);
    });
});
