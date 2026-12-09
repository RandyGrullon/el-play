const { LEAGUES, MLB_API_BASE } = require('../../config/constants');
const http = require('../http');
const { cached } = require('../../utils/cache');
const { gameState, int } = require('../../utils/transformers');

// Extras de la previa PRO (parte «previa-final»): lo que MLB da para LIDOM y la app no pedía.
// - Estadio del juego con ciudad y medidas (schedule?gamePk&hydrate=venue(location,fieldInfo)).
// - Parques de la liga con su ciudad y de quién son casa (teams?hydrate=venue(location,fieldInfo)): sirve para
//   decir dónde es el próximo choque de la serie particular («el martes 20 en San Francisco de Macorís»).
// - Alineaciones si MLB ya las publicó (schedule hydrate=lineups); antes de eso llegan en null.
// Cada parte por separado: si una llamada falla, esa parte llega en null y el resto sí.

// MLB escribe los nombres de RD sin tildes («San Pedro de Macoris», «Estadio Julian Javier»): solo se corrigen las tildes
const ACCENTS = [
    [/\bMacoris\b/g, 'Macorís'],
    [/\bJulian Javier\b/g, 'Julián Javier'],
    [/\bRepublica Dominicana\b/g, 'República Dominicana']
];
const fixAccents = (text) => (typeof text === 'string' ? ACCENTS.reduce((value, [pattern, replacement]) => value.replace(pattern, replacement), text) : null);

// Segundos [memoria, s-maxage, stale-while-revalidate]: en la previa las alineaciones pueden llegar en cualquier momento
const PREVIA_TTL = {
    preview: [60, 60, 120],
    live: [300, 300, 600],
    final: [3600, 3600, 86400]
};
const VENUES_TTL = 12 * 3600;

const ttlForPrevia = (value) => PREVIA_TTL[value?.state] || PREVIA_TTL.preview;

/** Medidas del parque en pies (solo algunos parques de LIDOM las tienen en MLB) */
const transformField = (info) => {
    if (!info || typeof info !== 'object') return null;
    const field = {
        capacity: int(info.capacity),
        leftLine: int(info.leftLine),
        leftCenter: int(info.leftCenter),
        center: int(info.center),
        rightCenter: int(info.rightCenter),
        rightLine: int(info.rightLine),
        turf: info.turfType || null,
        roof: info.roofType || null
    };
    return Object.values(field).some((value) => value !== null) ? field : null;
};

/** Estadio de MLB → { id, name, city, country, field } */
const transformVenue = (venue) => {
    if (!venue || !venue.name) return null;
    return {
        id: int(venue.id),
        name: fixAccents(venue.name),
        city: fixAccents(venue.location?.city) || null,
        country: venue.location?.country || null,
        field: transformField(venue.fieldInfo)
    };
};

/** Parques de la liga (uno por estadio) con los equipos que juegan ahí de local */
const transformLeagueVenues = (data) => {
    const byId = new Map();
    for (const team of data?.teams || []) {
        const venue = transformVenue(team.venue);
        if (!venue) continue;
        const key = venue.id ?? venue.name;
        const entry = byId.get(key) || { ...venue, homeOf: [] };
        if (team.id && !entry.homeOf.includes(team.id)) entry.homeOf.push(team.id);
        byId.set(key, entry);
    }
    return [...byId.values()];
};

/** Alineación publicada por MLB: los 9 en el orden al bate */
const lineupSide = (players) =>
    Array.isArray(players) && players.length
        ? players
              .filter((player) => player && player.id)
              .map((player, index) => ({
                  id: player.id,
                  name: player.fullName || player.lastFirstName || '',
                  pos: player.primaryPosition?.abbreviation || null,
                  order: index + 1
              }))
        : null;

const transformLineups = (game) => {
    const away = lineupSide(game?.lineups?.awayPlayers);
    const home = lineupSide(game?.lineups?.homePlayers);
    return away || home ? { away, home } : null;
};

/** Parques de la liga (caché de 12 h: cambian una vez por temporada) */
const fetchLeagueVenues = (leagueId = 'lidom') => {
    const league = LEAGUES[leagueId] || LEAGUES.lidom;
    return cached(`pro:previa:venues:${league.id}`, VENUES_TTL, async () =>
        transformLeagueVenues(await http.mlbGet(`${MLB_API_BASE}/teams`, { sportId: league.sportId, leagueIds: league.leagueId, hydrate: 'venue(location,fieldInfo)' }))
    );
};

const settle = async (promise) => {
    try {
        return await promise;
    } catch (error) {
        console.warn(`[previa-final] ${error.message}`);
        return null;
    }
};

/**
 * Extras de la previa de un juego.
 * @returns {Promise<{ gamePk: number, state: string, venue: object|null, venues: object[]|null, lineups: object|null }>}
 */
const fetchPreviewExtras = (gamePk, leagueId = 'lidom') =>
    cached(`pro:previa:${gamePk}:${leagueId}`, (value) => ttlForPrevia(value)[0], async () => {
        const [schedule, venues] = await Promise.all([
            settle(http.mlbGet(`${MLB_API_BASE}/schedule`, { gamePk, hydrate: 'lineups,venue(location,fieldInfo)' })),
            settle(fetchLeagueVenues(leagueId))
        ]);
        const game = schedule?.dates?.[0]?.games?.[0] || null;
        if (schedule && !game) throw Object.assign(new Error(`juego ${gamePk} no está en el calendario`), { response: { status: 404 } });
        const venue = transformVenue(game?.venue);
        // El estadio del juego con «casa de…» si es de la liga
        const known = venue && venues ? venues.find((item) => (venue.id ? item.id === venue.id : item.name === venue.name)) : null;
        return {
            gamePk: Number(gamePk),
            state: game ? gameState(game.status) : 'preview',
            venue: venue ? { ...venue, city: venue.city || known?.city || null, field: venue.field || known?.field || null, homeOf: known?.homeOf || [] } : null,
            venues,
            lineups: game ? transformLineups(game) : null
        };
    });

module.exports = { fetchPreviewExtras, fetchLeagueVenues, transformVenue, transformLeagueVenues, transformLineups, ttlForPrevia, fixAccents };
