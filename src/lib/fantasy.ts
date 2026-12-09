// Fantasy de El Play: cada día armas tu equipo (5 bateadores y 1 lanzador de los juegos de ese día, máximo 2 por
// equipo, sin pasarte de los créditos del día, un capitán que suma ×1,5) y pronosticas quién gana cada juego. Cada pelotero se cierra cuando empieza su
// juego. Para jugar hace falta cuenta (Supabase): el equipo vive en la cuenta y el teléfono guarda una copia por usuario.
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { LeagueId, ScheduleGame } from '../types';
import { isNotPlayed, isOnHold, isSuspended } from './baseball';

export interface FantasyLine {
    [stat: string]: number | string;
}

export interface FantasyPlayer {
    id: number;
    name: string;
    teamId: number;
    gamePk: number;
    role: 'B' | 'P';
    pos: string;
    starter: boolean;
    played: boolean;
    line: FantasyLine | null;
    points: number;
    /** Créditos que cuesta ese día (solo los días que se juegan con créditos) */
    price?: number;
    /** Puntos que se esperan de él ese día (con lo de antes del día: no cambia mientras se juega) */
    proj?: number;
    /** Lanzador que abrió el último juego de su equipo: hoy le toca descansar */
    rest?: boolean;
    /** Lanzador de un juego por empezar: hace cuántos días abrió por última vez (si abrió en los 10 días anteriores) */
    startedAgo?: number;
    /** Lanzador de un juego por empezar: en cuántos juegos de los 10 días anteriores lanzó */
    outings?: number;
    // Lo que sigue lo agregó la versión 2 de las reglas: los días viejos (y la API de antes) no lo traen
    /** Rival del día; `home` = él juega en casa */
    opp?: { id: number; abbrev: string; home: boolean } | null;
    status?: PlayerStatus;
    /** Abridor estimado por la rotación (la liga no lo anunció): el servidor lo manda con status «probable» */
    estimated?: boolean;
    /** Puntos de fantasy de sus últimos 5 juegos, del más viejo al más nuevo (puede traer menos) */
    last5?: number[];
    season?: FantasySeasonLine | null;
    /** Su precio de hoy menos el del día de juego anterior (null si no se sabe) */
    priceDelta?: number | null;
}

/**
 * Bateadores: confirmed (en la alineación del día), expected (sin alineación todavía, pero abrió el último juego), bench.
 * Lanzadores: probable (abridor anunciado), resting (abrió en los últimos 4 días), bullpen. Cualquiera: postponed
 * (su juego se pospuso: suma 0 y hay que cambiarlo) y dnp (su juego terminó y no jugó).
 */
// «rotation» no viene del servidor: es el «probable» estimado por la rotación (estimated), con su propia etiqueta
export type PlayerStatus = 'confirmed' | 'expected' | 'bench' | 'probable' | 'rotation' | 'bullpen' | 'resting' | 'postponed' | 'dnp';

export interface FantasySeasonLine {
    avg?: string;
    ops?: string;
    hr?: number;
    era?: string;
    whip?: string;
    k?: number;
    g: number;
}

export interface FantasyGame extends ScheduleGame {
    state: ScheduleGame['state'];
    /** Primer lanzamiento (solo juegos empezados en vivo): con la hora por definir, ahí se cierra */
    firstPitch?: string;
    /** Reglas v2: el estado del juego en el fantasy (los pospuestos ya no desaparecen del día) */
    status?: 'scheduled' | 'live' | 'final' | 'postponed' | 'suspended';
    /** Reglas v2: ids de los abridores probables */
    probables?: { away: number | null; home: number | null };
}

export interface FantasyScoring {
    batter: Record<string, number>;
    pitcher: Record<string, number>;
}

/** Reglas del día que manda el servidor (versión 2); los días viejos no las traen y se usan las de siempre */
export interface FantasyRules {
    version: number;
    roster: { batters: number; pitchers: number };
    /** El tope por equipo de verdad ese día (sube los días con 1 o 2 juegos) */
    perTeam: number;
    /** Créditos del día; null = ese día no hay tope */
    budget: number | null;
    captain: number;
    picks: { points: number };
    scoring: FantasyScoring;
    prices: { min: number; max: number; step: number; noData: number; seasonWeights: number[]; frozen: boolean };
    lock: string;
    timezone: string;
}

export interface FantasyDay {
    league: LeagueId;
    date: string;
    games: FantasyGame[];
    teams: Record<string, { id: number; abbrev: string; color: string; logo: string }>;
    players: FantasyPlayer[];
    scoring: FantasyScoring;
    /** Días con créditos: presupuesto del equipo y rango de precios (el servidor pone los precios) */
    credits?: { budget: number; min: number; max: number };
    rules?: Partial<FantasyRules>;
    /** Faltó algo (un box score, los precios): se vuelve a pedir pronto */
    incomplete?: boolean;
}

/** Las reglas de siempre: sirven cuando el día no trae `rules` (la API de antes o una respuesta guardada) */
export const RULES = { batters: 5, pitchers: 1, perTeam: 2, captain: 1.5, pick: 10, budget: 50 };

/** Tabla de puntos con los nombres de las reglas v2 (la de antes decía hitByPitch y strikeOut) */
export const DEFAULT_SCORING: FantasyScoring = {
    batter: { single: 3, double: 5, triple: 8, homeRun: 10, run: 2, rbi: 2, walk: 2, hbp: 2, stolenBase: 5, strikeout: -1 },
    pitcher: { out: 1, strikeout: 2, win: 5, save: 5, earnedRun: -2, hit: -0.5, walk: -0.5 }
};
const SCORING_ALIASES: Record<string, string> = { hbp: 'hitByPitch', strikeout: 'strikeOut' };
const DEFAULT_PRICES = { min: 4, max: 12, step: 0.5, noData: 5, seasonWeights: [1, 0.5, 0.25, 0.125], frozen: true };

/** Las reglas del día, completas: lo que mande el servidor y, lo que no, lo de siempre */
export interface DayRules {
    batters: number;
    pitchers: number;
    perTeam: number;
    budget: number | null;
    captain: number;
    picks: number;
    scoring: FantasyScoring;
    prices: typeof DEFAULT_PRICES;
    timezone: string;
}

const finite = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);

const normalizeScoring = (...tables: (Partial<FantasyScoring> | undefined)[]): FantasyScoring => {
    const group = (role: keyof FantasyScoring) =>
        Object.fromEntries(
            Object.entries(DEFAULT_SCORING[role]).map(([key, fallback]) => {
                for (const table of tables) {
                    const source = table?.[role];
                    if (!source || typeof source !== 'object') continue;
                    const value = source[key] ?? (SCORING_ALIASES[key] ? source[SCORING_ALIASES[key]] : undefined);
                    if (typeof value === 'number' && Number.isFinite(value)) return [key, value];
                }
                return [key, fallback];
            })
        );
    return { batter: group('batter'), pitcher: group('pitcher') };
};

type RulesSource = Partial<Pick<FantasyDay, 'games' | 'credits' | 'scoring' | 'rules'>>;

/** Presupuesto del día (null si ese día no hay tope) */
export const budgetOf = (day: Pick<RulesSource, 'credits' | 'rules'> | null | undefined) => {
    const rules = day?.rules;
    if (rules && 'budget' in rules) return typeof rules.budget === 'number' && Number.isFinite(rules.budget) ? rules.budget : null;
    return day?.credits && Number.isFinite(day.credits.budget) ? day.credits.budget : null;
};

const rosterOf = (day: Pick<RulesSource, 'rules'> | null | undefined) => ({
    batters: finite(day?.rules?.roster?.batters, RULES.batters),
    pitchers: finite(day?.rules?.roster?.pitchers, RULES.pitchers)
});

/** Cupos del equipo (bateadores más lanzadores) */
export const rosterSize = (day: Pick<RulesSource, 'rules'> | null | undefined) => {
    const roster = rosterOf(day);
    return roster.batters + roster.pitchers;
};

export const rulesOf = (day: RulesSource | null | undefined): DayRules => {
    const rules = day?.rules ?? {};
    const roster = rosterOf(day);
    const prices: Partial<FantasyRules['prices']> = rules.prices ?? {};
    return {
        ...roster,
        perTeam: perTeamLimit(day),
        budget: budgetOf(day),
        captain: finite(rules.captain, RULES.captain),
        picks: finite(rules.picks?.points, RULES.pick),
        scoring: normalizeScoring(rules.scoring, day?.scoring),
        prices: {
            min: finite(prices.min, day?.credits?.min ?? DEFAULT_PRICES.min),
            max: finite(prices.max, day?.credits?.max ?? DEFAULT_PRICES.max),
            step: finite(prices.step, DEFAULT_PRICES.step),
            noData: finite(prices.noData, DEFAULT_PRICES.noData),
            seasonWeights: Array.isArray(prices.seasonWeights) && prices.seasonWeights.length ? prices.seasonWeights : DEFAULT_PRICES.seasonWeights,
            frozen: typeof prices.frozen === 'boolean' ? prices.frozen : DEFAULT_PRICES.frozen
        },
        timezone: typeof rules.timezone === 'string' && rules.timezone ? rules.timezone : 'America/Santo_Domingo'
    };
};

/**
 * Historial que escribe la base con su hora (supabase/2026-10-17-antitrampa.sql), en ms; 0 = de antes del arreglo.
 * players: tramos [entró, salió o null]; captain y picks: cambios [valor, cuándo].
 */
export interface EntryHistory {
    v: number;
    players: Record<string, [number, number | null][]>;
    captain?: [number | null, number][];
    picks?: Record<string, [number | null, number][]>;
}

export interface DayEntry {
    lineup: number[];
    captain: number | null;
    picks: Record<string, number>;
    savedAt: number;
    /** Solo en los equipos que vienen de Supabase */
    history?: EntryHistory | null;
    /** Cuando el día terminó: puntos finales (para el historial sin volver a pedir el día) */
    result?: { team: number; picks: number };
    /** savedAt de lo último que se subió a la cuenta (si es el de ahora, no hay nada por guardar) */
    syncedAt?: number;
    /** savedAt al que corresponde `history` en el equipo propio (cambiado después, el historial ya no está al día) */
    historyAt?: number;
}

// ---------------------------------------------------------------- datos del día (servidor)

export const fetchFantasyDay = async (league: LeagueId, date?: string, signal?: AbortSignal) => {
    const response = await fetch(`/api/v2/fantasy?league=${league}${date ? `&date=${date}` : ''}`, { signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`fantasy ${response.status}`);
    return (await response.json()) as FantasyDay;
};

const SECOND = 1000;
const MINUTE = 60 * SECOND;

/**
 * Cada cuánto se vuelve a pedir el día: cada 20 s con juegos en vivo y cada 30 s desde 15 min antes del próximo juego
 * (también si ya pasó su hora y sigue en previa), para que el cierre llegue a tiempo. Lejos del juego despierta al
 * entrar en esos 15 min, sin pasar de 15 min entre consultas.
 */
export const fantasyInterval = (day: FantasyDay | undefined, now = Date.now()): number | false => {
    if (!day) return false;
    if (day.games.some((game) => game.state === 'live' && !isPostponedGame(game))) return 20 * SECOND;
    const starts = day.games
        .filter((game) => game.state === 'preview' && !isOnHold(game, now) && !isPostponedGame(game))
        .map((game) => Date.parse(game.date))
        .filter(Number.isFinite);
    if (!starts.length) return false;
    const startsIn = Math.min(...starts) - now;
    if (startsIn <= 15 * MINUTE) return 30 * SECOND;
    return Math.min(startsIn - 15 * MINUTE, 15 * MINUTE);
};

/** Próxima hora de inicio que todavía no llega (ahí se cierran los peloteros de ese juego) */
export const nextLockAt = (day: FantasyDay | undefined, now = Date.now()) => {
    const upcoming = (day?.games ?? [])
        .filter((game) => !game.startTimeTBD && !isPostponedGame(game) && !gameStarted(game, now))
        .map((game) => Date.parse(game.date))
        .filter(Number.isFinite);
    return upcoming.length ? Math.min(...upcoming) : null;
};

// Al llegar la hora de un juego se vuelve a pintar quien usa el día: sus peloteros se ven cerrados aunque los datos no cambien
const useLockClock = (day: FantasyDay | undefined) => {
    const [tick, setTick] = useState(0);
    const next = nextLockAt(day);
    useEffect(() => {
        if (next === null) return;
        // setTimeout no aguanta esperas de semanas: si falta mucho se vuelve a calcular a las 6 h
        const timer = setTimeout(() => setTick((value) => value + 1), Math.min(Math.max(0, next - Date.now()) + 250, 6 * 60 * MINUTE));
        return () => clearTimeout(timer);
    }, [next, tick]);
};

export const useFantasyDay = (league: LeagueId, date?: string, enabled = true) => {
    const query = useQuery({
        queryKey: ['fantasy', league, date ?? 'hoy'],
        queryFn: ({ signal }) => fetchFantasyDay(league, date, signal),
        enabled,
        staleTime: 15000,
        refetchInterval: (query) => fantasyInterval(query.state.data),
        refetchOnWindowFocus: true
    });
    useLockClock(query.data);
    return query;
};

// ---------------------------------------------------------------- lo que eligió el usuario (copia en el teléfono de lo de su cuenta)

const KEY = 'el-play-fantasy-v1';
type Store = Record<string, DayEntry>;
let store: Store | null = null;
let owner: string | null = null;
const listeners = new Set<() => void>();
const storageKey = () => (owner ? `${KEY}:${owner}` : KEY);

const load = (): Store => {
    if (store) return store;
    try {
        store = JSON.parse(localStorage.getItem(storageKey()) || '{}') as Store;
    } catch {
        store = {};
    }
    return store;
};

const save = (next: Store) => {
    store = next;
    try {
        localStorage.setItem(storageKey(), JSON.stringify(next));
    } catch {
        /* sin almacenamiento: dura mientras la app esté abierta */
    }
    listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const entryKey = (league: LeagueId, date: string) => `${league}:${date}`;
const EMPTY: DayEntry = { lineup: [], captain: null, picks: {}, savedAt: 0 };

export const useFantasyStore = () => useSyncExternalStore(subscribe, load, () => ({}) as Store);
export const useEntry = (league: LeagueId, date: string | undefined) => {
    const all = useFantasyStore();
    return (date && all[entryKey(league, date)]) || EMPTY;
};

export const getStore = () => load();
/** Reemplaza todo (lo usa la sincronización con la cuenta) */
export const replaceStore = (next: Store) => save(next);

/** Cada cuenta tiene su propia copia en el teléfono; account.ts lo cambia al entrar y al salir */
export const setStoreOwner = (id: string | null) => {
    if (id === owner) return;
    owner = id;
    store = null;
    listeners.forEach((listener) => listener());
};

/** Lo que se armó sin cuenta en la primera versión del fantasy: pasa una sola vez a la cuenta que entre */
export const takeLegacyStore = (): Store => {
    try {
        const raw = localStorage.getItem(KEY);
        localStorage.removeItem(KEY);
        return raw ? (JSON.parse(raw) as Store) : {};
    } catch {
        return {};
    }
};

/**
 * Un pelotero que ya no sale en la lista del día (cambio de roster, o pospuesto con la API de antes) o de un juego
 * pospuesto no suma ni ocupa cupo. Si con él el equipo pasa de 6, sale: la base rechaza más de 6 y entonces ese día no se
 * guardaría ningún cambio. Así, agregar al que lo reemplaza saca al pospuesto. Igual que la app.
 */
export const withoutMissing = (day: Pick<FantasyDay, 'players' | 'games'> & Partial<Pick<FantasyDay, 'rules'>>, entry: DayEntry): DayEntry => {
    if (entry.lineup.length <= rosterSize(day)) return entry;
    const lineup = entry.lineup.filter((id) => {
        const player = day.players.find((p) => p.id === id);
        return !!player && !isPostponed(day, player);
    });
    return { ...entry, lineup, captain: entry.captain !== null && lineup.includes(entry.captain) ? entry.captain : null };
};

// ---------------------------------------------------------------- deshacer (un paso)

/** Los cambios del equipo que se pueden deshacer (los pronósticos no) */
export type UndoKind = 'add' | 'remove' | 'captain' | 'fill' | 'suggested' | 'copy';
type Team = Pick<DayEntry, 'lineup' | 'captain'>;

interface UndoStep {
    key: string;
    kind: UndoKind;
    /** El pelotero del cambio (agregar, quitar, capitán) */
    playerId: number | null;
    before: Team;
    after: Team;
}

let lastStep: UndoStep | null = null;

const sameTeam = (a: Team, b: Team) => a.captain === b.captain && a.lineup.length === b.lineup.length && a.lineup.every((id, index) => b.lineup[index] === id);

const update = (
    day: Pick<FantasyDay, 'league' | 'date' | 'players' | 'games'> & Partial<Pick<FantasyDay, 'rules'>>,
    change: (entry: DayEntry) => DayEntry,
    undo?: { kind: UndoKind; playerId?: number | null }
) => {
    const all = load();
    const key = entryKey(day.league, day.date);
    const before = all[key] ?? EMPTY;
    const next = { ...withoutMissing(day, change(before)), savedAt: Date.now() };
    // Solo el último cambio del equipo se puede deshacer (otro cambio, aunque sea de otro día, lo reemplaza)
    if (undo && !sameTeam(before, next)) {
        lastStep = { key, kind: undo.kind, playerId: undo.playerId ?? null, before: { lineup: [...before.lineup], captain: before.captain }, after: { lineup: [...next.lineup], captain: next.captain } };
    }
    save({ ...all, [key]: next });
};

/** Los peloteros que tocó el último cambio: los que entraron o salieron y el capitán de antes y el de después */
const involved = (step: UndoStep) => {
    const ids = new Set<number>();
    step.before.lineup.filter((id) => !step.after.lineup.includes(id)).forEach((id) => ids.add(id));
    step.after.lineup.filter((id) => !step.before.lineup.includes(id)).forEach((id) => ids.add(id));
    if (step.before.captain !== step.after.captain) {
        if (step.before.captain !== null) ids.add(step.before.captain);
        if (step.after.captain !== null) ids.add(step.after.captain);
    }
    return [...ids];
};

/**
 * El último cambio de este día, si todavía se puede deshacer: el equipo sigue como quedó (nada lo cambió después, ni
 * la cuenta desde otro teléfono) y ninguno de los peloteros que tocó se ha cerrado.
 */
export const undoState = (day: Pick<FantasyDay, 'league' | 'date' | 'players' | 'games'>, entry: Team, now = Date.now()): { kind: UndoKind; playerId: number | null } | null => {
    const step = lastStep;
    if (!step || step.key !== entryKey(day.league, day.date) || !sameTeam(entry, step.after)) return null;
    const locked = involved(step).some((id) => {
        const player = day.players.find((p) => p.id === id);
        return !!player && isLocked(day, player, now);
    });
    return locked ? null : { kind: step.kind, playerId: step.playerId };
};

/** Deshace el último cambio del equipo (solo un paso; los pronósticos se quedan como están) */
export const undoLast = (day: Pick<FantasyDay, 'league' | 'date' | 'players' | 'games'> & Partial<Pick<FantasyDay, 'rules'>>, now = Date.now()) => {
    const current = load()[entryKey(day.league, day.date)] ?? EMPTY;
    if (!undoState(day, current, now) || !lastStep) return false;
    const before = lastStep.before;
    lastStep = null;
    update(day, (entry) => ({ ...entry, lineup: [...before.lineup], captain: before.captain }));
    return true;
};

/** Solo para las pruebas */
export const resetUndo = () => {
    lastStep = null;
};

/** Arregla el equipo guardado que quedó con más de 6 (lo dejó así la versión de antes): se vuelve a guardar */
export const repairEntry = (day: FantasyDay) => {
    const current = load()[entryKey(day.league, day.date)];
    if (!current || withoutMissing(day, current) === current) return false;
    update(day, (entry) => entry);
    return true;
};

/** Lo que se subió a la cuenta: marca la versión guardada y, si la base la devolvió, su historial */
export const markSynced = (league: LeagueId, date: string, savedAt: number, history?: EntryHistory | null) => {
    const all = load();
    const key = entryKey(league, date);
    const current = all[key];
    if (!current || current.savedAt !== savedAt) return;
    if (current.syncedAt === savedAt && (!history || current.historyAt === savedAt)) return;
    save({ ...all, [key]: { ...current, syncedAt: savedAt, ...(history ? { history, historyAt: savedAt } : {}) } });
};

// ---------------------------------------------------------------- reglas

export const gameOf = (day: Pick<FantasyDay, 'games'>, gamePk: number) => day.games.find((game) => game.gamePk === gamePk);

type GameLike = Pick<FantasyGame, 'state' | 'date' | 'startTimeTBD'> & Partial<Pick<FantasyGame, 'status' | 'detailedState'>>;

/** Pospuesto o cancelado: no se juega ese día (sus peloteros suman 0 y se pueden cambiar) */
export const isPostponedGame = (game: Partial<Pick<FantasyGame, 'status' | 'detailedState'>> | undefined) => !!game && (game.status === 'postponed' || isNotPlayed(game.detailedState ?? ''));

/**
 * Un juego ya empezó si el servidor lo dice o si ya pasó su hora (el estado guardado puede tardar en cambiar).
 * Con la hora por definir solo cuenta el estado: la hora que trae es de relleno. Uno pospuesto no empieza (sus
 * peloteros se pueden quitar); uno suspendido ya empezó.
 */
export const gameStarted = (game: GameLike, now = Date.now()) => {
    if (isPostponedGame(game)) return false;
    if (game.status === 'suspended' || isSuspended(game.detailedState ?? '')) return true;
    if (game.state !== 'preview') return true;
    if (game.startTimeTBD) return false;
    const start = Date.parse(game.date);
    return Number.isFinite(start) && start <= now;
};

/** Un pelotero se cierra cuando su juego empieza */
export const isLocked = (day: Pick<FantasyDay, 'games'>, player: Pick<FantasyPlayer, 'gamePk'>, now = Date.now()) => {
    const game = gameOf(day, player.gamePk);
    return !!game && gameStarted(game, now);
};

/** Su juego se pospuso (lo dice él o su juego) */
export const isPostponed = (day: Pick<FantasyDay, 'games'>, player: Pick<FantasyPlayer, 'gamePk'> & Partial<Pick<FantasyPlayer, 'status'>>) =>
    player.status === 'postponed' || isPostponedGame(gameOf(day, player.gamePk));

/**
 * Máximo por equipo del día: 2, salvo que haya pocos equipos jugando. Con un solo juego (Serie Final, eliminatorias,
 * final de la Serie del Caribe) dos equipos no alcanzan para 6 peloteros con 2 cada uno: sube a 3. Igual que el servidor:
 * los juegos pospuestos no cuentan (sus equipos no juegan ese día).
 */
export const perTeamLimit = (day: Pick<RulesSource, 'games' | 'rules'> | null | undefined) => {
    // Con reglas v2 el servidor dice el tope de verdad del día
    const fromRules = day?.rules?.perTeam;
    if (typeof fromRules === 'number' && Number.isFinite(fromRules) && fromRules > 0) return fromRules;
    const playing = (day?.games ?? []).filter((game) => !isPostponedGame(game));
    const teams = new Set(playing.flatMap((game) => [game.away?.id, game.home?.id]).filter(Boolean)).size;
    return teams ? Math.max(RULES.perTeam, Math.ceil(rosterSize(day) / teams)) : RULES.perTeam;
};

export type AddProblem = 'postponed' | 'locked' | 'full' | 'team' | 'budget' | 'already' | null;

const priceOf = (player: Pick<FantasyPlayer, 'price'> | undefined) => (player && Number.isFinite(player.price) ? player.price! : 0);

/** Los de la alineación que ocupan cupo: los que están en el día y no son de un juego pospuesto (como el servidor) */
export const occupying = (day: FantasyDay, entry: Pick<DayEntry, 'lineup'>) =>
    entry.lineup.map((id) => day.players.find((p) => p.id === id)).filter((p): p is FantasyPlayer => !!p && !isPostponed(day, p));

/** Lo que cuesta un equipo con los precios del día (un pospuesto no gasta créditos) */
export const entryCost = (day: FantasyDay, entry: Pick<DayEntry, 'lineup'>) => Math.round(occupying(day, entry).reduce((sum, player) => sum + priceOf(player), 0) * 10) / 10;

/** Créditos que quedan (null si el día no se juega con créditos) */
export const creditsLeft = (day: FantasyDay, entry: Pick<DayEntry, 'lineup'>) => {
    const budget = budgetOf(day);
    return budget === null ? null : Math.round((budget - entryCost(day, entry)) * 10) / 10;
};

/** Cuántos le faltan de cada rol (un pospuesto deja su lugar libre) */
export const slotsLeft = (day: FantasyDay, entry: Pick<DayEntry, 'lineup'>) => {
    const roster = rosterOf(day);
    const chosen = occupying(day, entry);
    return {
        batters: Math.max(0, roster.batters - chosen.filter((p) => p.role === 'B').length),
        pitchers: Math.max(0, roster.pitchers - chosen.filter((p) => p.role === 'P').length)
    };
};

export const canAdd = (day: FantasyDay, entry: DayEntry, player: FantasyPlayer, now = Date.now()): AddProblem => {
    if (entry.lineup.includes(player.id)) return 'already';
    if (isPostponed(day, player)) return 'postponed';
    if (isLocked(day, player, now)) return 'locked';
    const roster = rosterOf(day);
    // El pospuesto no ocupa cupo: agregar al que lo reemplaza lo saca (withoutMissing)
    const chosen = occupying(day, entry);
    const sameRole = chosen.filter((p) => p.role === player.role).length;
    if (sameRole >= (player.role === 'P' ? roster.pitchers : roster.batters)) return 'full';
    if (chosen.filter((p) => p.teamId === player.teamId).length >= perTeamLimit(day)) return 'team';
    const left = creditsLeft(day, entry);
    if (left !== null && priceOf(player) > left + 1e-9) return 'budget';
    return null;
};

export const addPlayer = (day: FantasyDay, entry: DayEntry, player: FantasyPlayer) => {
    if (canAdd(day, entry, player)) return false;
    update(day, (current) => ({ ...current, lineup: [...current.lineup, player.id] }), { kind: 'add', playerId: player.id });
    return true;
};

/** Quita a uno (también a uno que ya no sale en el día: no tiene juego que lo cierre) */
export const removeId = (day: FantasyDay, id: number, now = Date.now()) => {
    const player = day.players.find((p) => p.id === id);
    if (player && isLocked(day, player, now)) return false;
    update(
        day,
        (current) => ({
            ...current,
            lineup: current.lineup.filter((value) => value !== id),
            captain: current.captain === id ? null : current.captain
        }),
        { kind: 'remove', playerId: id }
    );
    return true;
};

export const removePlayer = (day: FantasyDay, player: FantasyPlayer) => removeId(day, player.id);

/** El capitán solo se cambia mientras ni el actual ni el nuevo han empezado a jugar */
export const setCaptain = (day: FantasyDay, entry: DayEntry, player: FantasyPlayer) => {
    const current = day.players.find((p) => p.id === entry.captain);
    if (isLocked(day, player) || (current && isLocked(day, current))) return false;
    update(day, (value) => ({ ...value, captain: value.captain === player.id ? null : player.id }), { kind: 'captain', playerId: player.id });
    return true;
};

/**
 * «Cambiar» del modo PRO: sale `out` (si su juego no ha empezado) y entra `player` con las mismas reglas de agregar; si
 * `out` era el capitán, la corona pasa al que entra. Es un solo cambio: «Deshacer» lo vuelve atrás de una vez.
 */
export const replacePlayer = (day: FantasyDay, entry: DayEntry, out: FantasyPlayer, player: FantasyPlayer, now = Date.now()) => {
    if (!entry.lineup.includes(out.id) || isLocked(day, out, now)) return false;
    const base = { ...entry, lineup: entry.lineup.filter((id) => id !== out.id), captain: entry.captain === out.id ? null : entry.captain };
    if (canAdd(day, base, player, now)) return false;
    update(
        day,
        (current) => ({ ...current, lineup: [...current.lineup.filter((id) => id !== out.id), player.id], captain: current.captain === out.id ? player.id : current.captain }),
        { kind: 'add', playerId: player.id }
    );
    return true;
};

/**
 * Pone un equipo entero (el sugerido, o «Completar con los mejores»): los peloteros ya cerrados se quedan y el capitán
 * cerrado no se cambia; del resto entra lo que se pide si su juego no ha empezado.
 */
export const applyLineup = (day: FantasyDay, lineup: number[], captain: number | null, now = Date.now(), kind: 'fill' | 'suggested' = 'suggested') => {
    const find = (id: number | null) => (id === null ? undefined : day.players.find((p) => p.id === id));
    const locked = (id: number | null) => {
        const player = find(id);
        return !!player && isLocked(day, player, now);
    };
    update(day, (current) => {
        const kept = current.lineup.filter((id) => locked(id));
        const next = [...new Set([...kept, ...lineup.filter((id) => !!find(id) && !locked(id))])];
        const captainLocked = current.captain !== null && current.lineup.includes(current.captain) && locked(current.captain);
        const nextCaptain = captainLocked ? current.captain : captain !== null && next.includes(captain) && !locked(captain) ? captain : current.captain !== null && next.includes(current.captain) ? current.captain : null;
        return { ...current, lineup: next, captain: nextCaptain };
    }, { kind });
};

// ---------------------------------------------------------------- copiar el equipo de otro día

/** Por qué no se pudo copiar a uno: lo mismo que al agregar, o que ese día no juega */
export type CopyProblem = Exclude<AddProblem, null> | 'notPlaying';

export interface CopyPlan {
    lineup: number[];
    captain: number | null;
    /** Los que entran, en el orden del equipo copiado */
    added: number[];
    /** Entra también su capitán */
    captainCopied: boolean;
    /** Los que no entraron y por qué («ya está» no se cuenta: no es un problema) */
    skipped: { id: number; reason: CopyProblem }[];
}

/**
 * Copiar el equipo de otro día (el de ayer): entran los que juegan este día y no se han cerrado, en el orden de ese
 * equipo, con las mismas reglas de agregar uno por uno (cupos de cada rol, máximo por equipo y créditos). Los que ya
 * están se quedan. El capitán de ese día pasa si entró, no se ha cerrado y no hay otro capitán escogido.
 */
export const planCopy = (day: FantasyDay, entry: DayEntry, source: Team, now = Date.now()): CopyPlan => {
    let working: DayEntry = { ...entry, lineup: [...entry.lineup] };
    const added: number[] = [];
    const skipped: CopyPlan['skipped'] = [];
    for (const id of source.lineup) {
        if (working.lineup.includes(id)) continue;
        const player = day.players.find((p) => p.id === id);
        if (!player) {
            skipped.push({ id, reason: 'notPlaying' });
            continue;
        }
        const problem = canAdd(day, working, player, now);
        if (problem) {
            skipped.push({ id, reason: problem });
            continue;
        }
        working = { ...working, lineup: [...working.lineup, id] };
        added.push(id);
    }
    const chosen = entry.captain !== null && entry.lineup.includes(entry.captain) ? entry.captain : null;
    const candidate = source.captain !== null ? day.players.find((p) => p.id === source.captain) : undefined;
    const captainCopied = chosen === null && !!candidate && working.lineup.includes(candidate.id) && !isLocked(day, candidate, now) && !isPostponed(day, candidate);
    return { lineup: working.lineup, captain: captainCopied ? candidate!.id : chosen, added, captainCopied, skipped };
};

/** Copia el equipo de otro día (se puede deshacer); devuelve lo que entró y lo que no */
export const copyLineup = (day: FantasyDay, entry: DayEntry, source: Team, now = Date.now()) => {
    const plan = planCopy(day, entry, source, now);
    if (plan.added.length || plan.captainCopied) update(day, (current) => ({ ...current, lineup: plan.lineup, captain: plan.captain }), { kind: 'copy' });
    return plan;
};

/** El equipo que se copia: el último guardado antes de este día (ayer o, si ayer no jugó, hasta 7 días atrás) */
export const copySource = (all: Store, league: LeagueId, date: string, maxDays = 7): { date: string; entry: DayEntry } | null => {
    const oldest = new Date(Date.parse(`${date}T12:00:00Z`) - maxDays * 86400000).toISOString().slice(0, 10);
    const found = Object.entries(all)
        .filter(([key, entry]) => key.startsWith(`${league}:`) && Array.isArray(entry?.lineup) && entry.lineup.length > 0)
        .map(([key, entry]) => ({ date: key.slice(league.length + 1), entry }))
        .filter((item) => item.date < date && item.date >= oldest)
        .sort((a, b) => b.date.localeCompare(a.date));
    return found[0] ?? null;
};

/** El pronóstico se cierra cuando empieza el juego (como los peloteros) */
export const setPick = (day: FantasyDay, game: FantasyGame, teamId: number, now = Date.now()) => {
    if (gameStarted(game, now) || isPostponedGame(game)) return false;
    update(day, (value) => ({ ...value, picks: { ...value.picks, [game.gamePk]: teamId } }));
    return true;
};

// ---------------------------------------------------------------- sin trampas
// Igual que server/services/fantasyScore.js: si cambia allá, cambia aquí.

/**
 * Hora (ms) en que se cierra un juego: la programada (o el primer lanzamiento si fue antes). Con la hora por definir,
 * el primer lanzamiento; si ya empezó y MLB no lo dio, la hora que traiga. Si no ha empezado, sigue abierto.
 */
export const lockTime = (game: Pick<FantasyGame, 'state' | 'date' | 'startTimeTBD' | 'firstPitch'>) => {
    const first = Date.parse(game.firstPitch ?? '');
    const scheduled = game.startTimeTBD ? NaN : Date.parse(game.date ?? '');
    const times = [first, scheduled].filter(Number.isFinite);
    if (times.length) return Math.min(...times);
    const placeholder = Date.parse(game.date ?? '');
    return game.state !== 'preview' && Number.isFinite(placeholder) ? placeholder : Infinity;
};

/** Valor vigente justo antes de `at` en una lista de cambios [[valor, cuándo], ...] (undefined si no había) */
function valueAt<T>(changes: [T, number][] | undefined, at: number): T | undefined {
    let value: T | undefined;
    for (const change of Array.isArray(changes) ? changes : []) {
        if (Array.isArray(change) && Number(change[1]) < at) value = change[0];
    }
    return value;
}

/** Tramo en el que estaba en el equipo cuando se cerró su juego (entró antes y no había salido) */
const spanAt = (spans: [number, number | null][] | undefined, at: number) =>
    (Array.isArray(spans) ? spans : []).find((span) => Array.isArray(span) && Number(span[0]) < at && (span[1] === null || span[1] === undefined || Number(span[1]) >= at));

/** Cabe en el equipo (en el orden en que entraron): cupo de su rol, máximo por equipo y presupuesto */
const fits = (kept: FantasyPlayer[], player: FantasyPlayer, budget: number | null, perTeam: number, roster = rosterOf(null)) => {
    const sameRole = kept.filter((k) => k.role === player.role).length;
    const sameTeam = kept.filter((k) => k.teamId === player.teamId).length;
    const spent = kept.reduce((sum, k) => sum + priceOf(k), 0);
    return sameRole < (player.role === 'P' ? roster.pitchers : roster.batters) && sameTeam < perTeam && (budget === null || spent + priceOf(player) <= budget + 1e-9);
};

/**
 * El equipo que cuenta: cada pelotero si estaba cuando empezó su juego, el capitán que había cuando empezó el suyo
 * (el primero que se cerró: cambiarlo después no vale) y cada pronóstico como estaba al empezar su juego.
 * Si alguien se pasa de los cupos o del presupuesto (quitó a uno ya cerrado para meter a otro, o los precios
 * cambiaron), sobran los que entraron de último. Sin historial (lo del teléfono o filas de antes del arreglo) cuenta
 * el orden de la alineación. Un pelotero de un juego pospuesto (o que ya no está en el día) no suma ni ocupa cupo: se
 * puede cambiar cuando sea; y un pronóstico de un juego pospuesto no cuenta.
 */
export const effectiveEntry = (day: FantasyDay, entry: DayEntry): DayEntry => {
    const history = entry.history;
    const budget = budgetOf(day);
    const roster = rosterOf(day);
    if (!history || typeof history !== 'object' || !history.players || typeof history.players !== 'object') {
        if (budget === null) return entry;
        const kept: FantasyPlayer[] = [];
        const lineup: number[] = [];
        for (const id of entry.lineup) {
            const player = day.players.find((p) => p.id === id);
            // Uno que ya no está en el día o de un juego pospuesto no suma ni ocupa cupo
            if (!player || isPostponed(day, player)) lineup.push(id);
            else if (fits(kept, player, budget, perTeamLimit(day), roster)) {
                kept.push(player);
                lineup.push(id);
            }
        }
        if (lineup.length === entry.lineup.length) return entry;
        return { ...entry, lineup, captain: entry.captain !== null && lineup.includes(entry.captain) ? entry.captain : null };
    }
    const locks = new Map(day.games.map((game) => [String(game.gamePk), lockTime(game)]));
    const counted: { player: FantasyPlayer; lock: number; added: number }[] = [];
    for (const [key, spans] of Object.entries(history.players)) {
        const player = day.players.find((p) => String(p.id) === key);
        if (!player || isPostponed(day, player)) continue;
        const lock = locks.get(String(player.gamePk)) ?? Infinity;
        const span = spanAt(spans, lock);
        if (span) counted.push({ player, lock, added: Number(span[0]) });
    }
    counted.sort((a, b) => a.added - b.added || a.player.id - b.player.id);
    const kept: typeof counted = [];
    for (const item of counted) {
        if (fits(kept.map((k) => k.player), item.player, budget, perTeamLimit(day), roster)) kept.push(item);
    }
    const order = (id: number) => (entry.lineup.includes(id) ? entry.lineup.indexOf(id) : entry.lineup.length);
    const lineup = kept.map((item) => item.player.id).sort((a, b) => order(a) - order(b));
    const captains = kept.filter((item) => valueAt(history.captain, item.lock) === item.player.id).sort((a, b) => a.lock - b.lock);
    const picks: Record<string, number> = {};
    // Un pronóstico de un juego pospuesto no cuenta
    for (const game of day.games.filter((g) => !isPostponedGame(g))) {
        const pick = valueAt(history.picks?.[game.gamePk], locks.get(String(game.gamePk)) ?? Infinity);
        if (pick) picks[game.gamePk] = pick;
    }
    return { ...entry, lineup, captain: captains[0]?.player.id ?? null, picks };
};

/** El historial del propio equipo vale solo para la versión que se subió (lo de los demás siempre está al día) */
const currentHistory = (entry: DayEntry) => (entry.historyAt === undefined || entry.historyAt === entry.savedAt ? entry.history : null);

/**
 * El equipo que cuenta, igual que la tabla y el perfil (effectiveEntry): úsalo para el encabezado, el resumen, los avisos
 * y el historial. Con lo del teléfono sin historial al día cuenta el orden de la alineación.
 */
export const countedEntry = (day: FantasyDay, entry: DayEntry): DayEntry => {
    const history = currentHistory(entry);
    return effectiveEntry(day, history === entry.history ? entry : { ...entry, history: null });
};

/** Por qué no cuenta: se pasó del tope (cupo, máximo por equipo o créditos) o entró cuando su juego ya había empezado */
export type NotCounting = 'over' | 'late';

/** Los de la alineación de ahora que no cuentan, con su razón */
export const notCounting = (day: FantasyDay, entry: DayEntry, counted = countedEntry(day, entry), now = Date.now()) => {
    const reasons = new Map<number, NotCounting>();
    const used = new Set(counted.lineup);
    const history = currentHistory(entry);
    for (const id of entry.lineup) {
        if (used.has(id)) continue;
        const player = day.players.find((p) => p.id === id);
        // El pospuesto tiene su propio aviso («Pospuesto: cámbialo»)
        if (!player || isPostponed(day, player)) continue;
        const game = gameOf(day, player.gamePk);
        const lock = game ? lockTime(game) : Infinity;
        const spans = history?.players && typeof history.players === 'object' ? history.players[String(id)] : undefined;
        reasons.set(id, history?.players && lock <= now && !spanAt(spans, lock) ? 'late' : 'over');
    }
    return reasons;
};

// ---------------------------------------------------------------- puntos

export const playerScore = (entry: Pick<DayEntry, 'captain'>, player: Pick<FantasyPlayer, 'id' | 'points'>, captain = RULES.captain) =>
    entry.captain === player.id ? Math.round(player.points * captain * 10) / 10 : player.points;

export const teamPoints = (day: FantasyDay, entry: DayEntry) => {
    const captain = rulesOf(day).captain;
    return (
        Math.round(
            entry.lineup.reduce((sum, id) => {
                const player = day.players.find((p) => p.id === id);
                return sum + (player ? playerScore(entry, player, captain) : 0);
            }, 0) * 10
        ) / 10
    );
};

const winnerOf = (game: FantasyGame) => (game.state !== 'final' ? null : game.away.isWinner ? game.away.id : game.home.isWinner ? game.home.id : null);

export const pickResult = (game: FantasyGame, entry: DayEntry): 'win' | 'loss' | 'pending' | null => {
    const pick = entry.picks[game.gamePk];
    if (!pick) return null;
    const winner = winnerOf(game);
    if (!winner) return 'pending';
    return winner === pick ? 'win' : 'loss';
};

export const pickPoints = (day: FantasyDay, entry: DayEntry) => day.games.filter((game) => pickResult(game, entry) === 'win').length * rulesOf(day).picks;

/** Línea corta de lo que hizo en el día («2-4, 1 HR, 2 CI»), igual en Mi equipo y en el perfil de un fanático */
export const lineText = (player: FantasyPlayer, t: (key: string, options?: Record<string, unknown>) => string) => {
    const line = player.line;
    if (!line || !player.played) return null;
    if (player.role === 'P') return t('fantasy.pitchLine', { ip: line.ip, k: line.k, er: line.er });
    const extras = [
        Number(line.hr) ? `${line.hr} HR` : '',
        Number(line.d) ? `${line.d} 2B` : '',
        Number(line.t) ? `${line.t} 3B` : '',
        Number(line.rbi) ? `${line.rbi} ${t('stats.rbi')}` : '',
        Number(line.sb) ? `${line.sb} ${t('statsPage.unit.sb')}` : ''
    ]
        .filter(Boolean)
        .join(', ');
    return `${line.h}-${line.ab}${extras ? `, ${extras}` : ''}`;
};

/** Guarda el resultado del día cuando ya terminaron todos los juegos (para el historial y la racha) */
export const settleDay = (day: FantasyDay, entry: DayEntry) => {
    if (!day.games.length || day.games.some((game) => game.state !== 'final' && !isPostponedGame(game))) return;
    if (!entry.lineup.length && !Object.keys(entry.picks).length) return;
    // Con el equipo que cuenta: el mismo número de la tabla
    const counted = countedEntry(day, entry);
    const result = { team: teamPoints(day, counted), picks: pickPoints(day, counted) };
    if (entry.result && entry.result.team === result.team && entry.result.picks === result.picks) return;
    const all = load();
    save({ ...all, [entryKey(day.league, day.date)]: { ...entry, result } });
};

/** Días ya pasados que jugó y no tienen resultado en este teléfono (p. ej. los trajo la cuenta desde otro teléfono) */
export const unsettledDays = (all: Store, league: LeagueId, today: string, limit = 10) =>
    Object.entries(all)
        .filter(([key, entry]) => key.startsWith(`${league}:`) && !entry.result && (entry.lineup.length > 0 || Object.keys(entry.picks).length > 0))
        .map(([key]) => key.slice(league.length + 1))
        .filter((date) => date < today)
        .sort((a, b) => b.localeCompare(a))
        .slice(0, limit);

/** Historial: días terminados de la liga, del más reciente al más viejo */
export const history = (all: Store, league: LeagueId) =>
    Object.entries(all)
        .filter(([key, entry]) => key.startsWith(`${league}:`) && entry.result)
        .map(([key, entry]) => ({ date: key.slice(league.length + 1), points: (entry.result?.team ?? 0) + (entry.result?.picks ?? 0) }))
        .sort((a, b) => b.date.localeCompare(a.date));
