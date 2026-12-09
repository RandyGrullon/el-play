const { getLiveFeed } = require('../liveFeed');
const { cached } = require('../../utils/cache');
const { gameState, int } = require('../../utils/transformers');
const { fetchWinProb } = require('./juegoWinProb');

// Portada PRO (/api/v2/pro/portada?league=&games=pk,pk): lo que las tarjetas del feed necesitan y el calendario no trae.
// Sale del feed del juego que el detalle ya lee (mismo documento en memoria) y de la probabilidad de ganar de MLB:
// - en vivo: duelo lanzador (pitcheos, IP de hoy) contra bateador (su línea de hoy), quiénes siguen y el clima en °C;
// - en vivo y terminado: la probabilidad de ganar turno por turno (vaivén) y la presión del momento;
// - terminado: decisiones con récord y EFE, la jugada del juego (la de mayor |WPA|) y las figuras con el gameScore de MLB.
// Regla: lo que MLB no manda queda en null; nunca se rellena.

const MAX_GAMES = 12;
const GAME_PK = /^\d{3,9}$/;

// [memoria del servidor, s-maxage, stale-while-revalidate] por estado del juego
const PORTADA_TTL = {
    live: [5, 5, 10],
    final: [600, 600, 3600],
    preview: [30, 30, 60]
};

const ref = (person) => (person?.id ? { id: person.id, name: person.fullName || '' } : null);

/** Peloteros del box por id, con su equipo */
const playersOf = (boxscore) => {
    const map = new Map();
    for (const side of ['away', 'home']) {
        const team = boxscore?.teams?.[side];
        for (const player of Object.values(team?.players || {})) {
            if (player?.person?.id) map.set(player.person.id, { player, teamId: team.team?.id ?? null });
        }
    }
    return map;
};

/** Línea de bateo de hoy; null si no ha bateado */
const battingLine = (s) =>
    s && typeof s.atBats === 'number' && (s.plateAppearances ?? s.atBats + (s.baseOnBalls ?? 0) + (s.hitByPitch ?? 0)) > 0
        ? {
              ab: s.atBats,
              h: int(s.hits) ?? 0,
              d: int(s.doubles) ?? 0,
              t: int(s.triples) ?? 0,
              hr: int(s.homeRuns) ?? 0,
              rbi: int(s.rbi) ?? 0,
              bb: int(s.baseOnBalls) ?? 0,
              so: int(s.strikeOuts) ?? 0,
              sb: int(s.stolenBases) ?? 0,
              r: int(s.runs) ?? 0
          }
        : null;

/** Línea de pitcheo de hoy; null si no ha lanzado */
const pitchingLine = (s) =>
    s && (s.inningsPitched || int(s.numberOfPitches ?? s.pitchesThrown))
        ? {
              ip: s.inningsPitched || '0.0',
              outs: int(s.outs) ?? 0,
              h: int(s.hits) ?? 0,
              r: int(s.runs) ?? 0,
              er: int(s.earnedRuns) ?? 0,
              bb: int(s.baseOnBalls) ?? 0,
              k: int(s.strikeOuts) ?? 0,
              hr: int(s.homeRuns) ?? 0,
              np: int(s.numberOfPitches ?? s.pitchesThrown)
          }
        : null;

/** G, P y SV con el récord y la EFE de la temporada (lo que MLB tiene ahora) */
const decisionsOf = (decisions, players) => {
    const one = (person) => {
        if (!person?.id) return null;
        const entry = players.get(person.id);
        const season = entry?.player?.seasonStats?.pitching || {};
        return {
            id: person.id,
            name: person.fullName || '',
            teamId: entry?.teamId ?? null,
            wins: int(season.wins),
            losses: int(season.losses),
            saves: int(season.saves),
            era: season.era || null
        };
    };
    if (!decisions) return null;
    const result = { winner: one(decisions.winner), loser: one(decisions.loser), save: one(decisions.save) };
    return result.winner || result.loser || result.save ? result : null;
};

/** Probabilidad de ganar en arreglos cortos (un valor por turno) para el vaivén y la barra */
const winProbOf = (wp) => {
    if (!wp?.plays?.length) return null;
    const lis = wp.plays.map((play) => play.li).filter((li) => typeof li === 'number');
    return {
        home: wp.plays.map((play) => play.home),
        inning: wp.plays.map((play) => play.inning ?? null),
        top: wp.plays.map((play) => (play.top ? 1 : 0)),
        last: wp.last,
        maxLi: lis.length ? Math.max(...lis) : null
    };
};

const scoreOf = (play) => (play?.result && typeof play.result.awayScore === 'number' ? { away: play.result.awayScore, home: play.result.homeScore ?? 0 } : null);

/** La jugada del juego: la de mayor |WPA| según MLB, con el marcador antes y después y quiénes anotaron */
const keyPlayOf = (allPlays, wp) => {
    const i = wp?.key?.[0];
    if (i === undefined || i === null) return null;
    const at = wp.plays.findIndex((play) => play.i === i);
    const index = allPlays.findIndex((play) => play.about?.atBatIndex === i);
    if (at < 0 || index < 0) return null;
    const play = allPlays[index];
    const batter = ref(play.matchup?.batter);
    let before = { away: 0, home: 0 };
    for (let k = index - 1; k >= 0; k--) {
        const score = scoreOf(allPlays[k]);
        if (score) {
            before = score;
            break;
        }
    }
    const seen = new Set();
    const scored = [];
    for (const runner of play.runners || []) {
        const person = runner.details?.runner;
        if (runner.movement?.end !== 'score' || !person?.id || person.id === batter?.id || seen.has(person.id)) continue;
        seen.add(person.id);
        scored.push(person.fullName || '');
    }
    return {
        i,
        at,
        inning: play.about?.inning ?? null,
        top: !!play.about?.isTopInning,
        batter,
        event: play.result?.eventType || null,
        label: play.result?.event || null,
        before,
        after: scoreOf(play) || before,
        scored,
        wpa: wp.plays[at].wpa,
        li: wp.plays[at].li
    };
};

/** Figuras de MLB (boxscore.topPerformers) con su línea de hoy y la decisión si la tuvo */
const topOf = (boxscore, players, decisions) => {
    const decisionOf = (id) => (decisions?.winner?.id === id ? 'W' : decisions?.loser?.id === id ? 'L' : decisions?.save?.id === id ? 'SV' : null);
    return (boxscore?.topPerformers || [])
        .filter((item) => item.player?.person?.id)
        .map((item) => {
            const id = item.player.person.id;
            const stats = item.player.stats || {};
            const hitter = item.type === 'hitter';
            return {
                id,
                name: item.player.person.fullName || '',
                teamId: players.get(id)?.teamId ?? null,
                type: item.type || null,
                gameScore: typeof item.gameScore === 'number' ? item.gameScore : null,
                hitting: hitter ? battingLine(stats.batting) : null,
                pitching: hitter ? null : pitchingLine(stats.pitching),
                decision: decisionOf(id)
            };
        });
};

/** Duelo en curso: lanzador con sus pitcheos e IP de hoy contra el bateador con su línea de hoy, y quiénes siguen */
const duelOf = (liveData, players) => {
    const matchup = liveData?.plays?.currentPlay?.matchup || {};
    const linescore = liveData?.linescore || {};
    const pitcherRef = ref(matchup.pitcher) || ref(linescore.defense?.pitcher);
    const batterRef = ref(matchup.batter) || ref(linescore.offense?.batter);
    if (!pitcherRef && !batterRef) return null;
    const side = (person, kind) => {
        if (!person) return null;
        const entry = players.get(person.id);
        const stats = entry?.player?.stats || {};
        return kind === 'pitcher'
            ? { ...person, teamId: entry?.teamId ?? null, hand: matchup.pitchHand?.code || null, line: pitchingLine(stats.pitching) }
            : { ...person, teamId: entry?.teamId ?? null, side: matchup.batSide?.code || null, line: battingLine(stats.batting) };
    };
    return {
        pitcher: side(pitcherRef, 'pitcher'),
        batter: side(batterRef, 'batter'),
        onDeck: ref(linescore.offense?.onDeck),
        inHole: ref(linescore.offense?.inHole)
    };
};

// MLB manda la temperatura en °F, pero en LIDOM al empezar el juego a veces llega ya en °C (851491: «29» en la
// 1.ª entrada y «84» al final). Nadie juega pelota a 40 °F o menos: un valor así ya está en °C.
const CELSIUS_MAX = 40;

const weatherOf = (weather) => {
    const temp = int(weather?.temp);
    if (temp === null && !weather?.condition) return null;
    const tempC = temp === null ? null : temp <= CELSIUS_MAX ? temp : Math.round(((temp - 32) * 5) / 9);
    return { tempC, condition: weather?.condition || null };
};

/**
 * Resumen de un juego para la portada a partir del feed de MLB y su probabilidad de ganar.
 * @param {object} feed documento de /feed/live
 * @param {object | null} wp respuesta de fetchWinProb (puede faltar)
 */
const summarizeGame = (feed, wp) => {
    const gameData = feed?.gameData || {};
    const liveData = feed?.liveData || {};
    const state = gameState(gameData.status);
    const gamePk = gameData.game?.pk ?? null;
    if (state === 'preview') return { gamePk, state, weather: weatherOf(gameData.weather) };
    const boxscore = liveData.boxscore || {};
    const players = playersOf(boxscore);
    const allPlays = liveData.plays?.allPlays || [];
    const decisions = state === 'final' ? decisionsOf(liveData.decisions, players) : null;
    return {
        gamePk,
        state,
        weather: weatherOf(gameData.weather),
        duel: state === 'live' ? duelOf(liveData, players) : null,
        winProb: winProbOf(wp),
        keyPlay: state === 'final' ? keyPlayOf(allPlays, wp) : null,
        decisions,
        top: state === 'final' ? topOf(boxscore, players, liveData.decisions) : []
    };
};

/** [memoria, s-maxage, swr] de una respuesta: la del juego más «vivo» */
const ttlForPortada = (games) => {
    const states = Object.values(games).map((game) => game?.state);
    if (states.includes('live') || states.includes(undefined)) return PORTADA_TTL.live;
    if (states.includes('preview')) return PORTADA_TTL.preview;
    return PORTADA_TTL.final;
};

const loadGame = (gamePk) =>
    cached(
        `pro_portada_${gamePk}`,
        (value) => (PORTADA_TTL[value.state] || PORTADA_TTL.live)[0],
        async () => {
            const { doc } = await getLiveFeed(gamePk, { maxAgeMs: 3000 });
            const state = gameState(doc?.gameData?.status);
            const wp = state === 'preview' ? null : await fetchWinProb(gamePk, { state }).catch(() => null);
            return summarizeGame(doc, wp);
        },
        { staleSec: 120 }
    );

/** «851509,851491» → [851509, 851491] (sin repetidos); null si la lista no sirve */
const parseGames = (value) => {
    if (typeof value !== 'string' || !value) return null;
    const list = [...new Set(value.split(','))];
    if (!list.length || list.length > MAX_GAMES || !list.every((pk) => GAME_PK.test(pk))) return null;
    return list.map(Number);
};

/**
 * Resúmenes de varios juegos. Si un juego falla sale en null y los demás sí.
 * @param {number[]} gamePks
 */
const fetchPortada = async (gamePks) => {
    const entries = await Promise.all(gamePks.map(async (pk) => [pk, await loadGame(pk).catch(() => null)]));
    return { updatedAt: new Date().toISOString(), games: Object.fromEntries(entries) };
};

module.exports = { fetchPortada, summarizeGame, parseGames, ttlForPortada, keyPlayOf, winProbOf, PORTADA_TTL, MAX_GAMES };
