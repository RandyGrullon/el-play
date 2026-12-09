// Fantasy PRO (parte «Fantasy y fanáticos»): lógica pura y ganchos de las pantallas PRO del Fantasy y de los fanáticos.
// Los puntos son los de lib/fantasy.ts (y server/services/fantasyScore.js): aquí solo se arman vistas con ellos.
// Lo de los demás se puntúa con el equipo que cuenta (effectiveEntry) y nunca se muestra antes de que empiece su juego.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { LeagueId } from '../../types';
import type { CalendarGame, ProStandingRow, ProStandings } from '../../types/pro-liga';
import { ApiError } from '../api';
import { AccountError, dayEntries, rest, syncFantasy, type Rival } from '../account';
import { usePlayers, type PlayerRow } from '../stats';
import { RULES, creditsLeft, effectiveEntry, gameStarted, isLocked, lockTime, pickPoints, playerScore, rulesOf, teamPoints, type DayEntry, type FantasyDay, type FantasyLine, type FantasyPlayer, type PlayerStatus } from '../fantasy';
import { bestLineup, projectedPoints } from '../fantasyBest';
import type { PickerFilters, PickerRow, PickerSort } from '../fantasyPicker';

const SECOND = 1000;
const MINUTE = 60 * SECOND;

export const round1 = (value: number) => Math.round(value * 10) / 10;

// ---------------------------------------------------------------- desglose de puntos

export type PartKey = 'single' | 'double' | 'triple' | 'homeRun' | 'run' | 'rbi' | 'walk' | 'hitByPitch' | 'stolenBase' | 'strikeOut' | 'out' | 'win' | 'save' | 'earnedRun' | 'hit';

export interface PointPart {
    /** Clave de la regla (la misma de day.scoring): sirve para el texto corto (1B, HR, CI…) */
    key: PartKey;
    count: number;
    /** Puntos de cada uno según la regla */
    per: number;
    /** Puntos en total de esta parte */
    pts: number;
}

type Scoring = FantasyDay['scoring'];

/**
 * De dónde salen los puntos de un pelotero en un juego: «1B ×2 = 6 · HR 10 · K −1». Suma lo mismo que `points` del
 * servidor (misma regla); sin línea (no ha jugado) no hay partes.
 */
export const pointParts = (player: Pick<FantasyPlayer, 'role' | 'line'>, scoring: Scoring): PointPart[] => {
    const line: FantasyLine | null = player.line;
    if (!line) return [];
    const n = (key: string) => Number(line[key]) || 0;
    // Las reglas v2 (rulesOf) dicen hbp y strikeout; las de antes, hitByPitch y strikeOut: sirven las dos
    const batter: Record<string, number | undefined> = { ...scoring.batter, hitByPitch: scoring.batter.hitByPitch ?? scoring.batter.hbp, strikeOut: scoring.batter.strikeOut ?? scoring.batter.strikeout };
    const pitcher: Record<string, number | undefined> = { ...scoring.pitcher, strikeOut: scoring.pitcher.strikeOut ?? scoring.pitcher.strikeout };
    const items: [PartKey, number, number | undefined][] =
        player.role === 'P'
            ? [
                  ['out', n('outs'), pitcher.out],
                  ['strikeOut', n('k'), pitcher.strikeOut],
                  ['win', n('w'), pitcher.win],
                  ['save', n('sv'), pitcher.save],
                  ['earnedRun', n('er'), pitcher.earnedRun],
                  ['hit', n('h'), pitcher.hit],
                  ['walk', n('bb'), pitcher.walk]
              ]
            : [
                  ['single', n('h') - n('d') - n('t') - n('hr'), batter.single],
                  ['double', n('d'), batter.double],
                  ['triple', n('t'), batter.triple],
                  ['homeRun', n('hr'), batter.homeRun],
                  ['run', n('r'), batter.run],
                  ['rbi', n('rbi'), batter.rbi],
                  ['walk', n('bb'), batter.walk],
                  ['hitByPitch', n('hbp'), batter.hitByPitch],
                  ['stolenBase', n('sb'), batter.stolenBase],
                  ['strikeOut', n('k'), batter.strikeOut]
              ];
    return items.filter(([, count, per]) => count > 0 && typeof per === 'number' && per !== 0).map(([key, count, per]) => ({ key, count, per: per!, pts: round1(count * per!) }));
};

export const partsTotal = (parts: PointPart[]) => round1(parts.reduce((sum, part) => sum + part.pts, 0));

// ---------------------------------------------------------------- proyección

/** Lo que se espera de un pelotero hoy: la proyección del servidor (× la corona si es el capitán); null si no la hay */
export const projectedOf = (player: Pick<FantasyPlayer, 'proj'> | undefined, captain: boolean, times = RULES.captain) =>
    player?.proj === undefined || player.proj === null || !Number.isFinite(player.proj) ? null : round1(player.proj * (captain ? times : 1));

export interface Projection {
    byId: Record<number, number | null>;
    total: number;
    /** Peloteros con proyección */
    known: number;
    /** Peloteros del equipo que están en el día */
    count: number;
}

/**
 * Proyección del equipo con la del servidor (`proj`, la misma del Lite y la app): el total es projectedPoints de
 * fantasyBest (la suma con la corona, redondeada al final; un pospuesto no suma), así sale igual en todos lados.
 */
export const projectionOf = (day: FantasyDay, entry: Pick<DayEntry, 'lineup' | 'captain'>): Projection => {
    const byId: Record<number, number | null> = {};
    const times = rulesOf(day).captain;
    let known = 0;
    let count = 0;
    for (const id of entry.lineup) {
        const player = day.players.find((item) => item.id === id);
        if (!player) continue;
        count += 1;
        const value = projectedOf(player, entry.captain === id, times);
        byId[id] = value;
        if (value !== null) known += 1;
    }
    return { byId, total: projectedPoints(day, entry.lineup, entry.captain), known, count };
};

// ---------------------------------------------------------------- equipo ideal del día

export interface IdealTeam {
    players: FantasyPlayer[];
    captain: FantasyPlayer | null;
    total: number;
    /** Créditos que cuesta (con los precios del día) */
    cost: number;
    /** Peloteros que jugaron (de donde se escoge) */
    pool: number;
}

/**
 * El mejor equipo posible con lo que pasó: los cupos del día de los que jugaron, el máximo por equipo del día, los
 * créditos del día (si se juega con créditos) y el capitán con su corona. Es el mismo optimizador exacto del Lite y la
 * app (bestLineup de lib/fantasyBest.ts), así el ideal da lo mismo en todos lados.
 */
export const idealTeam = (day: FantasyDay): IdealTeam | null => {
    const pool = day.players.filter((player) => player.played);
    if (!pool.length) return null;
    const best = bestLineup(day, { metric: 'points', ignoreLocks: true });
    if (!best) return null;
    const times = rulesOf(day).captain;
    const entry = { lineup: best.lineup, captain: best.captain } as DayEntry;
    const players = best.lineup
        .map((id) => day.players.find((player) => player.id === id))
        .filter((player): player is FantasyPlayer => !!player)
        .sort((a, b) => playerScore(entry, b, times) - playerScore(entry, a, times) || a.id - b.id);
    return { players, captain: players.find((player) => player.id === best.captain) ?? null, total: best.total, cost: best.cost, pool: pool.length };
};

// ---------------------------------------------------------------- «Escoge peloteros» del PRO

/** Lo que el selector de la app y del Lite ofrece: «Me alcanza» (si hay créditos), los órdenes y el de entrada */
export const scoutOptions = (day: FantasyDay, owned: boolean) => {
    const hasProj = day.players.some((player) => typeof player.proj === 'number' && Number.isFinite(player.proj));
    const sorts: PickerSort[] = ['proj', 'value', 'price', 'ppg', 'last5', ...(owned ? (['owned'] as const) : [])];
    return { affordable: creditsLeft(day, { lineup: [] }) !== null, sorts, defaultSort: (hasProj ? 'proj' : 'ppg') as PickerSort };
};

/** Hay algún filtro puesto (para «Quitar filtros») */
export const isFiltered = (filters: Omit<PickerFilters, 'role'>) => filters.search !== '' || !filters.available || filters.affordable || filters.starters || filters.gamePk !== null || filters.teamId !== null;

/** Mientras se cambia a alguien («Cambiar»), se escoge como si ya hubiera salido (y su corona queda libre) */
export const withoutPlayer = <E extends Pick<DayEntry, 'lineup' | 'captain'>>(entry: E, out: Pick<FantasyPlayer, 'id'> | null): E =>
    out ? { ...entry, lineup: entry.lineup.filter((id) => id !== out.id), captain: entry.captain === out.id ? null : entry.captain } : entry;

/** La insignia de una fila: pospuesto o no jugó; si su juego ya empezó, «Ya empezó»; si no, cómo llega */
export const badgeOf = (row: Pick<PickerRow, 'status' | 'locked'>): PlayerStatus | 'started' | null => (row.status === 'dnp' || row.status === 'postponed' ? row.status : row.locked ? 'started' : row.status);

/**
 * El día con lo que el PRO sabe de más para escoger: los últimos 5 de la forma PRO (si el día no los trae) y cómo llega
 * cada bateador según las alineaciones (si el día no trae su estado). Así el selector (fantasyPicker) ordena y filtra
 * igual que la app. Los peloteros con datos propios no se tocan.
 */
export const scoutingDay = (day: FantasyDay, form: Record<string, RecentGame[]> | undefined, statuses: Map<number, PlayerStatus>): FantasyDay => {
    if (!form && !statuses.size) return day;
    let changed = false;
    const players = day.players.map((player) => {
        const recent = player.last5 === undefined ? form?.[player.id] : undefined;
        const status = player.status === undefined ? statuses.get(player.id) : undefined;
        if (!recent?.length && !status) return player;
        changed = true;
        return {
            ...player,
            ...(recent?.length ? { last5: recent.slice(0, 5).map((item) => item.pts).reverse() } : {}),
            ...(status ? { status } : {})
        };
    });
    return changed ? { ...day, players } : day;
};

// ---------------------------------------------------------------- tablas: puesto, porcentaje, histograma y movimiento

/** Puesto con empates: 1 + cuántos tienen más puntos */
export const rankIn = (scores: number[], points: number) => 1 + scores.filter((score) => score > points).length;

/** «Top 12 %»: el puesto sobre el total, redondeado hacia arriba (el líder de 120 es top 1 %) */
export const topPercent = (rank: number | null | undefined, total: number | null | undefined) =>
    rank && total && total > 0 ? Math.max(1, Math.min(100, Math.ceil((rank / total) * 100))) : null;

export interface Bin {
    from: number;
    to: number;
    count: number;
}

/** Tramos de `width` puntos con cuántos equipos cayeron en cada uno (para el histograma del día) */
export const histogram = (scores: number[], width = 20): Bin[] => {
    const clean = scores.filter(Number.isFinite);
    if (!clean.length) return [];
    const min = Math.floor(Math.min(...clean) / width) * width;
    const max = Math.max(...clean);
    const bins: Bin[] = [];
    for (let from = min; from <= max; from += width) bins.push({ from, to: from + width, count: 0 });
    for (const score of clean) bins[Math.min(bins.length - 1, Math.floor((score - min) / width))].count += 1;
    return bins;
};

export const binIndex = (bins: Bin[], points: number) => bins.findIndex((bin, index) => points >= bin.from && (points < bin.to || index === bins.length - 1));

/** Puestos ganados (positivo) o perdidos (negativo) desde la lectura anterior; null si no había puesto */
export const movementOf = (rank: number | null | undefined, previous: number | null | undefined) =>
    rank === null || rank === undefined || previous === null || previous === undefined ? null : previous - rank;

/** Puestos con empates (dos con los mismos puntos comparten el puesto) */
export const ranked = <T extends { points: number }>(rows: T[]) => {
    let rank = 0;
    return rows.map((row, index) => {
        if (index === 0 || row.points !== rows[index - 1].points) rank = index + 1;
        return { ...row, rank };
    });
};

/**
 * Filas que se muestran de una tabla larga: los 3 primeros y los que están alrededor de la tuya (uno arriba y uno
 * abajo). Entre los dos grupos va un hueco con cuántos quedan escondidos.
 */
export const tableWindow = <T>(rows: T[], mine: number, top = 3, around = 1): (T | { gap: number })[] => {
    if (mine < 0 || mine <= top + around) return rows.slice(0, Math.max(top, mine + around + 1));
    const start = Math.max(top, mine - around);
    const end = Math.min(rows.length, mine + around + 1);
    const out: (T | { gap: number })[] = rows.slice(0, top);
    if (start > top) out.push({ gap: start - top });
    return [...out, ...rows.slice(start, end)];
};

export const isGap = <T>(row: T | { gap: number }): row is { gap: number } => typeof row === 'object' && row !== null && 'gap' in row && Object.keys(row).length === 1;

// ---------------------------------------------------------------- cierres de hoy

export interface LockGroup {
    at: number;
    gamePk: number;
    players: FantasyPlayer[];
}

/** Peloteros del equipo que todavía no se cierran, agrupados por la hora de su juego (de la más cercana a la más lejana) */
export const lockGroups = (day: FantasyDay, entry: Pick<DayEntry, 'lineup'>, now = Date.now()): LockGroup[] => {
    const groups = new Map<number, LockGroup>();
    for (const id of entry.lineup) {
        const player = day.players.find((item) => item.id === id);
        const game = player ? day.games.find((item) => item.gamePk === player.gamePk) : undefined;
        if (!player || !game || gameStarted(game, now)) continue;
        const at = lockTime(game);
        if (!Number.isFinite(at)) continue;
        const group = groups.get(game.gamePk) ?? { at, gamePk: game.gamePk, players: [] };
        group.players.push(player);
        groups.set(game.gamePk, group);
    }
    return [...groups.values()].sort((a, b) => a.at - b.at || a.gamePk - b.gamePk);
};

/** Primer juego del día que todavía no empieza (ahí se cierra lo primero) */
export const nextGame = (day: FantasyDay, now = Date.now()) =>
    day.games.filter((game) => !game.startTimeTBD && !gameStarted(game, now)).sort((a, b) => Date.parse(a.date) - Date.parse(b.date))[0] ?? null;

// ---------------------------------------------------------------- forma de los equipos (pronósticos)

export interface Streak {
    won: boolean;
    n: number;
}

/** «W3» / «L1» de MLB → racha (null si no hay) */
export const streakOf = (code: string | null | undefined): Streak | null => {
    const match = /^([WL])(\d+)$/.exec(String(code ?? '').trim());
    return match ? { won: match[1] === 'W', n: Number(match[2]) } : null;
};

export interface TeamForm {
    wins: number;
    losses: number;
    last10: { wins: number; losses: number } | null;
    streak: Streak | null;
    runDiff: number | null;
}

/** Filas de la fase vigente de las posiciones PRO (LIDOM), o todas las de los grupos (Clásico, Serie del Caribe) */
export const standingRows = (standings: ProStandings | undefined): ProStandingRow[] => {
    if (!standings) return [];
    if (standings.type === 'lidom') return standings[standings.activePhase] ?? standings.regular ?? [];
    if (standings.type === 'wbc') return Object.values(standings.pools).flat();
    return standings.teams;
};

export const teamFormOf = (rows: ProStandingRow[]): Map<number, TeamForm> =>
    new Map(
        rows.map((row) => [
            row.team.id,
            {
                wins: row.wins,
                losses: row.losses,
                last10: row.lastTen ? { wins: row.lastTen.wins, losses: row.lastTen.losses } : null,
                streak: streakOf(row.streak),
                runDiff: row.pro?.runDiff ?? (row.runsScored !== null && row.runsScored !== undefined && row.runsAllowed !== null && row.runsAllowed !== undefined ? row.runsScored - row.runsAllowed : null)
            }
        ])
    );

const pctOf = (record: { wins: number; losses: number } | null | undefined) => (record && record.wins + record.losses > 0 ? record.wins / (record.wins + record.losses) : null);

/** Qué lado tiene el mejor valor (null si empatan o falta el dato) */
export const betterSide = (away: number | null | undefined, home: number | null | undefined): 'away' | 'home' | null => {
    if (away === null || away === undefined || home === null || home === undefined || away === home) return null;
    return away > home ? 'away' : 'home';
};

export const formCompare = (away: TeamForm | undefined, home: TeamForm | undefined) => ({
    record: betterSide(pctOf(away), pctOf(home)),
    last10: betterSide(pctOf(away?.last10), pctOf(home?.last10)),
    streak: betterSide(away?.streak ? (away.streak.won ? away.streak.n : -away.streak.n) : null, home?.streak ? (home.streak.won ? home.streak.n : -home.streak.n) : null),
    runDiff: betterSide(away?.runDiff, home?.runDiff)
});

// ---------------------------------------------------------------- líneas de la temporada

export interface SeasonPoint {
    date: string;
    total: number;
}

/**
 * Las líneas de la temporada sobre las mismas fechas: cada serie por día o acumulada. Un día que una serie no jugó
 * queda en null (por día) o repite lo que llevaba (acumulado).
 */
export const alignSeries = (series: Record<string, SeasonPoint[]>, mode: 'daily' | 'cumulative') => {
    const dates = [...new Set(Object.values(series).flatMap((list) => list.map((point) => point.date)))].sort();
    const out: Record<string, (number | null)[]> = {};
    for (const [id, list] of Object.entries(series)) {
        const byDate = new Map(list.map((point) => [point.date, point.total]));
        let sum = 0;
        let started = false;
        out[id] = dates.map((date) => {
            const value = byDate.get(date);
            if (mode === 'daily') return value === undefined ? null : round1(value);
            if (value !== undefined) {
                sum += value;
                started = true;
            }
            return started ? round1(sum) : null;
        });
    }
    return { dates, values: out };
};

// ---------------------------------------------------------------- comparar dos equipos

export interface LineupItem {
    id: number;
    name: string;
    teamId: number;
    points: number;
    /** Con la corona si es el capitán */
    score: number;
    captain: boolean;
}

export type CompareRow = { kind: 'common'; left: LineupItem; right: LineupItem; diff: number } | { kind: 'pair'; left: LineupItem | null; right: LineupItem | null; diff: number };

/**
 * Dos equipos frente a frente: primero los peloteros que tienen los dos (la diferencia es solo la corona) y después
 * los distintos, emparejados de mayor a menor. `diff` es lo que el de la izquierda le saca al de la derecha.
 */
export const compareLineups = (left: LineupItem[], right: LineupItem[]): { common: CompareRow[]; pairs: CompareRow[] } => {
    const rightIds = new Set(right.map((item) => item.id));
    const leftIds = new Set(left.map((item) => item.id));
    const desc = (a: LineupItem, b: LineupItem) => b.score - a.score || a.id - b.id;
    const common: CompareRow[] = left
        .filter((item) => rightIds.has(item.id))
        .sort(desc)
        .map((item) => {
            const other = right.find((value) => value.id === item.id)!;
            return { kind: 'common' as const, left: item, right: other, diff: round1(item.score - other.score) };
        });
    const onlyLeft = left.filter((item) => !rightIds.has(item.id)).sort(desc);
    const onlyRight = right.filter((item) => !leftIds.has(item.id)).sort(desc);
    const pairs: CompareRow[] = Array.from({ length: Math.max(onlyLeft.length, onlyRight.length) }, (_, index) => {
        const a = onlyLeft[index] ?? null;
        const b = onlyRight[index] ?? null;
        return { kind: 'pair' as const, left: a, right: b, diff: round1((a?.score ?? 0) - (b?.score ?? 0)) };
    });
    return { common, pairs };
};

// ---------------------------------------------------------------- repetición de un juego jugada a jugada

export interface ReplayAtBat {
    i: number;
    inning: number;
    top: boolean;
    complete: boolean;
    event: string | null;
    rbi: number;
    outs: number | null;
    away: number | null;
    home: number | null;
    desc: string;
    batter: { id: number; name: string };
    pitcher: { id: number; name: string };
}

export interface ReplayPlay {
    i: number;
    runners: { id?: number; scored?: true; earned?: boolean; pitcher?: number; event?: string; out?: true }[];
}

export interface ReplayStep {
    atBat: ReplayAtBat;
    /** Lo que sumó (o restó) cada pelotero en esta jugada y por qué */
    changes: { id: number; pts: number; keys: PartKey[] }[];
    /** Puntos acumulados de cada pelotero al terminar la jugada */
    totals: Record<number, number>;
    /** Partes acumuladas (para los chips «1B ×2 = 6») */
    parts: Record<number, Partial<Record<PartKey, number>>>;
    /** Victoria y salvado, al final del juego */
    final?: boolean;
}

const HIT_EVENTS: Record<string, PartKey> = { single: 'single', double: 'double', triple: 'triple', home_run: 'homeRun' };
const WALK_EVENTS = new Set(['walk', 'intent_walk']);
const K_EVENTS = new Set(['strikeout', 'strikeout_double_play', 'strikeout_triple_play']);

/**
 * Un juego jugada a jugada en puntos de fantasy, con la misma regla del box score: hits, bases por bolas, golpeados,
 * ponches e impulsadas del bateador; carreras y robos de quien corre; outs, ponches, hits, bases por bolas y carreras
 * limpias (del lanzador responsable) del que lanza; al final, victoria y salvado. Solo deja las jugadas donde
 * intervino alguno de `ids` (probado contra el box: mismos puntos).
 */
export const replaySteps = (
    atBats: ReplayAtBat[],
    plays: ReplayPlay[],
    decisions: { winner?: { id: number } | null; save?: { id: number } | null } | null | undefined,
    scoring: Scoring,
    ids: number[]
): ReplayStep[] => {
    const wanted = new Set(ids);
    const totals: Record<number, number> = {};
    const parts: Record<number, Partial<Record<PartKey, number>>> = {};
    const byIndex = new Map(plays.map((play) => [play.i, play]));
    const steps: ReplayStep[] = [];
    const snapshot = () => ({ totals: { ...totals }, parts: Object.fromEntries(Object.entries(parts).map(([id, value]) => [id, { ...value }])) });

    for (const atBat of [...atBats].sort((a, b) => a.i - b.i)) {
        const changes = new Map<number, { pts: number; keys: PartKey[] }>();
        const add = (id: number | undefined, key: PartKey, pts: number | undefined) => {
            if (!id || !wanted.has(id) || !pts) return;
            totals[id] = round1((totals[id] ?? 0) + pts);
            parts[id] = { ...parts[id], [key]: (parts[id]?.[key] ?? 0) + 1 };
            const change = changes.get(id) ?? { pts: 0, keys: [] };
            change.pts = round1(change.pts + pts);
            if (!change.keys.includes(key)) change.keys.push(key);
            changes.set(id, change);
        };
        const event = atBat.complete ? atBat.event : null;
        if (event) {
            const hit = HIT_EVENTS[event];
            if (hit) {
                add(atBat.batter.id, hit, scoring.batter[hit]);
                add(atBat.pitcher.id, 'hit', scoring.pitcher.hit);
            }
            if (WALK_EVENTS.has(event)) {
                add(atBat.batter.id, 'walk', scoring.batter.walk);
                add(atBat.pitcher.id, 'walk', scoring.pitcher.walk);
            }
            if (event === 'hit_by_pitch') add(atBat.batter.id, 'hitByPitch', scoring.batter.hitByPitch);
            if (K_EVENTS.has(event)) {
                add(atBat.batter.id, 'strikeOut', scoring.batter.strikeOut);
                add(atBat.pitcher.id, 'strikeOut', scoring.pitcher.strikeOut);
            }
            for (let n = 0; n < (atBat.rbi || 0); n++) add(atBat.batter.id, 'rbi', scoring.batter.rbi);
        }
        for (const runner of byIndex.get(atBat.i)?.runners ?? []) {
            if (runner.scored) {
                add(runner.id, 'run', scoring.batter.run);
                if (runner.earned) add(runner.pitcher ?? atBat.pitcher.id, 'earnedRun', scoring.pitcher.earnedRun);
            }
            if (/^stolen_base/.test(runner.event ?? '')) add(runner.id, 'stolenBase', scoring.batter.stolenBase);
            if (runner.out) add(atBat.pitcher.id, 'out', scoring.pitcher.out);
        }
        const involved = wanted.has(atBat.batter.id) || wanted.has(atBat.pitcher.id) || changes.size > 0;
        if (involved) steps.push({ atBat, changes: [...changes.entries()].map(([id, change]) => ({ id, ...change })), ...snapshot() });
    }
    // Victoria y salvado al final
    const last = atBats[atBats.length - 1];
    if (last) {
        const changes: ReplayStep['changes'] = [];
        for (const [person, key] of [
            [decisions?.winner, 'win'],
            [decisions?.save, 'save']
        ] as const) {
            const pts = scoring.pitcher[key];
            if (!person || !wanted.has(person.id) || !pts) continue;
            totals[person.id] = round1((totals[person.id] ?? 0) + pts);
            parts[person.id] = { ...parts[person.id], [key]: (parts[person.id]?.[key] ?? 0) + 1 };
            changes.push({ id: person.id, pts, keys: [key] });
        }
        if (changes.length) steps.push({ atBat: last, changes, ...snapshot(), final: true });
    }
    return steps;
};

/** Partes acumuladas de un paso con su valor (para los chips) */
export const replayParts = (counts: Partial<Record<PartKey, number>> | undefined, role: 'B' | 'P', scoring: Scoring): PointPart[] => {
    const order: PartKey[] = role === 'P' ? ['out', 'strikeOut', 'win', 'save', 'earnedRun', 'hit', 'walk'] : ['single', 'double', 'triple', 'homeRun', 'run', 'rbi', 'walk', 'hitByPitch', 'stolenBase', 'strikeOut'];
    const table = (role === 'P' ? scoring.pitcher : scoring.batter) as Record<string, number>;
    return order
        .filter((key) => (counts?.[key] ?? 0) > 0 && typeof table[key] === 'number')
        .map((key) => ({ key, count: counts![key]!, per: table[key], pts: round1(counts![key]! * table[key]) }));
};

// ---------------------------------------------------------------- tabla del día (equipos de todos, sin mostrarlos)

export interface DayRow {
    userId: string;
    name: string | null;
    points: number;
    team: number;
    picks: number;
}

/** Puntos del día de cada uno con el equipo que contaba al empezar cada juego (lo cambiado después no cuenta) */
export const dayRanking = (day: FantasyDay, rivals: Rival[]): (DayRow & { rank: number })[] =>
    ranked(
        rivals
            .map((rival) => {
                const entry = effectiveEntry(day, rival.entry);
                const team = teamPoints(day, entry);
                const picks = pickPoints(day, entry);
                return { userId: rival.userId, name: rival.name, team, picks, points: round1(team + picks) };
            })
            .sort((a, b) => b.points - a.points || a.userId.localeCompare(b.userId))
    );

const retry = (failureCount: number, error: Error) => !(error instanceof ApiError && [400, 404, 503].includes(error.status)) && failureCount < 2;

/** Equipos de todos en un día (o de una liga privada), directo de Supabase como la tabla del Lite */
export const useDayRivals = (league: LeagueId, date: string | undefined, members: string[] | undefined, live: boolean, enabled = true) =>
    useQuery({
        queryKey: ['pro', 'fantasy-day-rivals', league, date ?? '', members ? [...members].sort().join(',') : 'todos'],
        queryFn: () => dayEntries(league, date!, members),
        enabled: enabled && !!date && (!members || members.length > 0),
        staleTime: 30 * SECOND,
        refetchInterval: live ? 30 * SECOND : false,
        retry: 1
    });

// ---------------------------------------------------------------- servidor: alineaciones y detalle de un fanático

const getJson = async <T>(path: string, signal?: AbortSignal): Promise<T> => {
    const response = await fetch(path, { signal, headers: { Accept: 'application/json' } }).catch((error: Error) => {
        if (error.name === 'AbortError') throw error;
        throw new ApiError(error.message, typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'network');
    });
    if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new ApiError(`HTTP ${response.status}`, typeof body.error === 'string' ? body.error : 'internal_error', response.status);
    }
    return (await response.json()) as T;
};

/** De dónde sale una lista: la publicada por el equipo o la esperada (la del último juego); null sin lista */
export type LineupSource = 'official' | 'expected' | null;

export interface DayLineups {
    league: LeagueId;
    date: string;
    /** `source` lo manda el servidor nuevo; sin él, cada lista es la publicada */
    games: { gamePk: number; state: string; away: number[] | null; home: number[] | null; source?: { away: LineupSource; home: LineupSource } }[];
    /** Juegos con al menos una alineación publicada */
    posted: number;
    updatedAt: string;
}

const sourceOf = (game: DayLineups['games'][number], side: 'away' | 'home'): LineupSource => (game[side]?.length ? (game.source?.[side] ?? 'official') : null);

/**
 * Cómo llega cada bateador según las alineaciones (para cuando el día no trae `status`): en la publicada, «Confirmado»;
 * en la esperada (la del último juego de su equipo), «Esperado»; si su equipo ya tiene lista y no está, «Banca».
 */
export const lineupStatuses = (day: Pick<FantasyDay, 'games' | 'players'> | undefined, lineups: DayLineups | null | undefined) => {
    const out = new Map<number, PlayerStatus>();
    for (const game of lineups?.games ?? []) {
        const dayGame = day?.games.find((item) => item.gamePk === game.gamePk);
        if (!dayGame) continue;
        for (const side of ['away', 'home'] as const) {
            const source = sourceOf(game, side);
            if (!source || !dayGame[side]) continue;
            const list = game[side] ?? [];
            for (const player of day?.players ?? []) {
                if (player.role === 'B' && player.teamId === dayGame[side].id) out.set(player.id, list.includes(player.id) ? (source === 'official' ? 'confirmed' : 'expected') : 'bench');
            }
        }
    }
    return out;
};

/** Alineaciones del día según MLB (chip «Titular»): llegan cuando cada equipo las publica */
export const useFantasyLineups = (league: LeagueId, date: string | undefined, enabled = true) =>
    useQuery({
        queryKey: ['pro', 'fantasy-lineups', league, date ?? 'hoy'],
        queryFn: ({ signal }) => getJson<DayLineups>(`/api/v2/pro/fantasy/lineups?league=${league}${date ? `&date=${date}` : ''}`, signal),
        enabled,
        staleTime: MINUTE,
        refetchInterval: (query) => (query.state.data?.games.some((game) => game.state === 'preview' && (!game.away || !game.home)) ? 2 * MINUTE : false),
        retry
    });

/** Titulares confirmados del día: ids de las alineaciones publicadas (las esperadas no cuentan) */
export const startersOf = (lineups: DayLineups | undefined) => new Set((lineups?.games ?? []).flatMap((game) => (['away', 'home'] as const).flatMap((side) => (sourceOf(game, side) === 'official' ? (game[side] ?? []) : []))));

export interface FanLineupItem {
    id: number;
    name: string;
    teamId: number;
    role: 'B' | 'P';
    pos: string;
    gamePk: number;
    played: boolean;
    line: FantasyLine | null;
    points: number;
    score: number;
    captain: boolean;
}

export interface FanDetailGame {
    gamePk: number;
    date: string;
    state: 'preview' | 'live' | 'final';
    venue: string | null;
    away: { id: number; score: number | null; isWinner: boolean };
    home: { id: number; score: number | null; isWinner: boolean };
}

export interface FanDetailDay {
    date: string;
    started: boolean;
    final: boolean;
    live: boolean;
    team: number;
    picks: number;
    total: number;
    /** Solo los peloteros de juegos que ya empezaron */
    lineup: FanLineupItem[];
    /** Peloteros escondidos (su juego no ha empezado) */
    hidden: number;
    captainHidden: boolean;
    pickList: { gamePk: number; teamId: number; result: 'win' | 'loss' | 'pending' }[];
    picksHidden: number;
    games: FanDetailGame[];
}

export interface FanDetail {
    userId: string;
    league: LeagueId;
    name: string | null;
    players: { id: number; name: string; teamId: number; role: 'B' | 'P'; pos: string; days: number; points: number; base: number; captainDays: number }[];
    captains: { id: number; name: string; teamId: number; pos: string; days: number; bonus: number }[];
    byTeam: { teamId: number; points: number }[];
    picks: { points: number; made: number; won: number };
    teams: Record<string, { id: number; abbrev: string; color: string; logo: string }>;
    /** Del más reciente al más viejo */
    days: FanDetailDay[];
    live: boolean;
    partial: boolean;
    updatedAt: string;
}

/** Temporada de un fanático en detalle (perfil PRO y «Comparar conmigo») */
export const useFanDetail = (userId: string | null | undefined, league: LeagueId, enabled = true) =>
    useQuery({
        queryKey: ['pro', 'fan-detail', league, userId ?? ''],
        queryFn: ({ signal }) => getJson<FanDetail>(`/api/v2/pro/fantasy/fan/${encodeURIComponent(userId!)}/detail?league=${league}`, signal),
        enabled: enabled && !!userId,
        staleTime: MINUTE,
        refetchInterval: (query) => (query.state.data?.partial ? 15 * SECOND : query.state.data?.live ? MINUTE : false),
        retry
    });

// ---------------------------------------------------------------- números de la temporada para escoger

/** Con menos de estos juegos por equipo se escoge con los números de la temporada anterior */
export const SCOUT_MIN_GAMES = 5;

/** Juegos por equipo en la temporada: el pelotero que más ha jugado */
export const teamGamesOf = (rows: Pick<PlayerRow, 'g'>[]) => rows.reduce((max, row) => Math.max(max, row.g || 0), 0);

/**
 * Números para escoger: los de la temporada en curso o, si todavía lleva menos de 5 juegos por equipo, los de la
 * anterior (y se avisa). Sin datos de un pelotero, su promedio es null (nunca se inventa).
 */
export const useScoutSeason = (league: LeagueId) => {
    const current = usePlayers(league);
    const teamGames = teamGamesOf(current.data?.players ?? []);
    const useBefore = !!current.data && !current.data.isPreviousSeason && teamGames < SCOUT_MIN_GAMES;
    // Sin temporada anterior es la misma consulta de la actual (no pide nada más)
    const before = usePlayers(league, useBefore ? current.data!.season - 1 : undefined);
    const source = useBefore ? before : current;
    const rows = useMemo(() => new Map((source.data?.players ?? []).map((row) => [row.id, row])), [source.data]);
    return {
        rows,
        season: source.data?.season ?? null,
        currentSeason: current.data?.season ?? null,
        previous: useBefore || !!current.data?.isPreviousSeason,
        teamGames,
        isPending: current.isPending || (useBefore && before.isPending),
        isError: source.isError
    };
};

// ---------------------------------------------------------------- guardado en la cuenta

export type SaveStatus = 'saved' | 'saving' | 'offline' | 'pending' | 'closed' | 'empty';

const SAVE_CHECK_MS = 2500;
const SAVE_RETRY_MS = 15000;
const SAVE_TRIES = 4;

/**
 * Si lo de este teléfono ya está en la cuenta: después de cada cambio se lee de vuelta la hora guardada en Supabase.
 * Sin red queda «se sube al volver la conexión» y, al volver, se sincroniza y se mira otra vez. Los días pasados ya no
 * se pueden cambiar (la base solo acepta de hoy en adelante): «closed».
 */
export const useSaveStatus = (league: LeagueId, date: string | undefined, entry: Pick<DayEntry, 'savedAt'>, userId: string | null | undefined, today: string | null) => {
    const [status, setStatus] = useState<SaveStatus>('empty');
    const tries = useRef(0);
    const savedAt = entry.savedAt;
    const closed = !!date && !!today && date < today;

    const check = useCallback(async () => {
        if (!userId || !date || !savedAt) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            setStatus('offline');
            return;
        }
        try {
            const rows = await rest<{ saved_at: number }[]>(`fantasy_entries?user_id=eq.${userId}&league=eq.${encodeURIComponent(league)}&day=eq.${date}&select=saved_at&limit=1`);
            if (Number(rows?.[0]?.saved_at ?? 0) >= savedAt) {
                setStatus('saved');
                return;
            }
            setStatus('pending');
        } catch (error) {
            setStatus(error instanceof AccountError && error.code === 'network' ? 'offline' : 'pending');
        }
        tries.current += 1;
    }, [league, date, savedAt, userId]);

    useEffect(() => {
        tries.current = 0;
        if (closed) {
            setStatus('closed');
            return;
        }
        if (!savedAt || !userId) {
            setStatus('empty');
            return;
        }
        setStatus('saving');
        let timer = window.setTimeout(function again() {
            check().then(() => {
                if (tries.current > 0 && tries.current < SAVE_TRIES) timer = window.setTimeout(again, SAVE_RETRY_MS);
            });
        }, SAVE_CHECK_MS);
        return () => window.clearTimeout(timer);
    }, [closed, savedAt, userId, check]);

    // Volvió la conexión: se sube lo pendiente y se mira otra vez
    useEffect(() => {
        if (closed || !savedAt || !userId) return;
        const online = () => {
            setStatus('saving');
            syncFantasy()
                .catch(() => undefined)
                .then(() => check());
        };
        const offline = () => setStatus('offline');
        window.addEventListener('online', online);
        window.addEventListener('offline', offline);
        return () => {
            window.removeEventListener('online', online);
            window.removeEventListener('offline', offline);
        };
    }, [closed, savedAt, userId, check]);

    return status;
};

// ---------------------------------------------------------------- ligas privadas (Supabase)

export interface LeagueMember {
    userId: string;
    name: string | null;
    joinedAt: string | null;
}

export interface LeagueInfo {
    id: string;
    name: string;
    code: string;
    owner: string | null;
    createdAt: string | null;
    members: LeagueMember[];
}

interface LeagueRow {
    league: { id: string; name: string; code: string; owner: string | null; created_at: string | null; league_members: { user_id: string; joined_at: string | null }[] } | null;
}

/** Mis ligas con sus miembros (y sus nombres), quién la creó y cuándo */
export const fetchLeaguesPro = async (userId: string): Promise<LeagueInfo[]> => {
    const rows = await rest<LeagueRow[]>(`league_members?user_id=eq.${userId}&select=league:leagues(id,name,code,owner,created_at,league_members(user_id,joined_at))`);
    const leagues = (rows || []).map((row) => row.league).filter((league): league is NonNullable<LeagueRow['league']> => !!league);
    const ids = [...new Set(leagues.flatMap((league) => league.league_members.map((member) => member.user_id)))];
    const names = new Map<string, string | null>();
    for (let index = 0; index < ids.length; index += 100) {
        const chunk = ids.slice(index, index + 100);
        const profiles = await rest<{ id: string; display_name: string | null }[]>(`profiles?id=in.(${chunk.join(',')})&select=id,display_name`).catch(() => []);
        for (const profile of profiles || []) names.set(profile.id, profile.display_name);
    }
    return leagues.map((league) => ({
        id: league.id,
        name: league.name,
        code: league.code,
        owner: league.owner,
        createdAt: league.created_at,
        members: league.league_members
            .map((member) => ({ userId: member.user_id, name: names.get(member.user_id) ?? null, joinedAt: member.joined_at }))
            .sort((a, b) => String(a.joinedAt ?? '').localeCompare(String(b.joinedAt ?? '')))
    }));
};

export const leaguesKey = (userId: string | null | undefined) => ['pro', 'fantasy-leagues', userId ?? ''] as const;

export const useLeaguesPro = (userId: string | null | undefined, enabled = true) =>
    useQuery({
        queryKey: leaguesKey(userId),
        queryFn: () => fetchLeaguesPro(userId!),
        enabled: enabled && !!userId,
        staleTime: MINUTE,
        retry: 1
    });

/** Salir de una liga (la base deja borrar solo la fila propia) */
export const leaveLeague = (leagueId: string, userId: string) => rest(`league_members?league_id=eq.${leagueId}&user_id=eq.${userId}`, { method: 'DELETE' });

// ---------------------------------------------------------------- ayudas de la vista

/** Un pelotero ya no se puede cambiar (su juego empezó) */
export const lockedNow = (day: FantasyDay, player: Pick<FantasyPlayer, 'gamePk'>, now = Date.now()) => isLocked(day, player, now);

/** Apellido para frases cortas («Lester», «De Los Santos»: el compuesto va entero, sin «Jr.») */
export const surname = (name: string) => {
    const parts = name.trim().split(/\s+/).filter((part) => !/^(jr\.?|sr\.?|ii|iii|iv)$/i.test(part));
    if (parts.length < 2) return name;
    const rest = parts.slice(1);
    const lower = rest.map((part) => part.toLowerCase());
    const join = lower.findIndex((part) => ['de', 'del', 'la', 'los', 'las'].includes(part));
    return join >= 0 ? rest.slice(join).join(' ') : rest[rest.length - 1];
};

/** Apellidos para una frase, con el nombre entero cuando dos comparten apellido («Francisco Mejía y J.C. Mejía») */
export const shortNames = (names: string[]) => {
    const counts = new Map<string, number>();
    for (const name of names) {
        const key = surname(name).toLowerCase();
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return names.map((name) => ((counts.get(surname(name).toLowerCase()) ?? 0) > 1 ? name : surname(name)));
};

/** Día ± n días (YYYY-MM-DD) */
export const shiftDate = (day: string, days: number) => new Date(Date.parse(`${day}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

// ---------------------------------------------------------------- lo que cambió entre dos lecturas

export interface PartChange {
    key: PartKey;
    /** Cuántos más que en la lectura anterior */
    count: number;
    /** Puntos que trajo eso */
    pts: number;
}

/** Partes que subieron entre dos lecturas, de la que más pesa a la que menos (un jonrón: «HR», «C», «CI») */
export const partsDelta = (before: PointPart[], after: PointPart[]): PartChange[] =>
    after
        .map((part) => {
            const count = part.count - (before.find((item) => item.key === part.key)?.count ?? 0);
            return { key: part.key, count, pts: round1(count * part.per) };
        })
        .filter((item) => item.count > 0)
        .sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts));

/** La jugada del chip flotante: la parte que más pesa en el sentido del cambio («+14 HR», «−1 K») */
export const headlinePart = (changes: PartChange[], delta: number) => changes.find((item) => Math.sign(item.pts) === Math.sign(delta)) ?? changes[0] ?? null;

// ---------------------------------------------------------------- últimos 5 juegos

export interface RecentGame {
    date: string;
    gamePk: number;
    pts: number;
    /** Temporada de MLB (2025 = la 2025-26); solo llega del juego a juego de MLB */
    season?: number | null;
}

export interface RecentForm {
    league: LeagueId;
    date: string;
    season: number;
    players: Record<string, RecentGame[]>;
    partial: boolean;
    updatedAt: string;
}

/**
 * Últimos 5 juegos de cada pelotero: los del fantasy (puntos de los días ya calculados) y los del juego a juego de
 * MLB (esta temporada y la anterior), sin repetir un juego (manda el del fantasy), del más reciente al más viejo.
 */
export const mergeRecent = (fantasy: Record<string, RecentGame[]> | undefined, mlb: Record<string, RecentGame[]> | undefined, limit = 5): Record<string, RecentGame[]> => {
    const out: Record<string, RecentGame[]> = {};
    for (const id of new Set([...Object.keys(fantasy ?? {}), ...Object.keys(mlb ?? {})])) {
        const seen = new Set<number>();
        const list = [...(fantasy?.[id] ?? []), ...(mlb?.[id] ?? [])].filter((item) => {
            if (seen.has(item.gamePk)) return false;
            seen.add(item.gamePk);
            return true;
        });
        out[id] = list.sort((a, b) => b.date.localeCompare(a.date) || b.gamePk - a.gamePk).slice(0, limit);
    }
    return out;
};

/** Promedio de los últimos juegos (null sin juegos) */
export const recentAverage = (items: RecentGame[] | undefined) => (items?.length ? round1(items.reduce((sum, item) => sum + item.pts, 0) / items.length) : null);

/** Últimos 5 de cada pelotero del día según MLB (juego a juego; con la temporada anterior si en esta van menos de 5) */
export const useRecentForm = (league: LeagueId, date: string | undefined, enabled = true) =>
    useQuery({
        queryKey: ['pro', 'fantasy-recent', league, date ?? 'hoy'],
        queryFn: ({ signal }) => getJson<RecentForm>(`/api/v2/pro/fantasy/recent?league=${league}${date ? `&date=${date}` : ''}`, signal),
        enabled,
        staleTime: 30 * MINUTE,
        refetchInterval: (query) => (query.state.data?.partial ? MINUTE : false),
        retry
    });

// ---------------------------------------------------------------- forma de un equipo antes de un juego

/**
 * Récord, últimos 10, racha y diferencia de carreras de un equipo ANTES de un juego: con los juegos terminados de la
 * misma fase que empezaron antes (así un juego ya jugado no se cuenta a sí mismo). null si el juego no está.
 */
export const formBefore = (games: CalendarGame[], teamId: number, gamePk: number): TeamForm | null => {
    const target = games.find((game) => game.gamePk === gamePk);
    if (!target) return null;
    const start = Date.parse(target.date);
    const played = games
        .filter(
            (game) =>
                game.gamePk !== gamePk &&
                game.state === 'final' &&
                (target.phase === null || game.phase === target.phase) &&
                Date.parse(game.date) < start &&
                (game.away.id === teamId || game.home.id === teamId) &&
                game.away.score !== null &&
                game.home.score !== null
        )
        .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
    let wins = 0;
    let losses = 0;
    let runDiff = 0;
    const results: boolean[] = [];
    for (const game of played) {
        const home = game.home.id === teamId;
        const mine = home ? game.home : game.away;
        const rival = home ? game.away : game.home;
        const won = mine.isWinner ?? (mine.score ?? 0) > (rival.score ?? 0);
        if (won) wins += 1;
        else losses += 1;
        runDiff += (mine.score ?? 0) - (rival.score ?? 0);
        results.push(won);
    }
    const last = results.slice(-10);
    let n = 0;
    for (let index = results.length - 1; index >= 0 && results[index] === results[results.length - 1]; index--) n += 1;
    return {
        wins,
        losses,
        last10: last.length ? { wins: last.filter(Boolean).length, losses: last.filter((won) => !won).length } : null,
        streak: results.length ? { won: results[results.length - 1], n } : null,
        runDiff
    };
};

// ---------------------------------------------------------------- compartir y ligas

/** Qué día se comparte: el primero de la lista en que ya empezó un juego de tu equipo (el elegido o el anterior) */
export const shareDayOf = <T extends { day: FantasyDay; entry: Pick<DayEntry, 'lineup'> }>(options: (T | null | undefined)[], now = Date.now()): T | null =>
    options.find(
        (item): item is T =>
            !!item &&
            item.entry.lineup.some((id) => {
                const player = item.day.players.find((value) => value.id === id);
                const game = player ? item.day.games.find((value) => value.gamePk === player.gamePk) : undefined;
                return !!game && gameStarted(game, now);
            })
    ) ?? null;

/** Tu puesto dentro de una lista (los empates comparten puesto); null si no estás */
export const rankAmong = (rows: { userId: string; points: number }[], userId: string) => ranked([...rows].sort((a, b) => b.points - a.points)).find((row) => row.userId === userId)?.rank ?? null;

// ---------------------------------------------------------------- «Tu temporada»

/** Eje de puntos por día: de 0 a un tope redondo con aire arriba (de 50 en 50; de 100 en 100 pasados los 300) */
export const pointsAxis = (max: number) => {
    const step = max > 300 ? 100 : 50;
    const top = Math.max(step * 2, Math.ceil((Math.max(0, max) + step / 2) / step) * step);
    return { domain: [0, top] as [number, number], ticks: Array.from({ length: top / step + 1 }, (_, index) => index * step) };
};

/** Días con juegos de la semana que viene (después de hoy), para el eje de «Tu temporada» */
export const upcomingGameDays = (games: Pick<CalendarGame, 'day' | 'state'>[], today: string, days = 7) => {
    const end = shiftDate(today, days);
    return [...new Set(games.filter((game) => game.day > today && game.day <= end && game.state !== 'cancelled' && game.state !== 'postponed').map((game) => game.day))].sort();
};

export interface SeasonTeamDaily {
    league: LeagueId;
    season: number;
    daily: { date: string; average: number; fans: number }[];
    live: boolean;
    partial: boolean;
    updatedAt: string;
}

/** Promedio de la liga por día solo con los puntos del equipo (sin pronósticos) */
export const useSeasonTeamDaily = (league: LeagueId, enabled = true) =>
    useQuery({
        queryKey: ['pro', 'fantasy-season-team', league],
        queryFn: ({ signal }) => getJson<SeasonTeamDaily>(`/api/v2/pro/fantasy/season-team?league=${league}`, signal),
        enabled,
        staleTime: MINUTE,
        refetchInterval: (query) => (query.state.data?.partial ? 15 * SECOND : query.state.data?.live ? MINUTE : 5 * MINUTE),
        retry
    });

export interface SeasonChartData {
    /** Fechas del eje: las jugadas, hoy y los días con juegos de la semana que viene */
    dates: string[];
    /** Tus puntos del equipo por fecha (null si no jugaste o todavía no se juega) */
    me: (number | null)[];
    /** Promedio de la liga por fecha */
    league: (number | null)[];
    /** Posición de hoy en el eje (-1 si hoy no está) */
    todayIndex: number;
    /** Tu último punto jugado (de ahí sale la línea punteada a la proyección) */
    last: { index: number; value: number } | null;
}

/**
 * Datos de la línea «Tu temporada»: tus puntos del equipo por día contra el promedio de la liga, con hoy (por
 * jugarse) y los días con juegos que vienen al final del eje.
 */
export const seasonChartOf = (mine: { date: string; team: number }[], league: { date: string; average: number }[], today: string | null, upcoming: string[]): SeasonChartData => {
    const played = [...new Set([...mine.map((item) => item.date), ...league.map((item) => item.date)])].filter((date) => !today || date <= today).sort();
    const dates = [...played, ...(today && !played.includes(today) ? [today] : []), ...upcoming.filter((date) => !today || date > today)];
    const byMine = new Map(mine.map((item) => [item.date, item.team]));
    const byLeague = new Map(league.map((item) => [item.date, item.average]));
    const me = dates.map((date) => (byMine.has(date) ? round1(byMine.get(date)!) : null));
    let last: SeasonChartData['last'] = null;
    me.forEach((value, index) => {
        if (value !== null) last = { index, value };
    });
    return { dates, me, league: dates.map((date) => byLeague.get(date) ?? null), todayIndex: today ? dates.indexOf(today) : -1, last };
};
