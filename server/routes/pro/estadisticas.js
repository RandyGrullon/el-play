// Rutas del modo PRO (estadisticas): se montan en /api desde server/routes/index.js.
// Lo que la parte «Estadísticas y ficha» agrega a lo de la liga: la defensa de todos por fase.
const { LEAGUES } = require('../../config/constants');
const { fetchFielding } = require('../../services/pro/estadisticas');
const { phasesOf } = require('../../services/pro/liga');

const leagueFrom = (req) => (LEAGUES[req.query.league] ? req.query.league : 'lidom');
const seasonFrom = (req) => (typeof req.query.season === 'string' && /^\d{4}$/.test(req.query.season) ? Number(req.query.season) : undefined);
const badRequest = (res, error) => res.set('Cache-Control', 'no-store').status(400).json({ error });

// GET /api/v2/pro/fielding?league=&season=&phase= → FieldingData (src/lib/pro/estadisticas.ts)
const getFielding = async (req, res, next) => {
    try {
        if (req.query.season && !seasonFrom(req)) return badRequest(res, 'invalid_season');
        const league = leagueFrom(req);
        if (req.query.phase !== undefined && !phasesOf(league).some((phase) => phase.id === req.query.phase)) return badRequest(res, 'invalid_phase');
        const data = await fetchFielding(league, seasonFrom(req), req.query.phase);
        const seconds = data.season === data.currentSeason ? 300 : 6 * 3600;
        res.set('Cache-Control', `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=${seconds * 2}`);
        res.json(data);
    } catch (error) {
        next(error);
    }
};

module.exports = (router) => {
    router.get('/v2/pro/fielding', getFielding);
};
