const { MLB_API_BASE, MLB_API_BASE_V1_1 } = require('../../config/constants');
const http = require('../http');
const { peekLiveFeed } = require('../liveFeed');
const { cached } = require('../../utils/cache');
const { gameState, num } = require('../../utils/transformers');

// Probabilidad de ganar de MLB por jugada (/game/{pk}/winProbability): probabilidad del home después de cada
// turno, cuánto la movió (WPA) y la presión del momento (leverageIndex). Con `fields` baja de ~1 MB a ~14 KB.
// Antes del juego MLB responde 404: se devuelve la lista vacía. Verificado en finales de LIDOM 2025 y 2026
// (también sin rastreo); en vivo aún no se había podido probar.

const FIELDS = 'atBatIndex,homeTeamWinProbability,homeTeamWinProbabilityAdded,leverageIndex,about,inning,isTopInning,isComplete,captivatingIndex';

// Segundos en memoria del servidor y en el CDN según el estado del juego
const WINPROB_TTL = {
    live: [10, 10, 20],
    final: [86400, 86400, 86400],
    preview: [60, 60, 120]
};

const round1 = (value) => num(value, 1);

/** [memoria, s-maxage, stale-while-revalidate]: un juego terminado sin jugadas (pospuesto) no se guarda un día */
const ttlForWinProb = (value) => {
    if (value.state === 'final' && value.plays.length) return WINPROB_TTL.final;
    return value.state === 'live' ? WINPROB_TTL.live : WINPROB_TTL.preview;
};

/** Respuesta cruda de MLB → { plays, last, key } */
const transformWinProb = (data) => {
    const list = Array.isArray(data) ? data : [];
    const plays = list
        .filter((item) => typeof item?.homeTeamWinProbability === 'number')
        .map((item, index) => ({
            i: item.atBatIndex ?? item.about?.atBatIndex ?? index,
            inning: item.about?.inning ?? null,
            top: !!item.about?.isTopInning,
            complete: item.about?.isComplete !== false,
            // Probabilidad del home después de la jugada (0-100); la del visitante es 100 - home
            home: round1(item.homeTeamWinProbability),
            // Cuánto movió la jugada la probabilidad del home (puntos porcentuales; negativo = a favor del visitante)
            wpa: round1(item.homeTeamWinProbabilityAdded) ?? 0,
            li: num(item.leverageIndex, 2),
            ci: item.about?.captivatingIndex ?? null
        }));
    const lastPlay = plays[plays.length - 1];
    // Las 3 jugadas que más movieron la probabilidad (en cualquier dirección), de mayor a menor
    const key = [...plays]
        .filter((play) => play.wpa !== 0)
        .sort((a, b) => Math.abs(b.wpa) - Math.abs(a.wpa))
        .slice(0, 3)
        .map((play) => play.i);
    return {
        plays,
        last: lastPlay ? { home: lastPlay.home, away: round1(100 - lastPlay.home), li: lastPlay.li } : null,
        key
    };
};

/** Estado del juego sin bajar el feed: el que ya está en memoria o una consulta mínima con `fields` (~100 B) */
const stateOf = async (gamePk) => {
    const known = peekLiveFeed(gamePk);
    if (known?.doc?.gameData?.status) return gameState(known.doc.gameData.status);
    try {
        const data = await http.mlbGet(`${MLB_API_BASE_V1_1}/game/${gamePk}/feed/live`, { fields: 'gameData,status,abstractGameState' });
        return gameState(data?.gameData?.status);
    } catch {
        return 'live'; // sin saberlo, se trata como en vivo (caché corto)
    }
};

/**
 * Probabilidad de ganar de un juego. `state` se puede pasar si quien llama ya lo sabe (evita la consulta del estado).
 * @param {string | number} gamePk
 * @param {{ state?: 'preview' | 'live' | 'final' }} [options]
 */
const fetchWinProb = (gamePk, { state: knownState } = {}) =>
    cached(
        `winprob_${gamePk}`,
        (value) => ttlForWinProb(value)[0],
        async () => {
            const state = knownState || (await stateOf(gamePk));
            let data = [];
            try {
                data = await http.mlbGet(`${MLB_API_BASE}/game/${gamePk}/winProbability`, { fields: FIELDS });
            } catch (error) {
                // Antes del juego (o si MLB aún no la calcula) responde 404: lista vacía, no es un error
                if (error.response?.status !== 404) throw error;
            }
            return { gamePk: Number(gamePk), state, ...transformWinProb(data) };
        },
        { staleSec: 120 }
    );

module.exports = { fetchWinProb, transformWinProb, ttlForWinProb, WINPROB_TTL };
