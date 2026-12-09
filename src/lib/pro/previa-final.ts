// Lógica de la previa y del final PRO (parte «previa-final»): cara a cara, serie particular, figuras, la jugada que
// lo cambió todo, informe de pitcheo y récords. Todo sale de datos reales (GameDetail, /pro, /winprob, posiciones,
// calendario y peloteros); si falta un dato, la función devuelve null y el bloque no sale. Son funciones puras: se
// prueban en previa-final.test.ts con el juego real 851491.
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '../api';
import { localeFor } from '../format';
import { teamShortName } from './vivo';
import type { AtBat, GameDetail, LeagueId, LineHalf } from '../../types';
import type { CalendarGame, ProPlayerRow, ProStandingRow } from '../../types/pro-liga';
import type { GamePro, ProPlay, ProPitcher, WinProb, WinProbPlay } from './juego';

// ---------------------------------------------------------------- Tipos: /api/v2/game/:pk/previa

export interface PreviaField {
    capacity: number | null;
    leftLine: number | null;
    leftCenter: number | null;
    center: number | null;
    rightCenter: number | null;
    rightLine: number | null;
    turf: string | null;
    roof: string | null;
}

export interface PreviaVenue {
    id: number | null;
    name: string;
    city: string | null;
    country: string | null;
    field: PreviaField | null;
    /** Equipos de la liga que juegan ahí de local */
    homeOf: number[];
}

export interface LineupPlayer {
    id: number;
    name: string;
    pos: string | null;
    order: number;
}

export interface PreviewExtras {
    gamePk: number;
    state: string;
    venue: PreviaVenue | null;
    /** Parques de la liga (para decir en qué ciudad es el próximo choque) */
    venues: PreviaVenue[] | null;
    /** Alineaciones de MLB: null hasta que las publiquen */
    lineups: { away: LineupPlayer[] | null; home: LineupPlayer[] | null } | null;
}

const MINUTE = 60 * 1000;

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
    const response = await fetch(path, { signal, headers: { Accept: 'application/json' } });
    if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new ApiError(`HTTP ${response.status}`, typeof body.error === 'string' ? body.error : 'internal_error', response.status);
    }
    return (await response.json()) as T;
}

export const previaKeys = {
    extras: (gamePk: number | null | undefined, league: LeagueId) => ['pro', 'previa', league, gamePk ?? null] as const
};

/** Estadio, parques de la liga y alineaciones (en la previa se relee cada minuto por si publican las alineaciones) */
export const usePreviewExtras = (gamePk: number | null | undefined, league: LeagueId, enabled = true) =>
    useQuery({
        queryKey: previaKeys.extras(gamePk, league),
        queryFn: ({ signal }) => getJson<PreviewExtras>(`/api/v2/game/${gamePk}/previa?league=${league}`, signal),
        enabled: enabled && !!gamePk,
        staleTime: MINUTE,
        refetchInterval: (current) => (current.state.data?.state === 'preview' ? MINUTE : false),
        retry: (count, error) => !(error instanceof ApiError && [400, 404].includes(error.status)) && count < 2
    });

// ---------------------------------------------------------------- Ordinales y entradas

/** «2.º» / «2.ª» en español, «2nd» en inglés */
export const ordinal = (n: number, lang: string, gender: 'm' | 'f' = 'm') => {
    if (!lang.startsWith('en')) return `${n}.${gender === 'f' ? 'ª' : 'º'}`;
    const tens = n % 100;
    const suffix = tens >= 11 && tens <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
    return `${n}${suffix}`;
};

/** «▲ 2.ª» (alta) / «▼ 7.ª» (baja) */
export const inningLabel = (inning: number, top: boolean, lang: string) => `${top ? '▲' : '▼'} ${ordinal(inning, lang, 'f')}`;

// ---------------------------------------------------------------- Cifras sueltas

export type Side = 'away' | 'home';
export type Better = 'left' | 'right' | null;

export interface WinLoss {
    wins: number;
    losses: number;
}

/** Porcentaje de victorias (null sin juegos) */
export const winPct = (record: WinLoss | null | undefined) => {
    if (!record) return null;
    const games = record.wins + record.losses;
    return games > 0 ? record.wins / games : null;
};

/** «.927», «1.000» */
export const fmtPct3 = (value: number | null | undefined) => (value === null || value === undefined || !Number.isFinite(value) ? '—' : value.toFixed(3).replace(/^0(?=\.)/, ''));

/** Récord pitagórico: CA^e / (CA^e + CP^e), con el exponente 1.83 de Baseball-Reference */
export const pythagorean = (runsFor: number | null | undefined, runsAgainst: number | null | undefined, exponent = 1.83) => {
    if (runsFor === null || runsFor === undefined || runsAgainst === null || runsAgainst === undefined) return null;
    if (runsFor + runsAgainst <= 0) return null;
    const a = Math.pow(runsFor, exponent);
    const b = Math.pow(runsAgainst, exponent);
    return a / (a + b);
};

export const perGame = (runs: number | null | undefined, games: number) => (runs === null || runs === undefined || games <= 0 ? null : runs / games);

/** Qué lado tiene el mejor valor (null si empatan o falta uno) */
export const betterSide = (left: number | null | undefined, right: number | null | undefined, lowerIsBetter = false): Better => {
    if (left === null || left === undefined || right === null || right === undefined || !Number.isFinite(left) || !Number.isFinite(right) || left === right) return null;
    return (left > right) !== lowerIsBetter ? 'left' : 'right';
};

/** Racha de MLB («W3», «L1») → tipo y largo */
export const parseStreak = (streak: string | null | undefined): { type: 'W' | 'L'; count: number } | null => {
    const match = /^([WL])(\d+)$/.exec((streak || '').trim());
    return match ? { type: match[1] as 'W' | 'L', count: Number(match[2]) } : null;
};

/** Carreras por juego promedio de la liga (por equipo) con las sumas de las posiciones */
export const leagueRunsPerGame = (rows: Pick<ProStandingRow, 'runsScored' | 'wins' | 'losses'>[]) => {
    let runs = 0;
    let games = 0;
    for (const row of rows) {
        if (typeof row.runsScored !== 'number') continue;
        runs += row.runsScored;
        games += row.wins + row.losses;
    }
    return games > 0 ? runs / games : null;
};

/** Minutos → «3:33» */
export const clock = (minutes: number | null | undefined) => {
    if (minutes === null || minutes === undefined || !Number.isFinite(minutes) || minutes < 0) return null;
    const total = Math.round(minutes);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

/** mph → km/h redondeado */
export const toKmh = (mph: number | null | undefined) => (mph === null || mph === undefined || !Number.isFinite(mph) ? null : Math.round(mph * 1.609344));

/** Outs → entradas lanzadas como las escribe MLB: 7 → «2.1» */
export const outsToIp = (outs: number | null | undefined) => (outs === null || outs === undefined ? '—' : `${Math.floor(outs / 3)}.${outs % 3}`);

/** «2.1» → 7 outs */
export const ipToOuts = (ip: string | null | undefined) => {
    const match = /^(\d+)(?:\.(\d))?$/.exec((ip || '').trim());
    return match ? Number(match[1]) * 3 + Number(match[2] || 0) : null;
};

// ---------------------------------------------------------------- Cabecera PRO (previa y final)

/** Nombre corto del club y lo que va debajo: «Licey» / «Tigres», «Gigantes» / «Cibao». Sin repetir lo mismo dos veces. */
export const clubNames = (team: { abbrev: string; name: string; teamName?: string }) => {
    const title = teamShortName(team);
    const rest =
        team.teamName && team.teamName !== title
            ? team.teamName
            : team.name
                  .replace(team.teamName ?? title, '')
                  .replace(/^\s*(del|de la|de las|de los|de)\s+/i, '')
                  .trim();
    return { title, sub: rest && rest !== title && rest !== team.name ? rest : null };
};

/** Qué filas del cara a cara tienen dato (una fila que MLB no manda no sale) */
export const headToHeadRows = (
    away: { home: WinLoss | null; away: WinLoss | null; diff: number | null; scored: number | null; allowed: number | null },
    home: { home: WinLoss | null; away: WinLoss | null; diff: number | null; scored: number | null; allowed: number | null }
) => ({
    homeAway: !!(away.home || away.away || home.home || home.away),
    diff: away.diff !== null || home.diff !== null,
    scored: away.scored !== null || home.scored !== null,
    allowed: away.allowed !== null || home.allowed !== null
});

/** Día del próximo choque en el orden de cada idioma: «martes 20» / «Tuesday, October 20» */
export const dayText = (date: string, lang: string, timeZone?: string) =>
    new Date(date).toLocaleDateString(localeFor(lang), lang.startsWith('en') ? { weekday: 'long', month: 'long', day: 'numeric', timeZone } : { weekday: 'long', day: 'numeric', timeZone });

// ---------------------------------------------------------------- Previa: fases, serie particular y forma

/** Número del juego de un equipo (récord + 1) */
export const nextGameNumber = (record: WinLoss | null | undefined) => (record ? record.wins + record.losses + 1 : null);

export interface SeasonSeries {
    /** Juegos entre los dos en la fase, en orden (sin pospuestos ni cancelados) */
    games: CalendarGame[];
    played: CalendarGame[];
    wins: Record<number, number>;
    /** Este juego dentro de la serie (1 = el primero) */
    index: number | null;
    current: CalendarGame | null;
    /** El siguiente choque después de este */
    next: CalendarGame | null;
    /** Los que faltan después del siguiente */
    later: CalendarGame[];
    leaderId: number | null;
}

/** Serie particular de la temporada entre los equipos `a` y `b`, vista desde el juego `gamePk` */
export const seasonSeries = (list: CalendarGame[], a: number, b: number, gamePk: number | null): SeasonSeries => {
    const games = list.filter((game) => game.state !== 'postponed' && game.state !== 'cancelled').sort((x, y) => x.date.localeCompare(y.date));
    const played = games.filter((game) => game.state === 'final' && game.away.score !== null && game.home.score !== null);
    const wins: Record<number, number> = { [a]: 0, [b]: 0 };
    for (const game of played) {
        const winner = game.away.isWinner ? game.away.id : game.home.isWinner ? game.home.id : (game.away.score ?? 0) > (game.home.score ?? 0) ? game.away.id : game.home.id;
        wins[winner] = (wins[winner] ?? 0) + 1;
    }
    const position = gamePk ? games.findIndex((game) => game.gamePk === gamePk) : -1;
    const current = position >= 0 ? games[position] : null;
    const after = position >= 0 ? games.slice(position + 1) : games.filter((game) => game.state === 'preview');
    const upcoming = after.filter((game) => game.state === 'preview' || game.state === 'live');
    const leaderId = wins[a] === wins[b] ? null : wins[a] > wins[b] ? a : b;
    return { games, played, wins, index: position >= 0 ? position + 1 : null, current, next: upcoming[0] ?? null, later: upcoming.slice(1), leaderId };
};

/** Parque del calendario (nombre de MLB sin tildes) → el de la lista con ciudad */
export const venueByName = (venues: PreviaVenue[] | null | undefined, name: string | null | undefined) => {
    if (!venues || !name) return null;
    const key = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    const target = key(name);
    return venues.find((venue) => key(venue.name) === target) ?? null;
};

// ---------------------------------------------------------------- Previa: figuras de cada equipo

export interface FigureMinimums {
    /** Apariciones al plato */
    pa: number;
    /** Outs lanzados (60 = 20 IP) */
    outs: number;
}

/** Mínimos para «mejor OPS» y «mejor EFE»: 100 AP y 20 IP con la temporada completa (50 juegos), proporcionales antes */
export const figureMinimums = (teamGames: number): FigureMinimums => {
    const games = Math.max(0, teamGames);
    return { pa: Math.min(100, Math.max(3, Math.round(2 * games))), outs: Math.min(60, Math.max(9, Math.round(1.2 * games))) };
};

const opsOf = (row: ProPlayerRow) => (row.hitting ? Number.parseFloat(row.hitting.ops) : NaN);
const eraOf = (row: ProPlayerRow) => (row.pitching ? Number.parseFloat(row.pitching.era) : NaN);

/** Mejor bateador del equipo por OPS (con el mínimo de apariciones); a igualdad, el de más apariciones */
export const bestHitter = (players: ProPlayerRow[], teamId: number, minimums: FigureMinimums) =>
    players
        .filter((row) => row.teamId === teamId && row.hitting && row.hitting.pa >= minimums.pa && Number.isFinite(opsOf(row)))
        .sort((x, y) => opsOf(y) - opsOf(x) || (y.hitting?.pa ?? 0) - (x.hitting?.pa ?? 0))[0] ?? null;

/** Mejor lanzador del equipo por EFE (con el mínimo de outs); a igualdad, el de más outs */
export const bestPitcher = (players: ProPlayerRow[], teamId: number, minimums: FigureMinimums) =>
    players
        .filter((row) => row.teamId === teamId && row.pitching && row.pitching.outs >= minimums.outs && Number.isFinite(eraOf(row)))
        .sort((x, y) => eraOf(x) - eraOf(y) || (y.pitching?.outs ?? 0) - (x.pitching?.outs ?? 0))[0] ?? null;

// ---------------------------------------------------------------- Previa: viento y estadio

export type WindKind = 'out' | 'in' | 'cross-lr' | 'cross-rl' | 'calm' | 'varies' | null;

/** Texto de viento de MLB («In From LF», «Out To CF», «L To R») → tipo y jardín */
export const windKind = (text: string | null | undefined): { kind: WindKind; field: 'LF' | 'CF' | 'RF' | null } => {
    const value = (text || '').trim();
    const field = (/\b(LF|CF|RF)\b/.exec(value)?.[1] as 'LF' | 'CF' | 'RF' | undefined) ?? null;
    if (/^out/i.test(value)) return { kind: 'out', field };
    if (/^in/i.test(value)) return { kind: 'in', field };
    if (/^l to r/i.test(value)) return { kind: 'cross-lr', field: null };
    if (/^r to l/i.test(value)) return { kind: 'cross-rl', field: null };
    if (/calm/i.test(value)) return { kind: 'calm', field: null };
    if (/vari/i.test(value)) return { kind: 'varies', field: null };
    return { kind: null, field: null };
};

/** Clave del cielo de MLB («Partly Cloudy») para traducirla; null si no se conoce */
export const skyKey = (condition: string | null | undefined) => {
    const value = (condition || '').toLowerCase();
    if (!value) return null;
    if (value.includes('partly')) return 'partlyCloudy';
    if (value.includes('overcast')) return 'overcast';
    if (value.includes('cloud')) return 'cloudy';
    if (value.includes('drizzle')) return 'drizzle';
    if (value.includes('rain')) return 'rain';
    if (value.includes('sun')) return 'sunny';
    if (value.includes('clear')) return 'clear';
    if (value.includes('roof') || value.includes('dome')) return 'roof';
    return null;
};

// ---------------------------------------------------------------- Final: marcador, ventaja y la jugada clave

/** Carreras acumuladas al terminar cada entrada */
export const cumulativeRuns = (linescore: GameDetail['linescore'], side: Side) =>
    linescore.reduce<number[]>((list, inning) => [...list, (list[list.length - 1] ?? 0) + (inning[side] ?? 0)], []);

export interface Lead {
    side: Side;
    lead: number;
    inning: number;
    top: boolean;
}

/** Mayor ventaja del juego (al cerrar cada media entrada); la primera vez que se alcanzó */
export const biggestLead = (linescore: GameDetail['linescore']): Lead | null => {
    const away = cumulativeRuns(linescore, 'away');
    const home = cumulativeRuns(linescore, 'home');
    let best: Lead | null = null;
    linescore.forEach((inning, index) => {
        const checks: [number, boolean][] = [[away[index] - (home[index - 1] ?? 0), true]];
        if (inning.home !== null) checks.push([away[index] - home[index], false]);
        for (const [diff, top] of checks) {
            if (diff !== 0 && (!best || Math.abs(diff) > best.lead)) best = { side: diff > 0 ? 'away' : 'home', lead: Math.abs(diff), inning: inning.n, top };
        }
    });
    return best;
};

/** Entrada en que el ganador tomó la ventaja para siempre (null si nunca la perdió desde que anotó primero: igual da la entrada) */
export const decisiveInning = (atBats: AtBat[], winner: Side, scheduled = 9): { inning: number; top: boolean; walkOff: boolean } | null => {
    let found: AtBat | null = null;
    let previous = { away: 0, home: 0 };
    for (const atBat of atBats) {
        if (atBat.away === null || atBat.home === null) continue;
        const now = { away: atBat.away, home: atBat.home };
        const leadNow = now[winner] > now[winner === 'away' ? 'home' : 'away'];
        const ledBefore = previous[winner] > previous[winner === 'away' ? 'home' : 'away'];
        if (leadNow && !ledBefore) found = atBat;
        if (!leadNow) found = null;
        previous = now;
    }
    if (!found) return null;
    const last = atBats[atBats.length - 1];
    return { inning: found.inning, top: found.top, walkOff: found === last && !found.top && found.inning >= scheduled };
};

export type LeadStoryKind = 'wire' | 'retook' | 'comeback' | 'walkoff';

/**
 * Cómo ganó el ganador: de principio a fin (wire), retomó la ventaja que ya había tenido (retook), remontó sin haber
 * ido nunca delante (comeback) o lo dejó en el terreno (walkoff). Con la entrada de la jugada que lo decidió.
 */
export const leadStory = (atBats: AtBat[], winner: Side, scheduled = 9): { kind: LeadStoryKind; inning: number; top: boolean } | null => {
    const decisive = decisiveInning(atBats, winner, scheduled);
    if (!decisive) return null;
    if (decisive.walkOff) return { kind: 'walkoff', inning: decisive.inning, top: decisive.top };
    const loser: Side = winner === 'away' ? 'home' : 'away';
    let led = false;
    let scoredBefore = false;
    for (const atBat of atBats) {
        if (atBat.inning === decisive.inning && atBat.top === decisive.top) break;
        if (atBat.away === null || atBat.home === null) continue;
        if (atBat.away + atBat.home > 0) scoredBefore = true;
        if (atBat[winner]! > atBat[loser]!) led = true;
    }
    const kind: LeadStoryKind = !scoredBefore ? 'wire' : led ? 'retook' : 'comeback';
    return { kind, inning: decisive.inning, top: decisive.top };
};

/** Bases ocupadas y outs al empezar el turno `i` (se reconstruye con los recorridos de los corredores) */
export const situationBefore = (atBats: AtBat[], plays: ProPlay[] | undefined, i: number) => {
    const index = atBats.findIndex((atBat) => atBat.i === i);
    if (index < 0) return null;
    const atBat = atBats[index];
    const previous = atBats[index - 1];
    const sameHalf = previous && previous.inning === atBat.inning && previous.top === atBat.top;
    const outs = sameHalf ? previous.outs ?? 0 : 0;
    if (!plays) return { outs, bases: null };
    const bases = new Set<string>();
    const start = atBats.findIndex((item) => item.inning === atBat.inning && item.top === atBat.top);
    for (let k = start; k < index; k++) {
        const play = plays.find((item) => item.i === atBats[k].i);
        for (const runner of play?.runners ?? []) {
            if (runner.from) bases.delete(runner.from);
            if (runner.to && runner.to !== 'score' && !runner.out) bases.add(runner.to);
        }
    }
    return { outs, bases: { first: bases.has('1B'), second: bases.has('2B'), third: bases.has('3B') } };
};

/** Quiénes anotaron en el turno (ids, en orden) */
export const scorersOf = (play: ProPlay | undefined) => (play?.runners ?? []).filter((runner) => runner.to === 'score' || runner.scored).map((runner) => runner.id).filter((id): id is number => typeof id === 'number');

/** Marcador antes del turno `i` */
export const scoreBefore = (atBats: AtBat[], i: number) => {
    const index = atBats.findIndex((atBat) => atBat.i === i);
    for (let k = index - 1; k >= 0; k--) {
        const atBat = atBats[k];
        if (atBat.away !== null && atBat.home !== null) return { away: atBat.away, home: atBat.home };
    }
    return { away: 0, home: 0 };
};

export type LeadChange = 'ahead' | 'tie' | 'extend' | 'cut' | null;

/** Qué hizo la jugada con el marcador para el equipo que bateaba */
export const leadChange = (before: { away: number; home: number }, after: { away: number | null; home: number | null }, batting: Side): LeadChange => {
    if (after.away === null || after.home === null) return null;
    const now = { away: after.away, home: after.home };
    const other = batting === 'away' ? 'home' : 'away';
    const runs = now[batting] - before[batting];
    if (runs <= 0) return null;
    const diffBefore = before[batting] - before[other];
    const diffAfter = now[batting] - now[other];
    if (diffAfter === 0) return 'tie';
    if (diffBefore <= 0 && diffAfter > 0) return 'ahead';
    if (diffBefore > 0) return 'extend';
    return 'cut';
};

export interface SwingPlay {
    play: WinProbPlay;
    atBat: AtBat;
    /** Equipo al que favoreció */
    side: Side;
    /** Puntos que ganó ese equipo */
    gain: number;
    /** Probabilidad de ese equipo antes y después (0-100) */
    before: number;
    after: number;
}

/** Una jugada de la probabilidad de ganar vista desde el equipo al que favoreció */
export const swingOf = (play: WinProbPlay, atBats: AtBat[]): SwingPlay | null => {
    const atBat = atBats.find((item) => item.i === play.i);
    if (!atBat || !play.wpa) return null;
    const side: Side = play.wpa > 0 ? 'home' : 'away';
    const homeBefore = play.home - play.wpa;
    const before = side === 'home' ? homeBefore : 100 - homeBefore;
    const after = side === 'home' ? play.home : 100 - play.home;
    return { play, atBat, side, gain: Math.abs(play.wpa), before: Math.round(before * 10) / 10, after: Math.round(after * 10) / 10 };
};

/** Las jugadas clave de MLB (las 3 de mayor |WPA|), de mayor a menor */
export const keySwings = (winProb: WinProb | undefined, atBats: AtBat[]) =>
    (winProb?.key ?? [])
        .map((i) => winProb?.plays.find((play) => play.i === i))
        .map((play) => (play ? swingOf(play, atBats) : null))
        .filter((swing): swing is SwingPlay => swing !== null);

/** Presión más alta del juego */
export const maxLeverage = (winProb: WinProb | undefined) => (winProb?.plays ?? []).reduce((top, play) => Math.max(top, play.li ?? 0), 0);

/** Pico del equipo `side` (su mayor probabilidad) y en qué jugada */
export const peakFor = (winProb: WinProb | undefined, side: Side) => {
    let best: { value: number; play: WinProbPlay } | null = null;
    for (const play of winProb?.plays ?? []) {
        const value = side === 'home' ? play.home : 100 - play.home;
        if (!best || value > best.value) best = { value: Math.round(value * 10) / 10, play };
    }
    return best;
};

/** Lo más bajo que estuvo el equipo `side` desde la jugada `i` (sin contarla) */
export const floorAfter = (winProb: WinProb | undefined, side: Side, i: number) => {
    const plays = winProb?.plays ?? [];
    const position = plays.findIndex((play) => play.i === i);
    if (position < 0) return null;
    const rest = plays.slice(position);
    if (!rest.length) return null;
    return Math.round(Math.min(...rest.map((play) => (side === 'home' ? play.home : 100 - play.home))) * 10) / 10;
};

/** Primera jugada de cada entrada (para los rótulos del eje de la probabilidad) */
export const inningStarts = (plays: Pick<WinProbPlay, 'inning'>[]) => {
    const starts: { index: number; inning: number }[] = [];
    plays.forEach((play, index) => {
        if (play.inning !== null && !starts.some((start) => start.inning === play.inning)) starts.push({ index, inning: play.inning });
    });
    return starts;
};

// ---------------------------------------------------------------- Final: historia (mejor pitcheo, batazo, entrada grande)

/** El ponche que más ayudó al equipo del lanzador (por WPA); sin probabilidad, el de mayor presión no se sabe: null */
export const bestStrikeout = (winProb: WinProb | undefined, atBats: AtBat[]) => {
    let best: { atBat: AtBat; gain: number; play: WinProbPlay } | null = null;
    for (const play of winProb?.plays ?? []) {
        const atBat = atBats.find((item) => item.i === play.i);
        if (!atBat || !atBat.event?.startsWith('strikeout') || !atBat.pitches.length) continue;
        // El que lanza es el del otro lado: si batea el visitante (alta), lanza el local
        const gain = atBat.top ? play.wpa : -play.wpa;
        if (gain > 0 && (!best || gain > best.gain)) best = { atBat, gain: Math.round(gain * 10) / 10, play };
    }
    return best;
};

/** Conteo antes del último pitcheo del turno («2-2») */
export const countBeforeLast = (atBat: AtBat) => {
    const previous = atBat.pitches[atBat.pitches.length - 2];
    return previous ? `${previous.b ?? 0}-${previous.s ?? 0}` : '0-0';
};

/** Dónde fue el pitcheo para el bateador: arriba/medio/abajo, adentro/centro/afuera y si fue en la zona */
export const pitchSpot = (pitch: { x: number | null; z: number | null; top: number | null; bot: number | null; zone: number | null }, batterSide: string | null) => {
    if (pitch.x === null || pitch.z === null) return null;
    const top = pitch.top ?? 3.4;
    const bot = pitch.bot ?? 1.6;
    const third = (top - bot) / 3;
    const height = pitch.z > top - third ? 'high' : pitch.z < bot + third ? 'low' : 'middle';
    // x de MLB: vista del receptor; negativo = lado de 3.ª = adentro para el derecho
    const halfPlate = 17 / 24;
    const inside = batterSide === 'L' ? pitch.x > halfPlate / 3 : pitch.x < -halfPlate / 3;
    const outside = batterSide === 'L' ? pitch.x < -halfPlate / 3 : pitch.x > halfPlate / 3;
    const side = inside ? 'inside' : outside ? 'outside' : 'center';
    const inZone = pitch.zone !== null ? pitch.zone >= 1 && pitch.zone <= 9 : Math.abs(pitch.x) <= halfPlate && pitch.z <= top && pitch.z >= bot;
    return { height, side, inZone } as const;
};

/** Media entrada con más carreras (a igualdad, la de más hits y luego la más tardía) */
export const bigInning = (linescore: GamePro['linescore'] | null | undefined, fallback: GameDetail['linescore']) => {
    let best: { inning: number; side: Side; runs: number; hits: number | null } | null = null;
    const rows = linescore?.length ? linescore : fallback.map((inning) => ({ n: inning.n, away: { r: inning.away, h: null, e: null, lob: null } as LineHalf, home: { r: inning.home, h: null, e: null, lob: null } as LineHalf }));
    for (const inning of rows) {
        for (const side of ['away', 'home'] as const) {
            const runs = inning[side].r ?? 0;
            const hits = inning[side].h;
            if (runs <= 0) continue;
            if (!best || runs > best.runs || (runs === best.runs && (hits ?? 0) >= (best.hits ?? 0))) best = { inning: inning.n, side, runs, hits };
        }
    }
    return best;
};

/** Turnos de una media entrada */
export const halfInning = (atBats: AtBat[], inning: number, side: Side) => atBats.filter((atBat) => atBat.inning === inning && atBat.top === (side === 'away') && atBat.complete);

// ---------------------------------------------------------------- Final: informe de pitcheo

export interface PitcherSpan {
    id: number;
    side: Side;
    starter: boolean;
    /** Dónde empieza y cuánto dura, en entradas (5.0 IP desde el principio → start 0, length 5) */
    start: number;
    length: number;
    outs: number | null;
    /** Entró sin outs en la entrada (abrió entrada) */
    openedInning: boolean;
    ir: number;
    irs: number;
}

/** Barra de cada lanzador por las entradas que lanzó (con los outs que ya había al entrar) */
export const pitcherSpans = (side: Side, pitchers: ProPitcher[], atBats: AtBat[]): PitcherSpan[] =>
    pitchers.map((pitcher) => {
        const first = atBats.find((atBat) => atBat.pitcher.id === pitcher.id);
        let start = pitcher.inn ? pitcher.inn[0] - 1 : 0;
        let openedInning = true;
        if (first) {
            const index = atBats.indexOf(first);
            const previous = atBats[index - 1];
            const outsBefore = previous && previous.inning === first.inning && previous.top === first.top ? previous.outs ?? 0 : 0;
            start = first.inning - 1 + outsBefore / 3;
            openedInning = outsBefore === 0 && !(previous && previous.inning === first.inning && previous.top === first.top);
        }
        return { id: pitcher.id, side, starter: pitcher.starter, start, length: (pitcher.outs ?? 0) / 3, outs: pitcher.outs, openedInning, ir: pitcher.ir, irs: pitcher.irs };
    });

/** Porcentaje de strikes redondeado (null sin pitcheos) */
export const strikePct = (pitches: number | null | undefined, strikes: number | null | undefined) =>
    pitches && strikes !== null && strikes !== undefined ? Math.round((strikes / pitches) * 100) : null;

/** Relevista con más ponches (del box del Lite: lanzadores que no abrieron) */
export const reliefStrikeouts = (game: GameDetail) => {
    let best: { id: number; name: string; k: number; ip: string; side: Side } | null = null;
    for (const side of ['away', 'home'] as const) {
        game.box[side].pitchers.slice(1).forEach((line) => {
            if (line.k > 0 && (!best || line.k > best.k)) best = { id: line.id, name: line.name, k: line.k, ip: line.ip, side };
        });
    }
    return best as { id: number; name: string; k: number; ip: string; side: Side } | null;
};

/** Lado del equipo de un pelotero en el juego */
export const sideOfTeam = (game: Pick<GameDetail, 'away' | 'home'>, teamId: number | null | undefined): Side | null =>
    teamId === game.away.id ? 'away' : teamId === game.home.id ? 'home' : null;
