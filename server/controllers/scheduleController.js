const { cachedSchedule, ttlForSchedule } = require('../services/mlbService');
const { leagueHistory } = require('../services/pro/liga');
const { isLeague } = require('../config/constants');
const { setCdnCache } = require('../middleware/cacheHeaders');
const { toLegacySchedule } = require('../utils/legacy');

const leagueFrom = (req) => (isLeague(req.query.league) ? req.query.league : 'lidom');
const cacheFor = (res, seconds) => res.set('Cache-Control', `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=${seconds * 2}`);

const handler = (format) => async (req, res, next) => {
    try {
        // Misma llave de caché que el calendario de siempre (mlbService.cachedSchedule)
        const schedule = await cachedSchedule(leagueFrom(req));
        setCdnCache(res, ttlForSchedule(schedule));
        res.json(format(schedule));
    } catch (error) {
        next(error);
    }
};

// Modo PRO: campeones (desde 2006) y premios de la liga (desde 2007) según MLB. La temporada (season, seasons) y el
// calendario de toda la temporada (calendar) del PRO están en routes/pro/liga.js con services/pro/standings y calendar.
const getHistoryPro = async (req, res, next) => {
    try {
        const data = await leagueHistory(leagueFrom(req));
        cacheFor(res, 12 * 3600);
        res.json(data);
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getScheduleV2: handler((schedule) => schedule),
    getSchedule: handler(toLegacySchedule),
    getHistoryPro,
    ttlForSchedule
};
