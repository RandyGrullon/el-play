// Fantasy PRO, parte «Fantasy y fanáticos»: los últimos 5 juegos de cada pelotero del día con sus puntos de fantasy
// (minibarras «Últ. 5» y el orden «Últimos 5» del selector). Salen del juego a juego de MLB en la liga
// (people?personIds&hydrate=stats(type=gameLog)) de la temporada del día y, si no llegan a 5, de la anterior.
// Los puntos son la misma regla del fantasy (pointsOf de services/players.js). El cliente los junta con los días del
// fantasy (/v2/pro/fantasy/form), que mandan si un juego está en los dos.
const http = require('../http');
const { MLB_API_BASE, LEAGUES } = require('../../config/constants');
const { cached } = require('../../utils/cache');
const fans = require('../fantasyFans');
const { hittingPro, pitchingPro, pointsOf } = require('../players');

const RECENT_GAMES = 5;
const CHUNK = 40;
// Regular, comodín, división, Round Robin y final (y las del Clásico y la Serie del Caribe); nunca primavera ni exhibición
const GAME_TYPES = 'R,F,D,L,W';

/** Temporada de MLB de un día: LIDOM juega de octubre a enero (la 2026-27 es la 2026) */
const seasonOfDay = (league, date) => {
    const year = Number(date.slice(0, 4));
    const month = Number(date.slice(5, 7));
    return league === 'lidom' && month < 7 ? year - 1 : year;
};

/**
 * Juegos de cada pelotero en la liga antes de `date`, del más reciente al más viejo, con sus puntos de fantasy.
 * @param {object[]} people lo que devuelve /people con el gameLog
 * @param {Map<number, 'B' | 'P'>} roles el papel de cada pelotero en el fantasy de ese día
 */
const gamesOf = (people, leagueId, roles, date) => {
    const out = {};
    for (const person of people || []) {
        const role = roles.get(person.id);
        if (!role) continue;
        const group = role === 'P' ? 'pitching' : 'hitting';
        const splits = (person.stats || []).filter((stat) => stat.group?.displayName === group && stat.type?.displayName === 'gameLog').flatMap((stat) => stat.splits || []);
        const seen = new Set();
        const list = [];
        for (const split of splits) {
            const gamePk = split.game?.gamePk;
            if (!gamePk || seen.has(gamePk) || split.league?.id !== leagueId || typeof split.date !== 'string' || split.date >= date) continue;
            seen.add(gamePk);
            const line = role === 'P' ? pitchingPro(split.stat) : hittingPro(split.stat);
            list.push({ date: split.date, gamePk, pts: pointsOf(role, role === 'P' ? null : line, role === 'P' ? line : null), season: Number(split.season) || null });
        }
        if (list.length) out[person.id] = list.sort((a, b) => b.date.localeCompare(a.date) || b.gamePk - a.gamePk);
    }
    return out;
};

/** Últimos 5 de cada pelotero: los de esta temporada y, si no llegan a 5, completados con los de la anterior */
const lastGames = (current, previous, ids) => {
    const players = {};
    for (const id of ids) {
        const list = [...(current[id] || []), ...(previous[id] || [])].slice(0, RECENT_GAMES);
        if (list.length) players[id] = list;
    }
    return players;
};

/** Juego a juego de MLB de una temporada para un grupo de peloteros (en tandas de 40 ids) */
const fetchLogs = async (config, season, ids, group) => {
    const chunks = [];
    for (let index = 0; index < ids.length; index += CHUNK) chunks.push(ids.slice(index, index + CHUNK));
    const pages = await Promise.all(
        chunks.map((chunk) =>
            http.mlbGet(`${MLB_API_BASE}/people`, {
                personIds: chunk.join(','),
                hydrate: `stats(group=[${group}],type=[gameLog],season=${season},sportId=${config.sportId},gameType=[${GAME_TYPES}])`
            })
        )
    );
    return pages.flatMap((page) => page?.people || []);
};

/** GET /v2/pro/fantasy/recent: 30 min (1 min si MLB falló en algo) */
const fantasyRecent = (league, date) =>
    cached(
        `pro_fantasy_recent_${league}_${date}`,
        (value) => (value.partial ? 60 : 1800),
        async () => {
            const config = LEAGUES[league] || LEAGUES.lidom;
            const day = await fans.cachedDay(league, date);
            const roles = new Map(day.players.map((player) => [player.id, player.role === 'P' ? 'P' : 'B']));
            const ids = [...roles.keys()];
            const season = seasonOfDay(league, date);
            let partial = false;
            const load = async (year, wanted) => {
                const groups = [
                    ['hitting', wanted.filter((id) => roles.get(id) === 'B')],
                    ['pitching', wanted.filter((id) => roles.get(id) === 'P')]
                ];
                const people = await Promise.all(
                    groups.map(([group, list]) =>
                        list.length
                            ? fetchLogs(config, year, list, group).catch((error) => {
                                  partial = true;
                                  console.warn(`[fantasyRecent] ${league} ${year} ${group}: ${error.message}`);
                                  return [];
                              })
                            : []
                    )
                );
                return gamesOf(people.flat(), config.leagueId, roles, date);
            };
            const current = await load(season, ids);
            const short = ids.filter((id) => (current[id]?.length ?? 0) < RECENT_GAMES);
            const previous = short.length ? await load(season - 1, short) : {};
            return { league, date, season, players: lastGames(current, previous, ids), partial, updatedAt: new Date().toISOString() };
        },
        { staleSec: 3600 }
    );

module.exports = { RECENT_GAMES, seasonOfDay, gamesOf, lastGames, fantasyRecent };
