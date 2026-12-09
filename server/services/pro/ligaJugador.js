// Ficha PRO de un pelotero: lo que la ficha de siempre (players.fetchPlayer) no trae. Splits en pares, abanico,
// zonas calientes, repertorio, avanzadas de MLB, la temporada y el juego a juego de cada fase (regular, Round Robin
// y final), la carrera por fase con su total, premios de la liga y movimientos. Verificado con LIDOM 2025 y 2026
// (Josh Lester 623507, Adonis Medina 658431, Bryan De La Cruz 650559). Si MLB no manda un bloque, va en null.
const { MLB_API_BASE, LEAGUES } = require('../../config/constants');
const http = require('../http');
const { cached } = require('../../utils/cache');
const { getSeasonInfo } = require('../season');
const { hittingPro: hittingOf, pitchingPro: pitchingOf, pointsOf } = require('../players');
const { teamAbbrev, teamColor, teamLogo, findTeam } = require('../../utils/teams');
const { phasesOf } = require('./liga');

const leagueOf = (leagueKey) => LEAGUES[leagueKey] || LEAGUES.lidom;
const round1 = (value) => Math.round(value * 10) / 10;

// Equipos de cada liga en MLB (para quedarse con lo de la liga en premios, movimientos y roster)
const LEAGUE_TEAMS = { lidom: new Set([667, 668, 669, 670, 671, 672, 673]) };
// Premios de LIDOM en MLB: MVP, Lanzador, Novato, Mánager del año y MVP de la Final
const LEAGUE_AWARDS = { lidom: /^DWL/ };
// Situaciones de los splits: vs zurdos, vs derechos, casa, visita, con corredores en posición, de día y de noche
const SIT_CODES = ['vl', 'vr', 'h', 'a', 'risp', 'd', 'n'];

const teamInfo = (team, leagueKey) =>
    team?.id
        ? {
              id: team.id,
              abbrev: teamAbbrev(team.id, leagueKey, team.abbreviation, team.name),
              name: findTeam(team.id, leagueKey)?.name || team.name || '',
              color: teamColor(team.id, leagueKey),
              logo: teamLogo(team.id)
          }
        : null;

const roleOf = (person) => (['1', 'Y'].includes(person?.primaryPosition?.code) ? 'P' : 'B');
const groupOf = (role) => (role === 'P' ? 'pitching' : 'hitting');

/** Línea resumida del grupo; en pitcheo también lo que batean los rivales (AVG/OBP/SLG/OPS) */
const lineOf = (group, stat = {}) =>
    group === 'hitting' ? hittingOf(stat) : { ...pitchingOf(stat), avg: stat.avg ?? null, obp: stat.obp ?? null, slg: stat.slg ?? null, ops: stat.ops ?? null };

// Sin gameType (el simulador no lo manda) es la temporada regular
const typeOf = (split) => split.gameType || 'R';
const phaseId = (leagueKey, gameType) => phasesOf(leagueKey).find((phase) => phase.gameType === (gameType || 'R'))?.id || null;

const blocksOf = (person) => person?.stats || [];
const block = (blocks, type, group) => blocks.find((item) => item.type?.displayName === type && (!group || item.group?.displayName === group))?.splits || [];
// Con sportId y leagueId a veces vienen filas dobles (de otra liga): se queda la de la liga
const inLeague = (league) => (split) => !split.league?.id || split.league.id === league.leagueId;

// ---------------------------------------------------------------- piezas de MLB (con caché)

/** Temporada y juego a juego de las fases de la liga: cambia con cada juego (5 min en la temporada vigente) */
const seasonPart = (league, personId, season, current) =>
    cached(
        `pro_player_season_${league.id}_${personId}_${season}`,
        season === current ? 300 : 6 * 3600,
        async () => {
            const gameTypes = phasesOf(league.id).map((phase) => phase.gameType).join(',');
            const hydrate = `stats(group=[hitting,pitching],type=[season,gameLog],season=${season},sportId=${league.sportId},leagueId=${league.leagueId},gameType=[${gameTypes}])`;
            const data = await http.mlbGet(`${MLB_API_BASE}/people/${personId}`, { hydrate });
            return data?.people?.[0] || null;
        },
        { staleSec: 3600 }
    );

/** Bio, roster, premios, movimientos y carrera por fase: casi no cambia (6 h) */
const bioPart = (league, personId) =>
    cached(
        `pro_player_bio_${league.id}_${personId}`,
        6 * 3600,
        async () => {
            const gameTypes = phasesOf(league.id).map((phase) => phase.gameType).join(',');
            const hydrate = `currentTeam,rosterEntries,awards,transactions,draft,stats(group=[hitting,pitching],type=[yearByYear,career],sportId=${league.sportId},leagueId=${league.leagueId},gameType=[${gameTypes}])`;
            const data = await http.mlbGet(`${MLB_API_BASE}/people/${personId}`, { hydrate });
            const person = data?.people?.[0];
            if (!person) throw Object.assign(new Error('player not found'), { response: { status: 404 } });
            return person;
        },
        { staleSec: 24 * 3600 }
    );

/** Splits, abanico, zonas calientes, repertorio y avanzadas de una temporada (6 h; si MLB falla, sin esos bloques) */
const detailPart = (league, personId, season, group) =>
    cached(
        `pro_player_detail_${league.id}_${personId}_${season}_${group}`,
        6 * 3600,
        async () => {
            // El repertorio solo tiene sentido en lanzadores (a un bateador MLB le devuelve lo que le lanzaron)
            // winLoss: en victorias y en derrotas; byMonth: mes a mes (todo en la misma llamada)
            const stats = group === 'pitching' ? 'statSplits,hotColdZones,pitchArsenal,seasonAdvanced,winLoss,byMonth' : 'statSplits,sprayChart,hotColdZones,seasonAdvanced,winLoss,byMonth';
            const data = await http.mlbGet(`${MLB_API_BASE}/people/${personId}/stats`, {
                stats,
                group,
                season,
                sportId: league.sportId,
                leagueId: league.leagueId,
                sitCodes: SIT_CODES.join(',')
            });
            return data?.stats || [];
        },
        { staleSec: 24 * 3600 }
    ).catch(() => null);

/** Abanico de otra temporada, para descubrir cuando MLB repite el de la anterior (pasó en 2026 con Josh Lester) */
const sprayOf = (league, personId, season) =>
    cached(
        `pro_player_spray_${league.id}_${personId}_${season}`,
        6 * 3600,
        async () => {
            const data = await http.mlbGet(`${MLB_API_BASE}/people/${personId}/stats`, { stats: 'sprayChart', group: 'hitting', season, sportId: league.sportId, leagueId: league.leagueId });
            return data?.stats?.[0]?.splits?.[0]?.stat || null;
        },
        { staleSec: 24 * 3600 }
    ).catch(() => null);

// ---------------------------------------------------------------- bloques

const SPRAY_KEYS = [['lf', 'leftField'], ['lcf', 'leftCenterField'], ['cf', 'centerField'], ['rcf', 'rightCenterField'], ['rf', 'rightField']];

const sameSpray = (a, b) => !!a && !!b && SPRAY_KEYS.every(([, key]) => a[key] === b[key]);

/** % de batazos por sector (izquierda → derecha); null si viene en cero o si es una copia de la temporada anterior */
const sprayChartOf = (stat, previous) => {
    if (!stat) return null;
    const values = Object.fromEntries(SPRAY_KEYS.map(([short, key]) => [short, Number(stat[key]) || 0]));
    if (!Object.values(values).some((value) => value > 0)) return null;
    if (sameSpray(stat, previous)) return null;
    return values;
};

const zoneValue = (value) => (value === undefined || value === null || value === '-' || value === '' ? null : String(value));

/** Zonas calientes: 13 zonas (1-9 dentro, 11-14 las esquinas de afuera) por métrica; sin el color fijo de MLB */
const hotColdOf = (splits) => {
    const maps = splits
        .map((split) => split.stat)
        .filter((stat) => stat?.name && Array.isArray(stat.zones))
        .map((stat) => ({ metric: stat.name, zones: stat.zones.map((zone) => ({ zone: String(zone.zone), value: zoneValue(zone.value), temp: zone.temp || null })) }))
        .filter((map) => map.zones.some((zone) => zone.value !== null));
    return maps.length ? maps : null;
};

/** Repertorio: % de uso, cantidad y velocidad media por tipo (solo pitcheos con rastreo), del más usado al menos */
const arsenalOf = (splits) => {
    const list = splits
        .map((split) => split.stat)
        .filter((stat) => stat?.type?.code && Number(stat.count) > 0)
        .map((stat) => ({
            code: stat.type.code,
            name: stat.type.description || stat.type.code,
            pct: Math.round(Number(stat.percentage) * 1000) / 10,
            count: Number(stat.count),
            total: Number(stat.totalPitches) || null,
            mph: Number.isFinite(Number(stat.averageSpeed)) ? round1(Number(stat.averageSpeed)) : null
        }))
        .sort((a, b) => b.count - a.count);
    return list.length ? list : null;
};

const splitsOf = (splits, group, league) => {
    const out = {};
    for (const split of splits.filter(inLeague(league))) {
        const code = split.split?.code;
        if (SIT_CODES.includes(code) && !out[code]) out[code] = lineOf(group, split.stat);
    }
    return Object.keys(out).length ? out : null;
};

/** En victorias y en derrotas del equipo («en victorias 1.100 OPS, en derrotas .512») */
const byResultOf = (splits, group, league) => {
    const pick = (isWin) => splits.filter(inLeague(league)).find((split) => split.isWin === isWin);
    const win = pick(true);
    const loss = pick(false);
    return win || loss ? { win: win ? lineOf(group, win.stat) : null, loss: loss ? lineOf(group, loss.stat) : null } : null;
};

/** Mes a mes de la temporada (10 = octubre), en orden de la temporada (oct → ene) */
const byMonthOf = (splits, group, league, season) => {
    const list = splits
        .filter(inLeague(league))
        .filter((split) => Number(split.month) >= 1)
        .map((split) => ({ month: Number(split.month), year: Number(split.month) >= 7 ? season : season + 1, line: lineOf(group, split.stat) }))
        .sort((a, b) => a.year - b.year || a.month - b.month);
    return list.length ? list : null;
};

/** Avanzadas de MLB tal cual (sin la edad); null si no vino nada */
const advancedOf = (splits, league) => {
    const stat = splits.filter(inLeague(league))[0]?.stat;
    if (!stat) return null;
    const { age, ...rest } = stat; // eslint-disable-line no-unused-vars
    return Object.keys(rest).length ? rest : null;
};

/** Equipo de la liga en esa temporada: el de sus números; si no, su roster en la liga (currentTeam puede ser otra liga) */
const leagueTeamOf = (league, person, seasonSplits, season) => {
    const teams = LEAGUE_TEAMS[league.id];
    const fromStats = seasonSplits.find((split) => split.team?.id)?.team;
    if (fromStats) return fromStats;
    const entries = (person?.rosterEntries || []).filter((entry) => !teams || teams.has(entry.team?.id));
    const inSeason = entries.find((entry) => String(entry.startDate || '').slice(0, 4) === String(season)) || entries.sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)))[0];
    if (inSeason?.team) return inSeason.team;
    return !teams || teams.has(person?.currentTeam?.id) ? person?.currentTeam || null : null;
};

const jerseyOf = (league, person, teamId) => {
    const entry = (person?.rosterEntries || []).filter((item) => item.team?.id === teamId).sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)))[0];
    return entry?.jerseyNumber || person?.primaryNumber || null;
};

// ---------------------------------------------------------------- ficha PRO

const fetchPlayerPro = async (leagueKey, personId, requested) => {
    const league = leagueOf(leagueKey);
    const { season: current } = await getSeasonInfo(league.id);
    const season = requested && requested <= current && requested >= current - 30 ? requested : current;
    const [bio, seasonPerson] = await Promise.all([bioPart(league, personId), seasonPart(league, personId, season, current)]);
    const role = roleOf(bio);
    const group = groupOf(role);
    const [details, previousSpray] = await Promise.all([
        detailPart(league, personId, season, group),
        group === 'hitting' && process.env.MLB_MOCK !== '1' ? sprayOf(league, personId, season - 1) : Promise.resolve(null)
    ]);
    const detail = (type) => (details || []).find((item) => item.type?.displayName === type)?.splits || [];

    // Temporada por fase (si bateó y lanzó, cuenta la línea de su rol)
    const seasonBlocks = blocksOf(seasonPerson);
    const seasonSplits = [...block(seasonBlocks, 'season', 'hitting'), ...block(seasonBlocks, 'season', 'pitching')].filter(inLeague(league));
    const phases = phasesOf(league.id)
        .map((phase) => {
            const hitting = block(seasonBlocks, 'season', 'hitting').filter(inLeague(league)).find((split) => typeOf(split) === phase.gameType);
            const pitching = block(seasonBlocks, 'season', 'pitching').filter(inLeague(league)).find((split) => typeOf(split) === phase.gameType);
            if (!hitting && !pitching) return null;
            const h = hitting ? hittingOf(hitting.stat) : null;
            const p = pitching ? pitchingOf(pitching.stat) : null;
            const line = role === 'P' ? p : h;
            if (!line) return null;
            const pts = pointsOf(role, h, p);
            return { phase: phase.id, gameType: phase.gameType, g: line.g, pts, ppg: line.g ? round1(pts / line.g) : 0, hitting: h, pitching: p };
        })
        .filter(Boolean);

    // Juego a juego de todas las fases (si bateó y lanzó el mismo día, una sola fila), del más reciente al más viejo
    const games = new Map();
    for (const g of ['hitting', 'pitching']) {
        for (const split of block(seasonBlocks, 'gameLog', g).filter(inLeague(league))) {
            const gamePk = split.game?.gamePk;
            if (!gamePk) continue;
            if (!games.has(gamePk)) {
                games.set(gamePk, {
                    gamePk,
                    date: split.date,
                    gameType: typeOf(split),
                    phase: phaseId(league.id, split.gameType),
                    isHome: !!split.isHome,
                    isWin: split.isWin ?? null,
                    opponent: teamInfo(split.opponent, league.id),
                    // Resumen de MLB: «2-4 | HR, 2B, 2 RBI»
                    summary: null,
                    hitting: null,
                    pitching: null,
                    pts: 0
                });
            }
            const row = games.get(gamePk);
            row[g] = g === 'hitting' ? hittingOf(split.stat) : pitchingOf(split.stat);
            if (g === groupOf(role) || !row.summary) row.summary = split.stat?.summary || row.summary;
        }
    }
    const log = [...games.values()]
        .map((game) => ({ ...game, pts: pointsOf(role, game.hitting, game.pitching) }))
        .sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.gamePk - a.gamePk);

    // Carrera en la liga por temporada y fase, y el total de cada fase (de MLB, no sumado aquí)
    const bioBlocks = blocksOf(bio);
    const career = block(bioBlocks, 'yearByYear', group)
        .filter(inLeague(league))
        .map((split) => {
            const line = lineOf(group, split.stat);
            return {
                season: Number(split.season),
                phase: phaseId(league.id, split.gameType),
                gameType: typeOf(split),
                team: teamInfo(split.team, league.id),
                [group]: line,
                pts: pointsOf(role, group === 'hitting' ? line : null, group === 'pitching' ? line : null)
            };
        })
        .sort((a, b) => b.season - a.season || String(a.gameType).localeCompare(String(b.gameType)));
    const careerTotals = block(bioBlocks, 'career', group)
        .filter(inLeague(league))
        .map((split) => {
            const line = lineOf(group, split.stat);
            return { phase: phaseId(league.id, split.gameType), gameType: typeOf(split), [group]: line, pts: pointsOf(role, group === 'hitting' ? line : null, group === 'pitching' ? line : null) };
        });

    const teams = LEAGUE_TEAMS[league.id];
    const awardPattern = LEAGUE_AWARDS[league.id];
    const awards = awardPattern
        ? (bio.awards || [])
              .filter((award) => awardPattern.test(award.id || ''))
              .map((award) => ({ id: award.id, name: award.name || award.id, season: Number(award.season) || null, team: teamInfo(award.team, league.id) }))
              .sort((a, b) => (b.season || 0) - (a.season || 0))
        : [];
    const transactions = (bio.transactions || [])
        .filter((item) => !teams || teams.has(item.toTeam?.id) || teams.has(item.fromTeam?.id))
        .map((item) => ({ id: item.id, date: item.date || item.effectiveDate || null, type: item.typeCode || null, typeDesc: item.typeDesc || null, description: item.description || null, toTeam: teamInfo(item.toTeam, league.id), fromTeam: teamInfo(item.fromTeam, league.id) }))
        .sort((a, b) => String(b.date).localeCompare(String(a.date)));

    const team = teamInfo(leagueTeamOf(league, bio, seasonSplits, season), league.id);
    const draft = (bio.drafts || [])[0];

    return {
        league: league.id,
        season,
        currentSeason: current,
        id: bio.id,
        name: bio.fullName,
        role,
        number: jerseyOf(league, bio, team?.id),
        team,
        bio: {
            mlbDebut: bio.mlbDebutDate || null,
            nameMatrilineal: bio.nameMatrilineal || null,
            draft: draft ? { year: Number(draft.year) || null, round: draft.pickRound || null, pick: draft.pickNumber ?? null, school: draft.school?.name || null } : null
        },
        phases,
        log,
        splits: details ? splitsOf(detail('statSplits'), group, league) : null,
        sprayChart: group === 'hitting' && details ? sprayChartOf(detail('sprayChart')[0]?.stat, previousSpray) : null,
        hotColdZones: details ? hotColdOf(detail('hotColdZones')) : null,
        arsenal: group === 'pitching' && details ? arsenalOf(detail('pitchArsenal')) : null,
        advanced: details ? advancedOf(detail('seasonAdvanced'), league) : null,
        byResult: details ? byResultOf(detail('winLoss'), group, league) : null,
        byMonth: details ? byMonthOf(detail('byMonth'), group, league, season) : null,
        career,
        careerTotals,
        awards,
        transactions
    };
};

module.exports = { fetchPlayerPro, sprayChartOf, hotColdOf, arsenalOf, splitsOf, SIT_CODES };
