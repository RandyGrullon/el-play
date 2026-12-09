// Rutas del modo PRO (previa-final): se montan en /api desde server/routes/index.js.
// - /v2/game/:gamePk/previa?league=   estadio con ciudad y medidas, parques de la liga y alineaciones (si MLB ya las publicó)
const { LEAGUES } = require('../../config/constants');
const { setCdnCache } = require('../../middleware/cacheHeaders');
const { fetchPreviewExtras, ttlForPrevia } = require('../../services/pro/previa-final');

const GAME_PK = /^\d{3,9}$/;

const getPreviewExtras = async (req, res, next) => {
    const { gamePk } = req.params;
    if (!GAME_PK.test(gamePk)) return res.status(400).json({ error: 'invalid_game' });
    const league = LEAGUES[req.query.league] ? req.query.league : 'lidom';
    try {
        const data = await fetchPreviewExtras(gamePk, league);
        setCdnCache(res, ttlForPrevia(data));
        res.json(data);
    } catch (error) {
        next(error);
    }
};

module.exports = (router) => {
    router.get('/v2/game/:gamePk/previa', getPreviewExtras);
};
