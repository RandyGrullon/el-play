// Lógica de Posiciones y Líderes del modo PRO (pura, probada en posiciones.test.ts): carrera por la clasificación,
// línea de corte, cara a cara, la fecha en cifras, situaciones, insignias y los tableros de líderes calculados con
// todas las líneas de la liga (/v2/pro/players) y la misma regla de calificado que Estadísticas PRO
// (2 apariciones por juego del equipo; lanzadores con 0,4 entradas por juego, minOutsPro de pro/estadisticas.ts).
// Todo sale de datos reales: si algo no llega, la función devuelve null y la pantalla no lo pinta.
import { minPlateAppearances } from '../stats';
import { minOutsPro } from './estadisticas';
import type { CalendarGame, LeagueAverages, PhaseRace, ProHittingLine, ProPhaseId, ProPitchingLine, ProPlayerRow, ProStandingRow, SeasonCalendar, SplitType, WinLoss } from '../../types/pro-liga';

// ---------------------------------------------------------------- posiciones

/** Juegos sobre .500 (+15, −2) */
export const overFive = (record: { wins: number; losses: number }) => record.wins - record.losses;

/** Avance de una fase: lo que lleva el equipo que más ha jugado contra lo que juega cada uno */
export const phaseProgress = (rows: readonly { wins: number; losses: number }[], perTeam: number | null | undefined) => {
    const played = rows.reduce((max, row) => Math.max(max, row.wins + row.losses), 0);
    const total = perTeam && perTeam > 0 ? perTeam : null;
    return { played, perTeam: total, share: total ? Math.min(1, played / total) : null };
};

/** «W3» → ganó 3 seguidos; «L1» → perdió 1. null si MLB no manda racha («-») */
export const streakParts = (code: string | null | undefined): { won: boolean; count: number } | null => {
    const match = (code ?? '').match(/^([WL])(\d+)$/);
    return match ? { won: match[1] === 'W', count: Number(match[2]) } : null;
};

/** Ganados de más (+) o de menos (−) contra el récord esperado de MLB; null sin esperado */
export const luckOf = (row: Pick<ProStandingRow, 'wins'> & { pro?: { expected: WinLoss | null } | null }) =>
    row.pro?.expected ? row.wins - row.pro.expected.wins : null;

/** Diferencia de carreras: la de MLB (o la del Clásico, que calcula el servidor) o CA − CP */
export const runDiffOf = (row: { runDiff?: number; runsScored?: number | null; runsAllowed?: number | null; pro?: { runDiff: number | null } | null }) => {
    if (row.pro?.runDiff !== null && row.pro?.runDiff !== undefined) return row.pro.runDiff;
    if (typeof row.runDiff === 'number') return row.runDiff;
    if (typeof row.runsScored === 'number' && typeof row.runsAllowed === 'number') return row.runsScored - row.runsAllowed;
    return null;
};

export type StandingBadge = { kind: 'clinched' } | { kind: 'eliminated' } | { kind: 'elimination'; number: number } | null;

/** Insignia bajo la sigla: clasificado, eliminado o el número de eliminación (solo debajo del corte) */
export const standingBadge = (row: ProStandingRow, advance: number | null): StandingBadge => {
    const pro = row.pro;
    if (!pro) return null;
    if (pro.clinched) return { kind: 'clinched' };
    if (pro.eliminated || pro.eliminationNumber === 'E') return { kind: 'eliminated' };
    if (advance !== null && row.rank > advance && typeof pro.eliminationNumber === 'number' && pro.eliminationNumber > 0) return { kind: 'elimination', number: pro.eliminationNumber };
    return null;
};

export type CutStatus = { kind: 'clinched' } | { kind: 'eliminated' } | { kind: 'in' } | { kind: 'line' } | { kind: 'tied' } | { kind: 'behind'; games: number } | null;

/** Dónde queda un equipo respecto a la línea de corte (para «4.º lugar · en la línea de corte») */
export const cutStatus = (row: ProStandingRow, advance: number | null): CutStatus => {
    const pro = row.pro;
    if (!pro || advance === null) return null;
    if (pro.clinched) return { kind: 'clinched' };
    if (pro.eliminated) return { kind: 'eliminated' };
    const games = pro.cutGamesBack;
    if (games === null || games === undefined) return null;
    if (games < 0) return { kind: 'in' };
    if (games === 0) return row.rank <= advance ? { kind: 'line' } : { kind: 'tied' };
    return { kind: 'behind', games };
};

// ---------------------------------------------------------------- carrera por la clasificación

export interface RaceLine {
    teamId: number;
    /** Juegos sobre .500: values[0] = 0 (inicio) y luego uno por fecha */
    values: number[];
}

export interface RaceModel {
    dates: string[];
    lines: RaceLine[];
    /** Centro de la línea de corte en cada punto (entre el último que pasa y el primero que no) */
    cut: number[] | null;
    /** Dominio simétrico del eje y (al menos ±2) */
    domain: [number, number];
}

/**
 * Líneas de la carrera: juegos sobre .500 de cada equipo al cierre de cada fecha (más el inicio en 0) y el centro
 * de la línea de corte (`advance` equipos pasan). Sin fechas no hay carrera.
 */
export const raceModel = (race: PhaseRace | undefined, teamIds: readonly number[], advance: number | null): RaceModel | null => {
    if (!race || !race.dates.length) return null;
    const lines: RaceLine[] = teamIds
        .filter((id) => race.teams[id])
        .map((id) => {
            const line = race.teams[id];
            return { teamId: id, values: [0, ...line.w.map((wins, index) => wins - (line.l[index] ?? 0))] };
        });
    if (!lines.length) return null;
    const points = race.dates.length + 1;
    const cut =
        advance !== null && advance > 0 && lines.length > advance
            ? Array.from({ length: points }, (_, index) => {
                  const sorted = lines.map((line) => line.values[index]).sort((a, b) => b - a);
                  return (sorted[advance - 1] + sorted[advance]) / 2;
              })
            : null;
    // Medio juego de aire arriba y abajo para que ninguna línea toque el borde
    const reach = Math.max(2, ...lines.flatMap((line) => line.values.map((value) => Math.abs(value) + 0.5)), ...(cut ?? []).map((value) => Math.abs(value) + 0.5));
    const top = Math.ceil(reach);
    return { dates: [...race.dates], lines, cut, domain: [-top, top] };
};

/** Marcas del eje y de la carrera: de 1 en 1 hasta ±4; si no, unas 5 marcas redondas pares */
export const raceTicks = (domain: [number, number]) => {
    const top = domain[1];
    const step = top <= 4 ? 1 : top <= 10 ? 2 : top <= 20 ? 5 : 10;
    const ticks: number[] = [];
    for (let value = -Math.floor(top / step) * step; value <= top; value += step) ticks.push(value);
    return ticks;
};

/** Qué fechas se rotulan en el eje x con pocas marcas: el inicio, unas pocas intermedias y la última (como en la app) */
export const raceDateTicks = (dates: number, max = 3) => {
    if (dates <= 0) return [0];
    if (dates <= max) return [0, ...Array.from({ length: dates }, (_, index) => index + 1)];
    const ticks = new Set<number>([0, dates]);
    for (let k = 1; k < max; k++) ticks.add(Math.round((dates * k) / max));
    return [...ticks].sort((a, b) => a - b);
};

/**
 * En qué orden se intenta rotular cada punto del eje x (0 = inicio): la última fecha, el inicio y luego las de en
 * medio, partiendo cada tramo por la mitad para que las que quepan queden repartidas.
 */
export const tickPriority = (dates: number) => {
    if (dates <= 0) return [0];
    const order = [dates, 0];
    const queue: [number, number][] = [[0, dates]];
    while (queue.length) {
        const [from, to] = queue.shift()!;
        if (to - from < 2) continue;
        const middle = Math.round((from + to) / 2);
        order.push(middle);
        queue.push([from, middle], [middle, to]);
    }
    return order;
};

/** Ancho aproximado de un rótulo en la letra de la app (negrita), de más antes que de menos */
export const textWidth = (text: string, size: number) => {
    let em = 0;
    for (const char of text) {
        if (char === ' ') em += 0.27;
        else if (/[iljIJ1.,:;'|!º·]/.test(char)) em += 0.3;
        else if (/[mwMW]/.test(char)) em += 0.82;
        else if (/[A-ZÁÉÍÓÚÑ]/.test(char)) em += 0.66;
        else em += 0.55;
    }
    return em * size + 2;
};

export interface AxisLabel {
    key: number;
    x: number;
    width: number;
    anchor: 'start' | 'middle' | 'end';
}

/** Dónde empieza y termina un rótulo según su anclaje */
export const labelSpan = (label: Pick<AxisLabel, 'x' | 'width' | 'anchor'>): [number, number] =>
    label.anchor === 'start' ? [label.x, label.x + label.width] : label.anchor === 'end' ? [label.x - label.width, label.x] : [label.x - label.width / 2, label.x + label.width / 2];

/**
 * Rótulos del eje que caben sin pisarse, en el orden de prioridad dado: cada uno entra solo si queda a `gap` px de
 * los ya puestos y de los fijos (`taken`, como «Hoy» de la zona por jugar) y dentro de `bounds`. Devuelve sus claves.
 */
export const fitAxisLabels = (candidates: readonly AxisLabel[], taken: readonly [number, number][] = [], gap = 6, bounds: [number, number] = [-Infinity, Infinity]) => {
    const placed: [number, number][] = [...taken];
    const keys: number[] = [];
    for (const label of candidates) {
        const [from, to] = labelSpan(label);
        if (from < bounds[0] || to > bounds[1]) continue;
        if (placed.some(([start, end]) => from < end + gap && start < to + gap)) continue;
        placed.push([from, to]);
        keys.push(label.key);
    }
    return keys.sort((a, b) => a - b);
};

export interface Box {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
}

/** ¿El segmento a-b toca la caja? (recorte de Liang-Barsky) */
export const segmentHitsBox = (a: readonly [number, number], b: readonly [number, number], box: Box) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    let enter = 0;
    let leave = 1;
    const edges: [number, number][] = [
        [-dx, a[0] - box.x0],
        [dx, box.x1 - a[0]],
        [-dy, a[1] - box.y0],
        [dy, box.y1 - a[1]]
    ];
    for (const [p, q] of edges) {
        if (p === 0) {
            if (q < 0) return false;
            continue;
        }
        const r = q / p;
        if (p < 0) {
            if (r > leave) return false;
            enter = Math.max(enter, r);
        } else {
            if (r < enter) return false;
            leave = Math.min(leave, r);
        }
    }
    return true;
};

/** La primera caja candidata que no toca ninguna línea (agrandada `pad` px): su índice, o null si todas pisan algo */
export const freeBox = (candidates: readonly Box[], lines: readonly (readonly (readonly [number, number])[])[], pad = 4) => {
    for (const [index, box] of candidates.entries()) {
        const grown = { x0: box.x0 - pad, y0: box.y0 - pad, x1: box.x1 + pad, y1: box.y1 + pad };
        const hit = lines.some((points) => points.some((point, at) => segmentHitsBox(points[at - 1] ?? point, point, grown)));
        if (!hit) return index;
    }
    return null;
};

/**
 * Reparte los rótulos del final de las líneas para que no se pisen: cada uno lo más cerca posible de su línea y
 * al menos `gap` px del vecino, dentro de [min, max]. Devuelve las y en el mismo orden.
 */
export const spreadLabels = (targets: readonly number[], gap: number, min: number, max: number) => {
    const order = targets.map((y, index) => ({ y, index })).sort((a, b) => a.y - b.y || a.index - b.index);
    const placed = order.map((item) => item.y);
    for (let index = 0; index < placed.length; index++) {
        placed[index] = Math.max(placed[index], index === 0 ? min : placed[index - 1] + gap);
    }
    // Si se salieron por abajo, se empujan hacia arriba
    for (let index = placed.length - 1; index >= 0; index--) {
        const limit = index === placed.length - 1 ? max : placed[index + 1] - gap;
        placed[index] = Math.min(placed[index], limit);
    }
    const result = new Array<number>(targets.length);
    order.forEach((item, index) => (result[item.index] = placed[index]));
    return result;
};

// ---------------------------------------------------------------- calendario: hoy, cara a cara y la fecha en cifras

const isFinal = (game: CalendarGame) => game.state === 'final' && game.away.score !== null && game.home.score !== null;
const isPending = (game: CalendarGame) => game.state === 'preview' || game.state === 'live';

/** Juegos de la próxima fecha con juegos por jugar o en vivo de la fase (hoy si los hay) */
export const upcomingDay = (calendar: SeasonCalendar | undefined, phase: ProPhaseId, today: string) => {
    const games = (calendar?.games ?? []).filter((game) => game.phase === phase && isPending(game) && game.day >= today);
    if (!games.length) return null;
    const day = games.reduce((first, game) => (game.day < first ? game.day : first), games[0].day);
    return { day, games: games.filter((game) => game.day === day).sort((a, b) => a.date.localeCompare(b.date)) };
};

/** Juegos por jugar de la fase desde hoy (para «Por jugar · 3 juegos hoy») */
export const pendingGames = (calendar: SeasonCalendar | undefined, phase: ProPhaseId, today: string) =>
    (calendar?.games ?? []).filter((game) => game.phase === phase && isPending(game) && game.day >= today);

/** Desde esta diferencia un juego es una paliza; con menos, es solo el mayor margen de la fecha */
export const BLOWOUT_RUNS = 5;

/** Cómo llamar al juego de mayor diferencia de la fecha: paliza (5+), margen (1-4) o nada (sin diferencia) */
export const marginKind = (margin: number | null | undefined): 'blowout' | 'margin' | null =>
    !margin || margin <= 0 ? null : margin >= BLOWOUT_RUNS ? 'blowout' : 'margin';

/** Nombre corto del estadio: sin «Estadio», sin la dedicatoria («Quisqueya Juan Marichal» → «Quisqueya») ni el «de …» */
export const shortVenue = (venue: string | null | undefined) => {
    const name = (venue ?? '')
        .trim()
        .replace(/^Estadio\s+(de\s+Béisbol\s+)?/i, '')
        .replace(/\s+Stadium$/i, '');
    if (/^Quisqueya\b/i.test(name)) return 'Quisqueya';
    // «Panamericano de los Charros» → «Panamericano»
    return name.replace(/\s+(de|del)\s+.+$/i, '') || name;
};

/** Última fecha con juegos terminados de la fase: cuántos, carreras por juego y la mayor paliza */
export const lastDayNumbers = (calendar: SeasonCalendar | undefined, phase: ProPhaseId) => {
    const finals = (calendar?.games ?? []).filter((game) => game.phase === phase && isFinal(game));
    if (!finals.length) return null;
    const day = finals.reduce((last, game) => (game.day > last ? game.day : last), finals[0].day);
    const games = finals.filter((game) => game.day === day);
    const runs = games.reduce((total, game) => total + (game.away.score ?? 0) + (game.home.score ?? 0), 0);
    const blowout = games.reduce<{ game: CalendarGame; margin: number } | null>((best, game) => {
        const margin = Math.abs((game.away.score ?? 0) - (game.home.score ?? 0));
        return !best || margin > best.margin ? { game, margin } : best;
    }, null);
    const dates = calendar?.race[phase]?.dates ?? [];
    const position = dates.indexOf(day);
    return { day, number: position >= 0 ? position + 1 : null, games: games.length, runsPerGame: runs / games.length, blowout };
};

export interface HeadToHeadCell {
    wins: number;
    losses: number;
    /** Juegos terminados entre los dos */
    played: number;
    /** Día del próximo duelo por jugar (YYYY-MM-DD) */
    next: string | null;
}

/** Matriz del cara a cara: matrix[fila][columna] = récord de la fila contra la columna (null en la diagonal) */
export const headToHeadMatrix = (calendar: SeasonCalendar | undefined, phase: ProPhaseId, teamIds: readonly number[], today: string): (HeadToHeadCell | null)[][] => {
    const records = calendar?.headToHead[phase] ?? {};
    const games = (calendar?.games ?? []).filter((game) => game.phase === phase && isPending(game) && game.day >= today).sort((a, b) => a.date.localeCompare(b.date));
    return teamIds.map((team) =>
        teamIds.map((rival) => {
            if (team === rival) return null;
            const record = records[team]?.[rival];
            const next = games.find((game) => (game.away.id === team && game.home.id === rival) || (game.away.id === rival && game.home.id === team));
            const wins = record?.wins ?? 0;
            const losses = record?.losses ?? 0;
            return { wins, losses, played: wins + losses, next: next?.day ?? null };
        })
    );
};

/** Parejas que todavía no se han visto y el día en que ya se habrán cruzado todas (null si ya se vieron todas) */
export const pairsPending = (matrix: readonly (HeadToHeadCell | null)[][]) => {
    let pairs = 0;
    let pending = 0;
    let by: string | null = null;
    let unknown = false;
    for (let row = 0; row < matrix.length; row++) {
        for (let column = row + 1; column < matrix.length; column++) {
            const cell = matrix[row][column];
            if (!cell) continue;
            pairs++;
            if (cell.played > 0) continue;
            pending++;
            if (!cell.next) unknown = true;
            else if (!by || cell.next > by) by = cell.next;
        }
    }
    return { pairs, pending, by: unknown ? null : by };
};

/** Resultados de los últimos 10 de un equipo (del más reciente al más viejo) según el calendario */
export const formResults = (calendar: SeasonCalendar | undefined, teamId: number): ('W' | 'L')[] | null => {
    const form = calendar?.form[teamId];
    return form ? form.slice(0, 10).map((game) => (game.isWin ? 'W' : 'L')) : null;
};

// ---------------------------------------------------------------- situaciones (mapa de récords)

export const SITUATIONS: readonly SplitType[] = ['home', 'away', 'day', 'night', 'left', 'right', 'oneRun', 'extraInning', 'winners'];

export const gamesOf = (record: WinLoss | null | undefined) => (record ? record.wins + record.losses : 0);

/** % de victorias de un récord (null sin juegos) */
export const winShare = (record: WinLoss | null | undefined) => {
    const games = gamesOf(record);
    return record && games > 0 ? record.wins / games : null;
};

/** Situaciones con al menos un juego de algún equipo (las vacías no salen como columnas) */
export const activeSituations = (rows: readonly ProStandingRow[]) => SITUATIONS.filter((id) => rows.some((row) => gamesOf(row.pro?.splits?.[id]) > 0));

/** Para ordenar el mapa: % de victorias; sin juegos (0-0) es neutro, entre los que van arriba y abajo de .500 */
export const situationSortValue = (record: WinLoss | null | undefined) => winShare(record) ?? 0.4999;

// ---------------------------------------------------------------- líderes

export type LeaderGroupId = 'power' | 'contact' | 'discipline' | 'pitching' | 'fantasy';
export type LeaderCategoryId =
    | 'hr'
    | 'rbi'
    | 'slg'
    | 'iso'
    | 'avg'
    | 'h'
    | 'ops'
    | 'd'
    | 'obp'
    | 'bb'
    | 'bbPct'
    | 'kPct'
    | 'era'
    | 'k'
    | 'w'
    | 'sv'
    | 'pts'
    | 'ppgB'
    | 'ppgP'
    | 'ptsRP'
    | 'sb'
    | 'whip'
    | 'ip'
    | 'k9'
    | 'bb9'
    | 'fip'
    | 'hld';

/** Quién entra: bateadores, lanzadores, relevistas o todos (fantasy) */
export type LeaderPool = 'B' | 'P' | 'RP' | 'all';

export interface LeaderContext {
    /** Juegos del equipo que más ha jugado (regla de calificado de Estadísticas) */
    teamGames: number;
    /** Constante FIP de la liga (de /v2/pro/team-stats) */
    fip: number | null;
}

export interface LeaderCategory {
    id: LeaderCategoryId;
    pool: LeaderPool;
    /** count: conteo (nadie entra con 0); rate: tasa (solo calificados) */
    kind: 'count' | 'rate';
    lowerIsBetter?: boolean;
    value: (row: ProPlayerRow, context: LeaderContext) => number | null;
    /** Cómo se escribe (también decide los empates: mismo texto = empate) */
    format: (value: number) => string;
    /** Promedio de la liga para la barra de las tasas */
    average?: (averages: LeagueAverages) => number | null;
}

const num = (value: string | number | null | undefined) => {
    const parsed = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''));
    return Number.isFinite(parsed) ? parsed : null;
};

/** Promedio de bateo sin el cero de delante: .315, 1.039 */
export const rate3 = (value: number) => value.toFixed(3).replace(/^(-?)0(?=\.)/, '$1');
const fixed = (digits: number) => (value: number) => value.toFixed(digits);
const whole = (value: number) => String(Math.round(value));
const pctText = (value: number) => `${value.toFixed(1)}%`;
/** Entradas en notación de béisbol a partir de outs: 151 → «50.1» */
export const ipFromOuts = (outs: number) => `${Math.floor(outs / 3)}.${Math.round(outs) % 3}`;

const perPa = (row: ProPlayerRow, count: (h: NonNullable<ProPlayerRow['hitting']>) => number) => {
    const h = row.hitting;
    return h && h.pa > 0 ? (count(h) / h.pa) * 100 : null;
};
const perNine = (row: ProPlayerRow, count: (p: ProPitchingLine) => number) => {
    const p = row.pitching;
    return p && p.outs > 0 ? (count(p) * 27) / p.outs : null;
};

/** FIP con la constante de la liga: (13·HR + 3·(BB + GP) − 2·K) / IP + constante */
export const fipOf = (pitching: Pick<ProPitchingLine, 'hr' | 'bb' | 'hbp' | 'k' | 'outs'> | null | undefined, constant: number | null) => {
    if (!pitching || !(pitching.outs > 0) || constant === null || !Number.isFinite(constant)) return null;
    return (13 * pitching.hr + 3 * (pitching.bb + (pitching.hbp ?? 0)) - 2 * pitching.k) / (pitching.outs / 3) + constant;
};

/**
 * Poder aislado exacto con los conteos: (2B + 2·3B + 3·HR) / VB. Restar el SLG y el AVG que manda MLB (ya
 * redondeados a 3 cifras) se equivoca por .001 e inventa o pierde empates.
 */
export const isoOf = (hitting: Pick<ProHittingLine, 'd' | 't' | 'hr' | 'ab'> | null | undefined) =>
    hitting && hitting.ab > 0 ? (hitting.d + 2 * hitting.t + 3 * hitting.hr) / hitting.ab : null;

/** Relevista: menos de la mitad de sus juegos como abridor */
export const isReliever = (row: ProPlayerRow) => !!row.pitching && row.pitching.g > 0 && row.pitching.gs * 2 < row.pitching.g;

export const LEADER_CATEGORIES: Record<LeaderCategoryId, LeaderCategory> = {
    hr: { id: 'hr', pool: 'B', kind: 'count', value: (r) => r.hitting?.hr ?? null, format: whole },
    rbi: { id: 'rbi', pool: 'B', kind: 'count', value: (r) => r.hitting?.rbi ?? null, format: whole },
    slg: { id: 'slg', pool: 'B', kind: 'rate', value: (r) => num(r.hitting?.slg), format: rate3, average: (a) => num(a.slg) },
    iso: { id: 'iso', pool: 'B', kind: 'rate', value: (r) => isoOf(r.hitting), format: rate3, average: (a) => num(a.iso) },
    avg: { id: 'avg', pool: 'B', kind: 'rate', value: (r) => num(r.hitting?.avg), format: rate3, average: (a) => num(a.avg) },
    h: { id: 'h', pool: 'B', kind: 'count', value: (r) => r.hitting?.h ?? null, format: whole },
    ops: { id: 'ops', pool: 'B', kind: 'rate', value: (r) => num(r.hitting?.ops), format: rate3, average: (a) => num(a.ops) },
    d: { id: 'd', pool: 'B', kind: 'count', value: (r) => r.hitting?.d ?? null, format: whole },
    obp: { id: 'obp', pool: 'B', kind: 'rate', value: (r) => num(r.hitting?.obp), format: rate3, average: (a) => num(a.obp) },
    bb: { id: 'bb', pool: 'B', kind: 'count', value: (r) => r.hitting?.bb ?? null, format: whole },
    bbPct: { id: 'bbPct', pool: 'B', kind: 'rate', value: (r) => perPa(r, (h) => h.bb), format: pctText, average: (a) => a.bbPct },
    kPct: { id: 'kPct', pool: 'B', kind: 'rate', lowerIsBetter: true, value: (r) => perPa(r, (h) => h.k), format: pctText, average: (a) => a.kPct },
    era: { id: 'era', pool: 'P', kind: 'rate', lowerIsBetter: true, value: (r) => num(r.pitching?.era), format: fixed(2), average: (a) => num(a.era) },
    k: { id: 'k', pool: 'P', kind: 'count', value: (r) => r.pitching?.k ?? null, format: whole },
    w: { id: 'w', pool: 'P', kind: 'count', value: (r) => r.pitching?.w ?? null, format: whole },
    sv: { id: 'sv', pool: 'P', kind: 'count', value: (r) => r.pitching?.sv ?? null, format: whole },
    pts: { id: 'pts', pool: 'all', kind: 'count', value: (r) => (r.g > 0 ? r.pts : null), format: (v) => String(Math.round(v * 10) / 10) },
    ppgB: { id: 'ppgB', pool: 'B', kind: 'rate', value: (r) => (r.g > 0 ? r.ppg : null), format: fixed(1) },
    ppgP: { id: 'ppgP', pool: 'P', kind: 'rate', value: (r) => (r.g > 0 ? r.ppg : null), format: fixed(1) },
    ptsRP: { id: 'ptsRP', pool: 'RP', kind: 'count', value: (r) => (r.g > 0 ? r.pts : null), format: (v) => String(Math.round(v * 10) / 10) },
    sb: { id: 'sb', pool: 'B', kind: 'count', value: (r) => r.hitting?.sb ?? null, format: whole },
    whip: { id: 'whip', pool: 'P', kind: 'rate', lowerIsBetter: true, value: (r) => num(r.pitching?.whip), format: fixed(2), average: (a) => num(a.whip) },
    ip: { id: 'ip', pool: 'P', kind: 'count', value: (r) => r.pitching?.outs ?? null, format: ipFromOuts },
    k9: { id: 'k9', pool: 'P', kind: 'rate', value: (r) => perNine(r, (p) => p.k), format: fixed(1), average: (a) => a.k9 },
    bb9: { id: 'bb9', pool: 'P', kind: 'rate', lowerIsBetter: true, value: (r) => perNine(r, (p) => p.bb), format: fixed(1), average: (a) => a.bb9 },
    fip: { id: 'fip', pool: 'P', kind: 'rate', lowerIsBetter: true, value: (r, c) => fipOf(r.pitching, c.fip), format: fixed(2), average: (a) => num(a.era) },
    hld: { id: 'hld', pool: 'P', kind: 'count', value: (r) => r.pitching?.hld ?? null, format: whole }
};

/** Las cuatro tarjetas de cada grupo del tablero (como el diseño) */
export const LEADER_GROUPS: Record<LeaderGroupId, LeaderCategoryId[]> = {
    power: ['hr', 'rbi', 'slg', 'iso'],
    contact: ['avg', 'h', 'ops', 'd'],
    discipline: ['obp', 'bb', 'bbPct', 'kPct'],
    pitching: ['era', 'k', 'w', 'sv'],
    fantasy: ['pts', 'ppgB', 'ppgP', 'ptsRP']
};

/** Categorías avanzadas: siempre de la temporada regular */
export const ADVANCED_CATEGORIES: LeaderCategoryId[] = ['sb', 'whip', 'ip', 'k9', 'bb9', 'fip', 'hld'];

/** Calificado para las tasas: bateadores por apariciones y lanzadores por outs, como en Estadísticas PRO */
export const isQualified = (row: ProPlayerRow, pool: LeaderPool, teamGames: number) => {
    const minimums = qualifierMinimums(teamGames);
    if (pool === 'B') return (row.hitting?.pa ?? 0) >= minimums.pa;
    if (pool === 'P' || pool === 'RP') return (row.pitching?.outs ?? 0) >= minimums.outs;
    return true;
};

const inPool = (row: ProPlayerRow, pool: LeaderPool) => {
    if (pool === 'B') return !!row.hitting && row.hitting.pa > 0;
    if (pool === 'P') return !!row.pitching && row.pitching.outs > 0;
    if (pool === 'RP') return isReliever(row) && (row.pitching?.outs ?? 0) > 0;
    return row.g > 0;
};

export interface RankedLeader {
    row: ProPlayerRow;
    value: number;
    display: string;
    /** Puesto con empates («T-4»: 4, 4, 4, 7…) */
    rank: number;
    tied: boolean;
}

export interface LeaderBoard {
    category: LeaderCategory;
    /** Hasta `limit` filas, del mejor al peor */
    leaders: RankedLeader[];
    /** Empatados en el último puesto que no caben («+2 empatados») */
    tiedOut: RankedLeader[];
    /** Cuántos entran en la categoría (calificados en las tasas, con más de 0 en los conteos) */
    eligible: number;
    /** Promedio de la liga (tasas) para la barra */
    average: number | null;
}

/** Todos los que entran en una categoría, ya ordenados y con su puesto (empates por el valor escrito) */
export const rankAll = (rows: readonly ProPlayerRow[], category: LeaderCategory, context: LeaderContext): RankedLeader[] => {
    const entries = rows
        .filter((row) => inPool(row, category.pool))
        .filter((row) => category.kind === 'count' || isQualified(row, category.pool, context.teamGames))
        .map((row) => ({ row, value: category.value(row, context) }))
        .filter((item): item is { row: ProPlayerRow; value: number } => item.value !== null && Number.isFinite(item.value) && (category.kind === 'rate' || item.value > 0))
        .map((item) => ({ ...item, display: category.format(item.value) }));
    const better = (a: number, b: number) => (category.lowerIsBetter ? a - b : b - a);
    entries.sort((a, b) => better(a.value, b.value) || a.row.name.localeCompare(b.row.name, 'es'));
    const ranked: RankedLeader[] = [];
    entries.forEach((entry, index) => {
        const previous = ranked[index - 1];
        const rank = previous && previous.display === entry.display ? previous.rank : index + 1;
        ranked.push({ ...entry, rank, tied: false });
    });
    for (const item of ranked) item.tied = ranked.filter((other) => other.rank === item.rank).length > 1;
    return ranked;
};

/** Tablero de una categoría: top `limit` (con empates) y los empatados que no caben */
export const rankCategory = (rows: readonly ProPlayerRow[], category: LeaderCategory, context: LeaderContext, averages?: LeagueAverages | null, limit = 10): LeaderBoard => {
    const all = rankAll(rows, category, context);
    const top = all.filter((item) => item.rank <= limit);
    return {
        category,
        leaders: top.slice(0, limit),
        tiedOut: top.slice(limit),
        eligible: all.length,
        average: averages && category.average ? category.average(averages) : null
    };
};

/**
 * Largo de la barra de un líder (0 a 1): en los conteos, proporcional al N.º 1 desde 0; en las tasas arranca en el
 * promedio de la liga (si no lo hay, en 0) y el N.º 1 llena la barra.
 */
export const leaderBar = (value: number, best: number, category: Pick<LeaderCategory, 'kind' | 'lowerIsBetter'>, average: number | null) => {
    const hasAverage = category.kind === 'rate' && average !== null && Number.isFinite(average);
    // Menos es mejor sin promedio de la liga: proporción inversa al N.º 1
    if (category.lowerIsBetter && !hasAverage) return value <= 0 ? 1 : Math.min(1, Math.max(0, best / value));
    const base = hasAverage ? (average as number) : 0;
    const span = category.lowerIsBetter ? base - best : best - base;
    if (!(span > 0)) return value === best ? 1 : 0;
    const share = category.lowerIsBetter ? (base - value) / span : (value - base) / span;
    return Math.min(1, Math.max(0, share));
};

/**
 * Ventaja del N.º 1 sobre el 2.º de la lista: 0 si el 2.º está empatado con él (no se mide contra el 3.º);
 * null si no hay segundo
 */
export const marginOverSecond = (board: Pick<LeaderBoard, 'leaders'>) => {
    const [first, second] = board.leaders;
    if (!first || !second) return null;
    return second.rank === first.rank ? 0 : Math.abs(first.value - second.value);
};

/** Todos los empatados en el N.º 1, también los que no caben en el top (`tiedOut`) */
export const firstsOf = (board: Pick<LeaderBoard, 'leaders' | 'tiedOut'>) => [...board.leaders, ...board.tiedOut].filter((item) => item.rank === 1);

/** Histograma de valores en `bins` tramos iguales; `binOf` dice en qué tramo cae un valor */
export const histogram = (values: readonly number[], bins = 8) => {
    const finite = values.filter((value) => Number.isFinite(value));
    const counts = new Array<number>(bins).fill(0);
    if (!finite.length) return { counts, min: 0, max: 0, binOf: () => 0 };
    const min = Math.min(...finite);
    const max = Math.max(...finite);
    const binOf = (value: number) => (max === min ? bins - 1 : Math.min(bins - 1, Math.max(0, Math.floor(((value - min) / (max - min)) * bins))));
    for (const value of finite) counts[binOf(value)]++;
    return { counts, min, max, binOf };
};

/**
 * Triple corona: quién va primero en cada una de las tres (con empates), si alguien las lidera todas y quiénes
 * están en el top 10 de las tres.
 */
export const tripleCrown = (boards: readonly LeaderBoard[]) => {
    const firsts = boards.map(firstsOf);
    const ids = (board: LeaderBoard) => new Set([...board.leaders, ...board.tiedOut].map((item) => item.row.id));
    const sets = boards.map(ids);
    const leadsAll = firsts.length > 0 && firsts.every((list) => list.length > 0) ? firsts[0].filter((item) => firsts.every((list) => list.some((other) => other.row.id === item.row.id))).map((item) => item.row) : [];
    const order = boards[0] ? [...boards[0].leaders, ...boards[0].tiedOut] : [];
    const inAll = order.filter((item) => sets.every((set) => set.has(item.row.id))).map((item) => item.row);
    return { firsts, leadsAll, inAll };
};

/** Mínimos para calificar con la regla de Estadísticas PRO: apariciones de los bateadores y outs de los lanzadores */
export const qualifierMinimums = (teamGames: number) => ({ pa: minPlateAppearances(teamGames), outs: minOutsPro(teamGames) });

// Partículas que van con el apellido («De La Cruz», «De Los Santos», «Van der Meer») y sufijos («Rojas Jr.»)
const PARTICLES = new Set(['de', 'del', 'la', 'las', 'los', 'da', 'das', 'do', 'dos', 'di', 'du', 'van', 'von', 'der', 'den', 'ter', 'ten', 'le', 'st.', 'st']);
const SUFFIXES = new Set(['jr.', 'jr', 'sr.', 'sr', 'ii', 'iii', 'iv']);

/** Divide un nombre en nombre(s) de pila y apellido: el último apellido con sus partículas y su sufijo */
const splitName = (name: string) => {
    const parts = name.split(/\s+/).filter(Boolean);
    let end = parts.length;
    while (end > 1 && SUFFIXES.has(parts[end - 1].toLowerCase())) end--;
    if (end <= 1) return { given: [] as string[], last: parts.join(' ') };
    let start = end - 1;
    while (start > 1 && PARTICLES.has(parts[start - 1].toLowerCase())) start--;
    return { given: parts.slice(0, start), last: parts.slice(start).join(' ') };
};

/**
 * Apellido para rótulos cortos: el último apellido con sus partículas y su sufijo, sin los nombres de pila
 * («Bryan De La Cruz» → «De La Cruz», «José Manuel Fernández» → «Fernández», «Mel Rojas Jr.» → «Rojas Jr.»).
 */
export const surname = (name: string) => splitName(name).last || name;

/** Para comparar apellidos: sin tildes ni mayúsculas («Rodriguez» = «Rodríguez») */
const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Nombre corto con las tildes del nombre completo: MLB manda «Aguilas» aunque el equipo es «Águilas Cibaeñas» */
export const accentedShortName = (short: string | null | undefined, name: string) => {
    if (!short) return '';
    const words = name.split(/\s+/).filter(Boolean);
    const size = short.split(/\s+/).filter(Boolean).length;
    for (let start = 0; start + size <= words.length; start++) {
        const piece = words.slice(start, start + size).join(' ');
        if (fold(piece) === fold(short)) return piece;
    }
    return short;
};

/**
 * Rótulos cortos sin confusiones entre los peloteros que se ven en pantalla: el apellido solo; si dos comparten
 * apellido, la inicial delante («B. De La Cruz» y «O. De La Cruz») y, si también comparten inicial, las letras
 * que hagan falta («Ad. Rodríguez», «Al. Rodríguez»).
 */
export const shortLabels = (people: readonly { id: number; name: string }[]) => {
    const unique = [...new Map(people.map((person) => [person.id, person])).values()];
    const groups = new Map<string, { id: number; name: string; given: string; last: string }[]>();
    for (const person of unique) {
        const { given, last } = splitName(person.name);
        const key = fold(last || person.name);
        const list = groups.get(key) ?? [];
        list.push({ id: person.id, name: person.name, given: given[0] ?? '', last: last || person.name });
        groups.set(key, list);
    }
    const labels = new Map<number, string>();
    for (const list of groups.values()) {
        for (const person of list) {
            const others = list.filter((other) => other.id !== person.id);
            if (!others.length || !person.given) {
                labels.set(person.id, person.last);
                continue;
            }
            const mine = fold(person.given);
            let size = 1;
            while (size < mine.length && others.some((other) => fold(other.given).startsWith(mine.slice(0, size)))) size++;
            const prefix = person.given.slice(0, size);
            labels.set(person.id, size >= person.given.length ? `${person.given} ${person.last}` : `${prefix}. ${person.last}`);
        }
    }
    return labels;
};

/** Une una lista como se dice: «a», «a y b», «a, b y c» (`and` es « y » o « and ») */
export const joinList = (items: readonly string[], and: string) =>
    items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')}${and}${items[items.length - 1]}`;

/** Juegos del equipo que más ha jugado (como Estadísticas: el bateador con más juegos) */
export const teamGamesOf = (rows: readonly ProPlayerRow[]) => rows.reduce((max, row) => Math.max(max, row.hitting?.g ?? 0), 0);

/** Con menos de estos juegos por equipo en la regular, Líderes muestra la temporada anterior completa */
export const MIN_TEAM_GAMES = 10;

/**
 * Temporada de los líderes: la de las posiciones; en LIDOM, si la nueva lleva muy pocos juegos en la regular,
 * la anterior completa (y la pantalla lo dice). `preferCurrent` es el «ver la nueva igual» del usuario.
 */
export const leadersSeason = (
    standings: { season: number; isPreviousSeason: boolean; type: string; regular?: readonly { wins: number; losses: number }[] } | undefined,
    preferCurrent = false
) => {
    if (!standings) return null;
    const games = standings.type === 'lidom' && standings.regular ? phaseProgress(standings.regular, null).played : null;
    const thin = standings.type === 'lidom' && !standings.isPreviousSeason && games !== null && games < MIN_TEAM_GAMES;
    return { season: thin && !preferCurrent ? standings.season - 1 : standings.season, current: standings.season, games, thin, fallback: thin && !preferCurrent };
};
