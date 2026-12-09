const { MLB_API_BASE, LEAGUES, TTL } = require('../config/constants');
const http = require('./http');
const { cached } = require('../utils/cache');

// Respaldo si /league/{id} falla. LIDOM cuenta la temporada por el año en que empieza (oct-ene → "2025" = 2025-26).
const fallbackSeason = (leagueKey, now = new Date()) => {
    const league = LEAGUES[leagueKey] || LEAGUES.lidom;
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth(); // 0 = enero
    if (leagueKey === 'lidom') return month >= 8 ? year : year - 1;
    return league.season;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayOf = (value) => (typeof value === 'string' && DAY.test(value) ? value : null);

/**
 * Fechas de la temporada (seasonDateInfo de /league/{id}): antes se descartaban. Para la barra de avance del modo PRO
 * («Regular · día 3 · Round Robin desde 18 dic») y la hoja de ligas («Empieza 1 feb 2027»). null si MLB no las manda.
 */
const datesOf = (info) => {
    const dates = info?.seasonDateInfo;
    if (!dates) return null;
    const out = {
        seasonStart: dayOf(dates.seasonStartDate),
        regularStart: dayOf(dates.regularSeasonStartDate),
        regularEnd: dayOf(dates.regularSeasonEndDate),
        postStart: dayOf(dates.postSeasonStartDate),
        postEnd: dayOf(dates.postSeasonEndDate),
        seasonEnd: dayOf(dates.seasonEndDate),
        offseasonEnd: dayOf(dates.offSeasonEndDate)
    };
    return Object.values(out).some(Boolean) ? out : null;
};

// Regla de calificado de MLB para la liga (2.7 PA y 2.4 outs por juego del equipo en LIDOM)
const qualifierOf = (info) => {
    const pa = Number(info?.seasonDateInfo?.qualifierPlateAppearances);
    const outs = Number(info?.seasonDateInfo?.qualifierOutsPitched);
    return pa > 0 || outs > 0 ? { plateAppearances: pa > 0 ? pa : null, outsPitched: outs > 0 ? outs : null } : null;
};

/**
 * Temporada vigente de la liga según MLB (antes estaba fija en el código), con sus fechas si MLB las da.
 * @returns {Promise<{ season: number, regularSeasonGames: number | null, seasonState?: string | null, dates?: object | null, qualifier?: object | null }>}
 */
const getSeasonInfo = (leagueKey) => {
    const league = LEAGUES[leagueKey] || LEAGUES.lidom;
    return cached(`season_${league.id}`, (info) => (info.fromApi ? TTL.SEASON[0] : 300), async () => {
        try {
            const data = await http.mlbGet(`${MLB_API_BASE}/league/${league.leagueId}`);
            const info = data?.leagues?.[0];
            const season = parseInt(info?.season ?? info?.seasonDateInfo?.seasonId, 10);
            if (season) {
                return {
                    season,
                    regularSeasonGames: info?.numGames || league.regularSeasonGames || null,
                    seasonState: info?.seasonState || null,
                    dates: datesOf(info),
                    qualifier: qualifierOf(info),
                    fromApi: true
                };
            }
        } catch (error) {
            console.warn(`[season] /league/${league.leagueId} falló: ${error.message}`);
        }
        return { season: fallbackSeason(league.id), regularSeasonGames: league.regularSeasonGames || null, seasonState: null, dates: null, qualifier: null, fromApi: false };
    });
};

/** Fechas de una temporada pasada (o de otra que no sea la vigente), con 6 h de caché */
const getSeasonDates = (leagueKey, season) => {
    const league = LEAGUES[leagueKey] || LEAGUES.lidom;
    return cached(
        `season_dates_${league.id}_${season}`,
        TTL.SEASON[0],
        async () => {
            const data = await http.mlbGet(`${MLB_API_BASE}/league/${league.leagueId}`, { season });
            const info = data?.leagues?.[0];
            return { season, dates: datesOf(info), qualifier: qualifierOf(info), regularSeasonGames: info?.numGames || null };
        },
        { staleSec: 24 * 3600 }
    ).catch(() => ({ season, dates: null, qualifier: null, regularSeasonGames: null }));
};

module.exports = { getSeasonInfo, getSeasonDates, fallbackSeason, datesOf };
