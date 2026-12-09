import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLeague } from '../../../store/LeagueContext';
import { localeFor, seasonLabel } from '../../../lib/format';
import { teamGamesOf, usePlayer, type PlayerDetail, type StatContext } from '../../../lib/stats';
import { battingAdvanced, eraPlusOf, fmtDec, fmtPct, fmtRate, numOf, opsPlusOf, pitchingAdvanced } from '../../../lib/advanced';
import { useProPlayer, useProPlayers, useProTeamStats } from '../../../lib/pro/liga';
import { contextOf, poolKindFor, poolOf, tooEarly } from '../../../lib/pro/estadisticas';
import { ErrorState, Skeleton } from '../../ui/States';
import { ModuleHeader, ProNote, ProSegmented } from '../kit';
import type { PlayerProfileProps } from '../../stats/PlayerSheet';
import { Postseason } from '../../stats/PlayerExtras';
import { FichaHeader } from './FichaHeader';
import { FichaTile } from './FichaTile';
import { TodayGame } from './TodayGame';
import { SeasonTiles } from './SeasonTiles';
import { FichaPercentiles } from './FichaPercentiles';
import { Situations } from './Situations';
import { SprayZones } from './SprayZones';
import { Arsenal } from './Arsenal';
import { FantasyBlock } from './FantasyBlock';
import { GameLogPro } from './GameLogPro';
import { ByOpponentMonth } from './ByOpponentMonth';
import { CareerPro } from './CareerPro';
import { MoreFromMlb } from './MoreFromMlb';
import { ShareFicha, useFichaShare } from './ShareFicha';

// Ficha del pelotero en modo PRO: cabecera con su forma reciente, percentiles contra la liga, métricas avanzadas,
// situaciones en pares, abanico y zonas (o repertorio), fantasy por juego, juego a juego completo y su carrera, con lo
// demás que MLB manda de LIDOM (por mes, por rival, avanzadas, premios y movimientos). Si MLB no manda un bloque, ese
// bloque no sale. Es el contenido de su página y de la hoja (PlayerProfile y PlayerSheet en stats/PlayerSheet.tsx).
export const PlayerProfilePro: React.FC<PlayerProfileProps> = ({ id, name, team, season, onSeasonChange, onLeave, action }) => {
    const { t, i18n } = useTranslation();
    const { activeLeague } = useLeague();
    const leave = onLeave ?? (() => undefined);
    // Si la persona elige otra temporada en la ficha, ya no hace falta explicar por qué se ve la pasada
    const [picked, setPicked] = useState(false);
    const setSeason = (next: number) => {
        setPicked(true);
        onSeasonChange(next);
    };

    // La temporada vigente con menos de 5 juegos por equipo no dice nada: se muestra la pasada completa (con nota)
    const current = usePlayer(id, activeLeague);
    const currentPool = useProPlayers(activeLeague);
    const currentGames = currentPool.data ? teamGamesOf(currentPool.data.players) : null;
    const deciding = season === undefined && (current.isPending || currentPool.isPending);
    const earlyCurrent = !!currentPool.data && !currentPool.data.isPreviousSeason && currentGames !== null && tooEarly(currentGames);
    const autoPrevious =
        season === undefined &&
        earlyCurrent &&
        !!current.data &&
        current.data.season === current.data.currentSeason &&
        current.data.career.some((row) => row.season === current.data!.currentSeason - 1);
    const viewSeason = season ?? (autoPrevious ? current.data!.currentSeason - 1 : undefined);

    const detail = usePlayer(deciding ? null : id, activeLeague, viewSeason);
    const proQuery = useProPlayer(deciding ? null : id, activeLeague, viewSeason);
    const player = detail.data;
    const pro = proQuery.data;
    // El grupo de la liga de esa temporada (para percentiles, promedios y puestos) y los promedios de la liga
    const poolSeason = player && currentPool.data && player.season === currentPool.data.season ? undefined : player?.season;
    const poolQuery = useProPlayers(activeLeague, poolSeason, undefined, !!player);
    const teamStats = useProTeamStats(activeLeague, undefined, player?.season, !!player);
    const ctx = useMemo(() => contextOf(teamStats.data), [teamStats.data]);
    const allPlayers = poolQuery.data?.players ?? [];
    const teamGames = useMemo(() => teamGamesOf(allPlayers), [allPlayers]);
    const pool = useMemo(() => (player ? poolOf(allPlayers, poolKindFor(player.role), teamGames) : []), [allPlayers, player, teamGames]);
    const seasonText = player ? seasonLabel(player.season, activeLeague) : '';
    const color = player?.team?.color || pro?.team?.color || team?.color || '#2563eb';

    const seasons = player && player.currentSeason > 0 ? [player.currentSeason, player.currentSeason - 1, player.currentSeason - 2] : [];
    const currentG = current.data?.season === current.data?.currentSeason ? current.data?.g ?? 0 : 0;
    // Se ve la pasada porque la vigente apenas empieza (la eligió la ficha o la pantalla que la abrió)
    const showNote = !picked && earlyCurrent && !!player && !!current.data && player.season === current.data.currentSeason - 1;
    // Nota de la temporada que apenas empieza: «1 juego, 0-4 ante EST el 16 oct (−1 pt)»
    const autoNote = useMemo(() => {
        if (!showNote || !current.data || !player) return null;
        const now = current.data;
        const currentText = seasonLabel(now.currentSeason, activeLeague);
        if (!now.g || !now.log.length) return t('pro.ficha.auto.noGames', { current: currentText, previous: seasonText });
        const last = now.log[0];
        const line = player.role === 'P' && last.pitching ? t('pro.ficha.auto.linePitch', { ip: last.pitching.ip, er: last.pitching.er, k: last.pitching.k }) : last.hitting ? `${last.hitting.h}-${last.hitting.ab}` : '';
        const day = new Date(`${last.date}T12:00:00Z`).toLocaleDateString(localeFor(i18n.language), { day: 'numeric', month: 'short', timeZone: 'UTC' });
        const pts = `${last.pts > 0 ? '+' : last.pts < 0 ? '−' : ''}${Math.abs(last.pts)}`;
        return now.g === 1
            ? t('pro.ficha.auto.one', { current: currentText, previous: seasonText, line, rival: last.opponent?.abbrev ?? '', date: day, pts })
            : t('pro.ficha.auto.many', { current: currentText, previous: seasonText, count: now.g, pts: now.pts });
    }, [showNote, current.data, player, activeLeague, seasonText, t, i18n.language]);

    const loading = deciding || detail.isPending;
    const sharing = useFichaShare({ player, pro, pool, ctx, averages: teamStats.data?.averages ?? null, seasonText, color, league: t(`leagues.${activeLeague}.name`) });

    return (
        <div className="space-y-4 pb-4">
            <FichaHeader
                id={id}
                name={player?.name || name}
                team={team}
                player={player}
                pro={pro}
                color={color}
                league={activeLeague}
                seasonText={seasonText}
                onShare={player ? sharing.share : undefined}
                sharing={sharing.busy}
            />

            {action}

            {current.data && <TodayGame league={activeLeague} teamId={current.data.team?.id ?? null} onOpen={leave} />}

            {seasons.length > 0 && (
                <ProSegmented
                    value={String(player!.season)}
                    onChange={(value) => setSeason(Number(value))}
                    label={t('pro.ficha.seasonPicker')}
                    track="surface"
                    options={seasons.map((year) => ({
                        value: String(year),
                        label: year === player!.currentSeason && currentG > 0 && showNote ? t('pro.ficha.seasonWithGames', { season: seasonLabel(year, activeLeague), count: currentG }) : seasonLabel(year, activeLeague)
                    }))}
                />
            )}

            {autoNote && <ProNote>{autoNote}</ProNote>}

            {loading ? (
                <div className="space-y-3" aria-busy="true">
                    <Skeleton className="h-28 rounded-card" />
                    <Skeleton className="h-72 rounded-card" />
                    <Skeleton className="h-56 rounded-card" />
                </div>
            ) : detail.isError && !player ? (
                <ErrorState error={detail.error as Error} onRetry={() => detail.refetch()} />
            ) : player ? (
                <>
                    {player.g > 0 ? (
                        <SeasonTiles player={player} pool={pool} all={allPlayers} league={t(`leagues.${activeLeague}.name`)} />
                    ) : (
                        <div className="space-y-2 rounded-card bg-surface p-4 text-center shadow-card">
                            <p className="text-sm text-muted">{t('statsPage.noGames')}</p>
                            {player.season > player.currentSeason - 2 && (
                                <button
                                    type="button"
                                    onClick={() => setSeason(player.season - 1)}
                                    className="h-11 w-full rounded-full bg-raised text-sm font-bold"
                                >
                                    {t('statsPage.seePrevious', { season: seasonLabel(player.season - 1, activeLeague) })}
                                </button>
                            )}
                        </div>
                    )}
                    {player.g > 0 && <AdvancedTiles player={player} ctx={ctx} />}
                    {player.g > 0 && <FichaPercentiles player={player} pool={pool} ctx={ctx} averages={teamStats.data?.averages ?? null} seasonText={seasonText} league={t(`leagues.${activeLeague}.name`)} loading={poolQuery.isPending || teamStats.isPending} />}
                    {proQuery.isPending && <Skeleton className="h-48 rounded-card" />}
                    {proQuery.isError && !pro && (
                        <ProNote tone="warn">
                            {t('pro.ficha.proError')}{' '}
                            <button type="button" onClick={() => proQuery.refetch()} className="-my-3 inline-flex h-11 items-center font-bold underline">
                                {t('pro.ficha.retry')}
                            </button>
                        </ProNote>
                    )}
                    {pro && <Situations player={player} pro={pro} />}
                    {player.g > 0 && <Postseason player={player} />}
                    {pro && player.role === 'B' && <SprayZones player={player} pro={pro} />}
                    {pro && player.role === 'P' && <Arsenal pro={pro} />}
                    {pro && player.role === 'P' && <SprayZones player={player} pro={pro} />}
                    <FantasyBlock player={player} all={allPlayers} seasonText={seasonText} league={t(`leagues.${activeLeague}.name`)} />
                    <GameLogPro player={player} pro={pro} onOpen={leave} />
                    <ByOpponentMonth player={player} pro={pro} />
                    <CareerPro player={player} pro={pro} />
                    {pro && <MoreFromMlb player={player} pro={pro} />}
                    <ShareFicha player={player} color={color} onShare={sharing.share} busy={sharing.busy} />
                </>
            ) : null}
        </div>
    );
};

/**
 * Métricas avanzadas de la temporada (las de la ficha PRO de siempre): OPS+ o EFE+ contra la liga de esa temporada y
 * las tasas de siempre. Sin los promedios de la liga, OPS+, EFE+ y FIP quedan en «—» (no se inventa el promedio).
 */
const AdvancedTiles: React.FC<{ player: PlayerDetail; ctx: StatContext | null }> = ({ player, ctx }) => {
    const { t } = useTranslation();
    const l = (key: string) => t(`pro.short.${key}`);
    const plus = (value: number | null) => (value === null || !Number.isFinite(value) ? '—' : String(Math.round(value)));
    const fipConstant = ctx?.fipConstant ?? null;
    let tiles: [string, string][] = [];
    if (player.role === 'P' && player.pitching) {
        const p = player.pitching;
        const a = pitchingAdvanced(p, fipConstant ?? undefined);
        tiles = [
            [l('eraPlus'), plus(ctx ? eraPlusOf(numOf(p.era), ctx.era) : null)],
            [l('fip'), fipConstant !== null ? fmtDec(a.fip) : '—'],
            [l('k9'), fmtDec(a.k9)],
            [l('bb9'), fmtDec(a.bb9)],
            [l('kBb'), fmtDec(a.kBb)],
            [l('h9'), fmtDec(a.h9)],
            [l('hr9'), fmtDec(a.hr9)],
            [l('kPct'), fmtPct(a.kPct)]
        ];
    } else if (player.hitting) {
        const h = player.hitting;
        const a = battingAdvanced(h);
        tiles = [
            [l('opsPlus'), plus(ctx ? opsPlusOf(numOf(h.obp), numOf(h.slg), ctx) : null)],
            [l('iso'), fmtRate(a.iso)],
            [l('babip'), fmtRate(a.babip)],
            [l('kPct'), fmtPct(a.kPct)],
            [l('bbPct'), fmtPct(a.bbPct)],
            [l('bbK'), fmtDec(a.bbK)],
            [l('abHr'), fmtDec(a.abHr, 1)],
            [l('xbh'), String(a.xbh)]
        ];
    }
    if (!tiles.length) return null;
    return (
        <section aria-labelledby="pro-ficha-advanced" className="space-y-3">
            <ModuleHeader id="pro-ficha-advanced" title={t('pro.advanced')} />
            <div className="grid grid-cols-2 gap-2 min-[340px]:grid-cols-4">
                {tiles.map(([label, value]) => (
                    <FichaTile key={label} value={value} label={label} />
                ))}
            </div>
        </section>
    );
};
