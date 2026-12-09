// Modo PRO, parte «Estadísticas»: la defensa de todos los peloteros de una fase (MLB group=fielding), que la tabla de
// siempre no pide. Una fila por pelotero y posición: juegos, entradas, outs, asistencias, errores, doble plays,
// % de fildeo, factor de alcance y, en los receptores, robos permitidos, atrapados y passed balls.
// Verificado con LIDOM 2025 (734 filas; 35 de receptor). Lo que MLB no manda llega en null; el simulador no tiene
// defensa y responde la lista vacía.
const { MLB_API_BASE, LEAGUES } = require('../../config/constants');
const http = require('../http');
const { cached } = require('../../utils/cache');
// Por el módulo (no desestructurado) para que las pruebas puedan fijar la temporada
const seasonInfo = require('../season');
const { teamAbbrev, teamColor, teamLogo, findTeam } = require('../../utils/teams');
const { phasesOf } = require('./liga');

const leagueOf = (leagueKey) => LEAGUES[leagueKey] || LEAGUES.lidom;

const num = (value) => {
    const parsed = typeof value === 'number' ? value : parseFloat(String(value ?? ''));
    return Number.isFinite(parsed) ? parsed : null;
};
const int = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);

/** «239.1» entradas → 718 outs */
const outsOf = (innings) => {
    const text = String(innings ?? '');
    if (!/^\d+(\.\d)?$/.test(text)) return 0;
    const [whole, part = '0'] = text.split('.');
    return Number(whole) * 3 + Number(part);
};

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

/** Una fila de MLB a la forma de la app; null si no es de defensa (el bateador designado no fildea) */
const fieldingRow = (split) => {
    const stat = split?.stat;
    const pos = split?.position?.abbreviation || '';
    if (!stat || !split.player?.id || pos === 'DH') return null;
    // Sin putOuts ni chances no es una línea de defensa (el simulador manda bateo aquí)
    if (stat.putOuts === undefined && stat.chances === undefined) return null;
    const catcher = pos === 'C';
    return {
        id: split.player.id,
        name: split.player.fullName || '',
        teamId: split.team?.id ?? null,
        pos,
        g: int(stat.games ?? stat.gamesPlayed),
        gs: int(stat.gamesStarted),
        inn: stat.innings ?? null,
        outs: outsOf(stat.innings),
        po: int(stat.putOuts),
        a: int(stat.assists),
        e: int(stat.errors),
        ch: int(stat.chances),
        dp: int(stat.doublePlays),
        fpct: num(stat.fielding),
        rf9: num(stat.rangeFactorPer9Inn),
        sb: catcher ? int(stat.stolenBases) : null,
        cs: catcher ? int(stat.caughtStealing) : null,
        csPct: catcher ? num(stat.caughtStealingPercentage) : null,
        pb: catcher ? int(stat.passedBall) : null
    };
};

/** Las filas de defensa de una temporada y tipo de juego (5 min en la vigente, 6 h en una pasada) */
const fieldingSplits = (league, season, gameType, current) =>
    cached(
        `pro_fielding_${league.id}_${season}_${gameType}`,
        season === current ? 300 : 6 * 3600,
        async () => {
            const data = await http.mlbGet(`${MLB_API_BASE}/stats`, { stats: 'season', group: 'fielding', gameType, leagueId: league.leagueId, season, playerPool: 'ALL', limit: 3000 });
            return data?.stats?.[0]?.splits || [];
        },
        { staleSec: 3600 }
    );

/**
 * Defensa de una fase. Sin `season` es la vigente; si todavía no tiene juegos se muestra la anterior
 * (como /v2/players). Una temporada fuera de los últimos 5 años cae en la vigente.
 */
const fetchFielding = async (leagueKey, requested, phaseId) => {
    const league = leagueOf(leagueKey);
    const phases = phasesOf(league.id);
    const phase = phases.find((item) => item.id === phaseId) || phases[0];
    const { season: current } = await seasonInfo.getSeasonInfo(league.id);
    let season = requested && requested <= current && requested >= current - 5 ? requested : current;
    let splits = await fieldingSplits(league, season, phase.gameType, current);
    let isPreviousSeason = false;
    if (!requested && !splits.some((split) => fieldingRow(split))) {
        season = current - 1;
        splits = await fieldingSplits(league, season, phase.gameType, current);
        isPreviousSeason = true;
    }
    const teams = {};
    const rows = [];
    for (const split of splits) {
        const row = fieldingRow(split);
        if (!row) continue;
        const team = teamInfo(split.team, league.id);
        if (team && !teams[team.id]) teams[team.id] = team;
        rows.push(row);
    }
    rows.sort((a, b) => b.outs - a.outs || a.name.localeCompare(b.name));
    return { league: league.id, season, currentSeason: current, isPreviousSeason, phase: phase.id, gameType: phase.gameType, teams, rows };
};

module.exports = { fetchFielding, fieldingRow, outsOf };
