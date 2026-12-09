import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { gunzipSync } from 'zlib';
import { fileURLToPath } from 'url';
import path from 'path';
import {
    absByTeam,
    advanceBases,
    buildHalves,
    emptyBases,
    fillChallengesLeft,
    filterCounts,
    filterHalves,
    finalCount,
    fmtDuration,
    ipToOuts,
    kmh,
    nameBook,
    noteItems,
    itemName,
    outsToIp,
    parseSubNote,
    pitchingTotals,
    playDetail,
    scorebook,
    seasonOf,
    shortLabel,
    sumItems,
    swingOf,
    translateNote
} from '../../src/lib/pro/jugadas.ts';

// Jugada a jugada y box PRO (src/lib/pro/jugadas.ts) con el juego real 851491 (LIC 12-2 ESC, 16 oct 2026):
// el detalle del Lite, los extras PRO y la probabilidad de ganar salen de los mismos fixtures de MLB que usa pro-juego.
const require = createRequire(import.meta.url);
const dir = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) => JSON.parse(gunzipSync(readFileSync(path.join(dir, 'fixtures', `${name}.json.gz`))).toString('utf8'));

const { transformGame } = require('../utils/transformers');
const { transformGamePro } = require('../services/pro/juegoPro');
const { transformWinProb } = require('../services/pro/juegoWinProb');

const FEED = fixture('feed-851491-final');
const game = transformGame(FEED);
const pro = transformGamePro(FEED);
const winProb = transformWinProb(fixture('winprob-851491'));
const halves = fillChallengesLeft(buildHalves(game, pro, winProb), pro, game.scheduledInnings);
const item = (i) => halves.flatMap((half) => half.plays).find((entry) => entry.atBat.i === i);

describe('jugada a jugada por media entrada (851491)', () => {
    it('18 medias entradas con C/H/LOB de la pizarra de MLB y quién vio a quién', () => {
        expect(halves).toHaveLength(18);
        expect(halves[0]).toMatchObject({ key: '1-t', side: 'away', fielding: 'home', runs: 1, hits: 1, lob: 0, complete: true, current: false });
        expect(halves[0].plays.map((entry) => entry.atBat.i)).toEqual([0, 1, 2, 3]);
        expect(halves[4]).toMatchObject({ inning: 3, top: true, runs: 3, hits: 4 });
        expect(halves[4].pitchers).toEqual([656889, 664744]); // Rhoades y Espada
    });

    it('cambio de probabilidad de cada media entrada: LIC +5.2 en la alta del 1.º y ESC +5.2 en la baja', () => {
        expect(halves[0].swing).toEqual({ side: 'away', value: 5.2 });
        expect(halves[1].swing).toEqual({ side: 'home', value: 5.2 });
        expect(halves[2].swing).toEqual({ side: 'away', value: 15.9 });
        expect(item(1).swing).toEqual({ side: 'away', value: 9.8 }); // jonrón de Made
        expect(item(0).swing).toEqual({ side: 'home', value: 2.2 });
        expect(swingOf(0.04)).toEqual({ side: null, value: 0 });
    });

    it('presión, jugadas clave y filtros: 87 turnos, 13 anotadoras y 4 clave', () => {
        expect(item(12).pressure).toBe(2.04);
        expect(item(13).pressure).toBeNull();
        expect(filterCounts(halves)).toEqual({ all: 87, scoring: 13, key: 4 });
        const key = filterHalves(halves, 'key');
        expect(key.flatMap((half) => half.plays.map((entry) => entry.atBat.i))).toEqual([1, 7, 12, 20]);
        expect(key.every((half) => half.plays.every((entry) => entry.events.length === 0))).toBe(true);
        expect(filterHalves(halves, 'scoring').flatMap((half) => half.plays)).toHaveLength(13);
    });

    it('1-2-3: la baja del 2.º lo fue y la alta del 1.º no (hubo jonrón)', () => {
        expect(halves[3].oneTwoThree).toBe(true);
        expect(halves[3].pitches).toBe(6);
        expect(halves[0].oneTwoThree).toBe(false);
    });

    it('chips intercalados: robo en el turno de Brito, visita y cambio de lanzador con el corredor heredado', () => {
        expect(item(6).events).toEqual([expect.objectContaining({ kind: 'stolen_base', k: 3, player: 570481, count: 1, runner: { id: 570481, to: '3B', out: false } })]);
        const change = item(23).events;
        expect(change.map((event) => event.kind)).toEqual(['mound_visit', 'pitching_change']);
        expect(change[1]).toMatchObject({ player: 664744, replaced: 656889, fielding: 'home' });
        expect(change[1].bases).toEqual({ '1B': 682634, '2B': null, '3B': null }); // K. Alcántara en 1.ª
        expect(item(29).events).toEqual([]); // el tiempo pedido no se pinta
        // La bola pasada en el ponche de R. Hernández no viene como acción: va después de la jugada
        expect(item(32).aside).toEqual([expect.objectContaining({ kind: 'passed_ball', k: -1, runner: { id: 815908, to: '2B', out: false } })]);
        expect(item(33).events).toEqual([expect.objectContaining({ kind: 'passed_ball', k: 2 })]);
        expect(item(33).aside).toEqual([]);
    });

    it('retos ABS: Mejía (revocado, strike 3) y R. Hernández (confirmado), con los que le quedan a LIC', () => {
        const [mejia] = item(26).challenges;
        expect(mejia).toMatchObject({ abs: true, over: true, side: 'away', player: 642336, call: 'strike', original: 'ball', strikeThree: true, left: 2, k: 4 });
        expect(item(32).challenges[0]).toMatchObject({ over: false, side: 'away', player: 650346, left: 1 });
        expect(item(44).challenges[0]).toMatchObject({ k: 2, over: true, left: 1, strikeThree: false });
        expect(item(4).challenges[0]).toMatchObject({ side: 'home', over: false, left: 1 });
        const teams = absByTeam(halves);
        expect([teams.away.ok, teams.away.fail, teams.home.ok, teams.home.fail]).toEqual([2, 2, 0, 2]);
        expect(teams.away.players).toEqual([
            { id: 642336, ok: 2, fail: 1 },
            { id: 650346, ok: 0, fail: 1 }
        ]);
    });

    it('anotación y texto corto de la fila', () => {
        expect(scorebook(item(0).atBat, item(0).pro)).toBe('1-3');
        expect(scorebook(item(16).atBat, item(16).pro)).toBe('L9'); // línea al derecho
        expect(scorebook(item(17).atBat, item(17).pro)).toBe('F7');
        expect(scorebook(item(2).atBat, item(2).pro)).toBe('K');
        expect(scorebook(item(8).atBat, item(8).pro)).toBe('6');
        expect(scorebook(item(28).atBat, item(28).pro)).toBe('E6');
        expect(scorebook(item(21).atBat, item(21).pro)).toBe('SF8');
        expect(playDetail(item(0))).toEqual({ kind: 'direction', pos: 1 });
        expect(playDetail(item(2))).toEqual({ kind: 'strikeout', called: true });
        expect(playDetail(item(8))).toEqual({ kind: 'runnerOut', id: 516809 });
        expect(playDetail(item(11))).toEqual({ kind: 'walk', pitches: 9 });
        expect(playDetail(item(23))).toEqual({ kind: 'advance', id: 682634, base: '2B' });
        expect(playDetail(item(28))).toEqual({ kind: 'reach', base: '2B' });
        expect(playDetail(item(34))).toEqual({ kind: 'loaded' });
        expect(playDetail(item(35))).toEqual({ kind: 'lob', count: 3 });
        expect(finalCount(item(1).atBat)).toEqual({ balls: 0, strikes: 1 });
    });

    it('bases: el recorrido de MLB deja a cada corredor donde terminó', () => {
        const after = advanceBases(emptyBases(), item(20).pro.runners, 542436);
        expect(after).toEqual({ '1B': null, '2B': null, '3B': 542436 }); // Adames en 3.ª; anotaron Made y R. Hernández
        expect(item(35).lob).toBe(3);
    });
});

describe('en vivo (851491 en la 2.ª, sin rastreo)', () => {
    const live = fixture('feed-851491-vivo-sin-rastreo');
    const liveGame = transformGame(live);
    const liveHalves = buildHalves(liveGame, transformGamePro(live));

    it('la última media entrada es la que se juega y sin probabilidad no hay cambios', () => {
        const last = liveHalves[liveHalves.length - 1];
        expect(liveGame.state).toBe('live');
        expect(last.current).toBe(true);
        expect(liveHalves.slice(0, -1).every((half) => !half.current)).toBe(true);
        expect(liveHalves.flatMap((half) => half.plays).every((entry) => entry.swing === null)).toBe(true);
    });
});

describe('nombres y notas del box', () => {
    const names = nameBook(game, pro);

    it('nombre corto como en el box, con la inicial solo si el apellido se repite en el juego', () => {
        expect(names.label(815908)).toBe('Made');
        expect(names.label(516631)).toBe('Nunez');
        expect(names.label(593523)).toBe('M. Hernández');
        expect(names.label(592692)).toBe('Rojas Jr.');
        expect(names.sideOf(815908)).toBe('away');
        expect(shortLabel({ name: 'Ramon Hernandez', short: 'Hernandez, Ra' })).toBe('R. Hernandez');
        expect(names.replace('Alcántara, K (1, Rhoades); Nunez, G (1, Rivera, E).')).toBe('K. Alcántara (1, Rhoades); Nunez (1, Rivera).');
    });

    it('notas de emergentes y frases fijas en español', () => {
        expect(parseSubNote({ label: 'a', value: 'Struck out for Made in the 8th.' })).toMatchObject({ letter: 'a', verb: 'struck_out', who: 'Made', inning: 8 });
        expect(parseSubNote({ label: 'b', value: 'Grounded out for Hernandez, Ra in the 9th.' })).toMatchObject({ verb: 'grounded_out', who: 'Hernandez, Ra', inning: 9 });
        expect(parseSubNote({ label: 'c', value: 'Something odd.' }).verb).toBeNull();
        expect(translateNote('Made (1, 1st inning off Rhoades, 0 on, 1 out).', 'es')).toBe('Made (1, en la 1.ª ante Rhoades, 0 en base, 1 out).');
        expect(translateNote('González, E (1, 3rd base off Medina/Mejía, F).', 'es')).toBe('González, E (1, 3.ª base ante Medina/Mejía, F).');
        expect(translateNote('5-for-16.', 'es')).toBe('5-16.');
        expect(translateNote('Hernandez, Ra (by Rhoades).', 'en')).toBe('Hernandez, Ra (by Rhoades).');
        expect(noteItems('Monegro; Espada, J; Armstrong.')).toEqual(['Monegro', 'Espada, J', 'Armstrong']);
        expect(itemName('Hernandez, Ra (by Rhoades)')).toBe('Hernandez, Ra');
        expect(itemName('Rojas Jr. 4')).toBe('Rojas Jr.');
        expect(sumItems('Nunez, G 2; Alcántara, K 2; Florial 3; Made; Barrero.')).toBe(9);
    });

    it('pitcheo: totales del Licey (136 pitcheos, 87 strikes) y entradas en outs', () => {
        expect(pitchingTotals(game.box.away.pitchers)).toEqual({ ip: '9.0', h: 4, r: 2, er: 2, bb: 3, k: 13, np: 136, st: 87 });
        expect(ipToOuts('2.1')).toBe(7);
        expect(outsToIp(7)).toBe('2.1');
    });

    it('duración, viento y temporada', () => {
        expect(fmtDuration(213)).toBe('3:33');
        expect(fmtDuration(null)).toBeNull();
        expect(kmh(4)).toBe(6);
        expect(seasonOf('2026-10-16T23:15:00Z', 'lidom')).toBe(2026);
        expect(seasonOf('2027-01-20T23:15:00Z', 'lidom')).toBe(2026);
        expect(seasonOf('2026-03-10T23:15:00Z', 'wbc')).toBe(2026);
    });
});
