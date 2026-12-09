const { MLB_API_BASE, LEAGUES } = require('../../config/constants');
const http = require('../http');
const { cached } = require('../../utils/cache');
const { getSeasonInfo } = require('../season');

// Repertorio de la temporada de un lanzador (MLB pitchArsenal) para la hoja de zona PRO: uso, cantidad y velocidad
// media de cada tipo. En LIDOM solo cuenta los pitcheos con rastreo (en 2025 Micheli y Julián Javier no tenían),
// por eso se manda `total` para decirlo. Sin `season` se usa la vigente y, si aún no tiene pitcheos, la anterior.
// Cambia como mucho una vez por juego: caché de 6 h.

const SIX_HOURS = 6 * 3600;

const leagueOf = (leagueKey) => LEAGUES[leagueKey] || LEAGUES.lidom;

/** Filas de MLB → tipos de pitcheo (de más a menos usado). Pura: se prueba con la respuesta real. */
const arsenalOf = (data) => {
    const rows = (data?.stats || []).filter((block) => !block.type?.displayName || block.type.displayName === 'pitchArsenal').flatMap((block) => block.splits || []);
    const types = rows
        .map((row) => row.stat || {})
        .filter((stat) => stat.type?.code && Number.isFinite(stat.count) && stat.count > 0)
        .map((stat) => ({
            type: stat.type.code,
            name: stat.type.description || stat.type.code,
            count: stat.count,
            pct: Number.isFinite(stat.percentage) ? Math.round(stat.percentage * 1000) / 10 : null,
            mph: Number.isFinite(stat.averageSpeed) ? Math.round(stat.averageSpeed * 10) / 10 : null
        }))
        .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
    if (!types.length) return null;
    const total = rows.map((row) => row.stat?.totalPitches).find((value) => Number.isFinite(value)) ?? types.reduce((sum, row) => sum + row.count, 0);
    return { total, types };
};

const arsenalFor = async (personId, season, league) => {
    const data = await http.mlbGet(`${MLB_API_BASE}/people/${personId}/stats`, { stats: 'pitchArsenal', group: 'pitching', season, sportId: league.sportId, leagueId: league.leagueId });
    const arsenal = arsenalOf(data);
    return arsenal ? { season, ...arsenal } : null;
};

/**
 * @returns {Promise<{ id: number, league: string, season: number | null, total: number | null, types: { type: string, name: string, count: number, pct: number | null, mph: number | null }[] }>}
 */
const fetchArsenal = (personId, leagueKey = 'lidom', season) => {
    const league = leagueOf(leagueKey);
    return cached(`pro_arsenal_${league.id}_${personId}_${season || 'actual'}`, SIX_HOURS, async () => {
        let result;
        if (season) result = await arsenalFor(personId, season, league);
        else {
            const current = (await getSeasonInfo(league.id)).season;
            result = (await arsenalFor(personId, current, league)) || (await arsenalFor(personId, current - 1, league));
        }
        return { id: personId, league: league.id, season: result?.season ?? null, total: result?.total ?? null, types: result?.types ?? [] };
    });
};

module.exports = { fetchArsenal, arsenalOf };
