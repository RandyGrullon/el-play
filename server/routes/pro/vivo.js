// Rutas del modo PRO (vivo): se montan en /api desde server/routes/index.js.
// - /v2/pro/arsenal/:personId?league=&season=   repertorio de la temporada de un lanzador (MLB pitchArsenal)
// - /v2/pro/season-lines?league=&season=&group=&ids=   línea de temporada de varios peloteros (bullpen y banca)
const { LEAGUES } = require('../../config/constants');
const { setCdnCache } = require('../../middleware/cacheHeaders');
const { fetchArsenal } = require('../../services/pro/vivoArsenal');
const { fetchSeasonLines, MAX_IDS } = require('../../services/pro/vivoSeasonLines');

const PERSON_ID = /^\d{1,9}$/;
const SIX_HOURS = [6 * 3600, 6 * 3600, 12 * 3600];

const leagueFrom = (req) => (LEAGUES[req.query.league] ? req.query.league : 'lidom');

const getArsenal = async (req, res, next) => {
    const { personId } = req.params;
    if (!PERSON_ID.test(personId)) return res.status(400).json({ error: 'invalid_player' });
    if (req.query.league !== undefined && !LEAGUES[req.query.league]) return res.status(400).json({ error: 'invalid_league' });
    if (req.query.season !== undefined && !/^\d{4}$/.test(String(req.query.season))) return res.status(400).json({ error: 'invalid_season' });
    try {
        const data = await fetchArsenal(Number(personId), leagueFrom(req), req.query.season ? Number(req.query.season) : undefined);
        setCdnCache(res, SIX_HOURS);
        res.json(data);
    } catch (error) {
        next(error);
    }
};

const getSeasonLines = async (req, res, next) => {
    const { season, group } = req.query;
    if (req.query.league !== undefined && !LEAGUES[req.query.league]) return res.status(400).json({ error: 'invalid_league' });
    if (!/^\d{4}$/.test(String(season ?? ''))) return res.status(400).json({ error: 'invalid_season' });
    if (group !== 'pitching' && group !== 'hitting') return res.status(400).json({ error: 'invalid_group' });
    const ids = String(req.query.ids ?? '').split(',').filter(Boolean);
    if (!ids.length || ids.length > MAX_IDS || !ids.every((id) => PERSON_ID.test(id))) return res.status(400).json({ error: 'invalid_player' });
    try {
        const data = await fetchSeasonLines(ids.map(Number), group, leagueFrom(req), Number(season));
        setCdnCache(res, SIX_HOURS);
        res.json(data);
    } catch (error) {
        next(error);
    }
};

module.exports = (router) => {
    router.get('/v2/pro/arsenal/:personId', getArsenal);
    router.get('/v2/pro/season-lines', getSeasonLines);
};
