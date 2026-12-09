const { MLB_API_BASE, LEAGUES } = require('../../config/constants');
const http = require('../http');
const { cached } = require('../../utils/cache');

// Línea de temporada de varios peloteros a la vez (bullpen y banca de «En el terreno» PRO): EFE e IP de los
// lanzadores, OPS y turnos de los bateadores, de una temporada concreta de la liga. Sirve para mostrar la
// temporada anterior cuando la vigente apenas empieza (el box de MLB solo trae la vigente: «-.--» y «.000»).
// Una sola llamada a MLB (/people con stats hidratadas); si no responde (p. ej. el simulador), una por pelotero.
// Cambia como mucho una vez por juego: caché de 6 h.

const SIX_HOURS = 6 * 3600;
const MAX_IDS = 60;

const leagueOf = (leagueKey) => LEAGUES[leagueKey] || LEAGUES.lidom;

const num = (value) => (Number.isFinite(Number(value)) ? Number(value) : null);
const text = (value) => (typeof value === 'string' && value.trim() ? value : null);

// Outs de unas entradas de MLB («6.1» = 19 outs) para elegir la fila con más trabajo
const outsOf = (ip) => {
    const [whole, part] = String(ip ?? '0').split('.');
    return (Number(whole) || 0) * 3 + (Number(part) || 0);
};

/** Una fila de MLB → la línea que usa la app. Pura. */
const lineOf = (stat, group) =>
    group === 'pitching'
        ? { g: num(stat.gamesPlayed ?? stat.gamesPitched), ip: text(stat.inningsPitched), era: text(stat.era), whip: text(stat.whip), k: num(stat.strikeOuts) }
        : { g: num(stat.gamesPlayed), ab: num(stat.atBats), pa: num(stat.plateAppearances), avg: text(stat.avg), ops: text(stat.ops), hr: num(stat.homeRuns) };

/**
 * Personas de MLB con sus stats hidratadas → { [id]: línea } de la temporada y la liga pedidas. Si jugó con varios
 * equipos se usa la fila total (sin equipo) o, si no viene, la de más trabajo; `teams` dice con quién jugó.
 * Quien no tiene filas no sale (la app pone «—»). Pura: se prueba con la respuesta real.
 */
const seasonLinesOf = (data, group, season, leagueId) => {
    const players = {};
    for (const person of data?.people || []) {
        const splits = (person.stats || [])
            .filter((block) => !block.group?.displayName || block.group.displayName === group)
            .flatMap((block) => block.splits || [])
            .filter((split) => split.stat && (!split.season || String(split.season) === String(season)) && (!split.league?.id || !leagueId || split.league.id === leagueId));
        if (!splits.length) continue;
        const total = splits.find((split) => !split.team?.id);
        const work = (split) => (group === 'pitching' ? outsOf(split.stat.inningsPitched) : num(split.stat.plateAppearances) ?? num(split.stat.atBats) ?? 0);
        const chosen = total || [...splits].sort((a, b) => work(b) - work(a))[0];
        const teams = [...new Set(splits.map((split) => split.team?.id).filter(Boolean))];
        players[String(person.id)] = { teams, ...lineOf(chosen.stat, group) };
    }
    return players;
};

const hydrateFor = (group, season, league) => `stats(group=[${group}],type=[season],season=${season},sportId=${league.sportId},leagueId=${league.leagueId})`;

const linesFor = async (ids, group, season, league) => {
    const hydrate = hydrateFor(group, season, league);
    try {
        const data = await http.mlbGet(`${MLB_API_BASE}/people`, { personIds: ids.join(','), hydrate });
        return seasonLinesOf(data, group, season, league.leagueId);
    } catch (error) {
        // Sin la consulta en grupo (el simulador no la tiene): una por pelotero; el que falle queda sin línea
        const rows = await Promise.all(ids.map((id) => http.mlbGet(`${MLB_API_BASE}/people/${id}`, { hydrate }).catch(() => null)));
        // Si no respondió ninguno es MLB la que falla: error (y nada a la caché), no una lista vacía
        if (rows.every((row) => !row)) throw error;
        return seasonLinesOf({ people: rows.flatMap((row) => row?.people || []) }, group, season, league.leagueId);
    }
};

/**
 * @param {number[]} ids
 * @param {'pitching' | 'hitting'} group
 * @returns {Promise<{ league: string, season: number, group: string, players: Record<string, object> }>}
 */
const fetchSeasonLines = (ids, group, leagueKey = 'lidom', season) => {
    const league = leagueOf(leagueKey);
    const list = [...new Set(ids)].filter((id) => Number.isInteger(id) && id > 0).sort((a, b) => a - b).slice(0, MAX_IDS);
    if (!list.length) return Promise.resolve({ league: league.id, season, group, players: {} });
    return cached(`pro_season_lines_${league.id}_${season}_${group}_${list.join('.')}`, SIX_HOURS, async () => ({
        league: league.id,
        season,
        group,
        players: await linesFor(list, group, season, league)
    }));
};

module.exports = { fetchSeasonLines, seasonLinesOf, MAX_IDS };
