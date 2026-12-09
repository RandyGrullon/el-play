const { MLB_API_BASE, LEAGUES, LIDOM_TEAMS } = require('../../config/constants');
const http = require('../http');
const { cached } = require('../../utils/cache');
const { getSeasonInfo } = require('../season');

// El duelo bateador contra lanzador del modo PRO (/api/v2/matchup) y las zonas calientes (/api/v2/zones/:id):
// - statSplits vl/vr: contra zurdos y derechos en la temporada de la liga (se filtran las filas de esa liga);
// - vsPlayer: historial del bateador contra el lanzador; en LIDOM se suman solo los juegos entre equipos de LIDOM;
// - hotColdZones: 13 zonas (1-9 dentro, 11-14 fuera) por métrica.
// Todo cambia como mucho una vez por juego: caché de 6 h. Si la temporada vigente aún no tiene datos, se usa la
// anterior y se dice cuál es en `season`.

const SIX_HOURS = 6 * 3600;
const LIDOM_IDS = new Set(Object.keys(LIDOM_TEAMS).map(Number));

const leagueOf = (leagueKey) => LEAGUES[leagueKey] || LEAGUES.lidom;

const rate = (value) => {
    if (!Number.isFinite(value)) return null;
    return value.toFixed(3).replace(/^0(?=\.)/, '');
};

/** Línea de bateo (o de lo que le batean al lanzador) a partir de una fila de MLB */
const lineOf = (stat, group) => {
    if (!stat) return null;
    const line = {
        pa: stat.plateAppearances ?? stat.battersFaced ?? null,
        ab: stat.atBats ?? null,
        h: stat.hits ?? null,
        d: stat.doubles ?? null,
        t: stat.triples ?? null,
        hr: stat.homeRuns ?? null,
        bb: stat.baseOnBalls ?? null,
        k: stat.strikeOuts ?? null,
        avg: stat.avg ?? null,
        obp: stat.obp ?? null,
        slg: stat.slg ?? null,
        ops: stat.ops ?? null
    };
    if (group === 'pitching') {
        line.ip = stat.inningsPitched ?? null;
        line.whip = stat.whip ?? null;
        line.k9 = stat.strikeoutsPer9Inn ?? null;
    }
    return line;
};

const statsCall = (personId, params) => http.mlbGet(`${MLB_API_BASE}/people/${personId}/stats`, params);

const splitsFor = async (personId, group, season, league) => {
    const data = await statsCall(personId, { stats: 'statSplits', group, sitCodes: 'vl,vr', season, sportId: league.sportId, leagueId: league.leagueId });
    const rows = (data?.stats || []).flatMap((block) => block.splits || []).filter((row) => !row.league?.id || row.league.id === league.leagueId);
    // Temporada regular primero (si MLB manda también filas de postemporada)
    const pick = (code) => {
        const matches = rows.filter((row) => row.split?.code === code);
        return (matches.find((row) => !row.gameType || row.gameType === 'R') || matches[0])?.stat || null;
    };
    const vl = lineOf(pick('vl'), group);
    const vr = lineOf(pick('vr'), group);
    return vl || vr ? { season, vl, vr } : null;
};

const ZONE_TEMPS = new Set(['hot', 'warm', 'lukewarm', 'cool', 'cold']);

const zonesFor = async (personId, group, season, league) => {
    const data = await statsCall(personId, { stats: 'hotColdZones', group, season, sportId: league.sportId, leagueId: league.leagueId });
    const metrics = {};
    let values = 0;
    for (const row of (data?.stats || []).flatMap((block) => block.splits || [])) {
        const name = row.stat?.name;
        if (!name || !Array.isArray(row.stat.zones)) continue;
        metrics[name] = row.stat.zones.map((zone) => {
            const value = zone.value && zone.value !== '-' ? zone.value : null;
            if (value !== null) values += 1;
            // Sin dato MLB igual pone «lukewarm»: ahí no se dice nada
            return { zone: zone.zone, value, temp: value !== null && ZONE_TEMPS.has(zone.temp) ? zone.temp : null };
        });
    }
    return values ? { season, metrics } : null;
};

/** La temporada pedida, o la vigente de la liga y, si aún no tiene datos, la anterior */
const withSeason = async (league, season, load) => {
    if (season) return load(season);
    const current = (await getSeasonInfo(league.id)).season;
    return (await load(current)) || (await load(current - 1));
};

const fetchSplits = (personId, group, leagueKey, season) => {
    const league = leagueOf(leagueKey);
    return cached(`pro_splits_${league.id}_${personId}_${group}_${season || 'actual'}`, SIX_HOURS, () =>
        withSeason(league, season, (year) => splitsFor(personId, group, year, league))
    );
};

const fetchZones = (personId, group, leagueKey, season) => {
    const league = leagueOf(leagueKey);
    return cached(`pro_zones_${league.id}_${personId}_${group}_${season || 'actual'}`, SIX_HOURS, () =>
        withSeason(league, season, (year) => zonesFor(personId, group, year, league))
    );
};

/** Suma las filas de vsPlayer (una por temporada y tipo de juego) y calcula los promedios */
const sumVs = (rows) => {
    const total = { pa: 0, ab: 0, h: 0, d: 0, t: 0, hr: 0, bb: 0, k: 0, hbp: 0, sf: 0, rbi: 0 };
    for (const row of rows) {
        const s = row.stat || {};
        total.pa += s.plateAppearances ?? 0;
        total.ab += s.atBats ?? 0;
        total.h += s.hits ?? 0;
        total.d += s.doubles ?? 0;
        total.t += s.triples ?? 0;
        total.hr += s.homeRuns ?? 0;
        total.bb += s.baseOnBalls ?? 0;
        total.k += s.strikeOuts ?? 0;
        total.hbp += s.hitByPitch ?? 0;
        total.sf += s.sacFlies ?? 0;
        total.rbi += s.rbi ?? 0;
    }
    const tb = total.h + total.d + 2 * total.t + 3 * total.hr;
    const obpDen = total.ab + total.bb + total.hbp + total.sf;
    const obp = obpDen ? (total.h + total.bb + total.hbp) / obpDen : NaN;
    const slg = total.ab ? tb / total.ab : NaN;
    return {
        ...total,
        avg: total.ab ? rate(total.h / total.ab) : null,
        obp: obpDen ? rate(obp) : null,
        slg: total.ab ? rate(slg) : null,
        ops: obpDen && total.ab ? rate(obp + slg) : null
    };
};

const fetchVs = (batterId, pitcherId, leagueKey) => {
    const league = leagueOf(leagueKey);
    return cached(`pro_vs_${league.id}_${batterId}_${pitcherId}`, SIX_HOURS, async () => {
        const data = await statsCall(batterId, { stats: 'vsPlayer', opposingPlayerId: pitcherId, group: 'hitting', sportId: league.sportId });
        const rows = (data?.stats || []).filter((block) => block.type?.displayName === 'vsPlayer').flatMap((block) => block.splits || []);
        // En LIDOM la respuesta mezcla otras ligas (sportId 17 son todas las de invierno): solo juegos entre equipos de LIDOM
        const scoped = league.id === 'lidom' ? rows.filter((row) => LIDOM_IDS.has(row.team?.id) && LIDOM_IDS.has(row.opponent?.id)) : rows;
        if (!scoped.length) return null;
        const seasons = [...new Set(scoped.map((row) => row.season).filter(Boolean))].sort();
        return { scope: league.id === 'lidom' ? 'lidom' : 'all', seasons, line: sumVs(scoped) };
    });
};

// Cada parte por separado: si una llamada a MLB falla, el resto del duelo sigue saliendo
const safe = (promise) => promise.catch((error) => {
    console.warn(`[duelo] ${error.message}`);
    return null;
});

/**
 * @param {{ batter?: number, pitcher?: number, league?: string, season?: number }} params
 */
const fetchMatchup = async ({ batter, pitcher, league = 'lidom', season }) => {
    const [batterSplits, batterZones, pitcherSplits, pitcherZones, vs] = await Promise.all([
        batter ? safe(fetchSplits(batter, 'hitting', league, season)) : null,
        batter ? safe(fetchZones(batter, 'hitting', league, season)) : null,
        pitcher ? safe(fetchSplits(pitcher, 'pitching', league, season)) : null,
        pitcher ? safe(fetchZones(pitcher, 'pitching', league, season)) : null,
        batter && pitcher ? safe(fetchVs(batter, pitcher, league)) : null
    ]);
    return {
        league: leagueOf(league).id,
        batter: batter ? { id: batter, splits: batterSplits, zones: batterZones } : null,
        pitcher: pitcher ? { id: pitcher, splits: pitcherSplits, zones: pitcherZones } : null,
        vs
    };
};

module.exports = { fetchMatchup, fetchSplits, fetchZones, fetchVs, sumVs, lineOf };
