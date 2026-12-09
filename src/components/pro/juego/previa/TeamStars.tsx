import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail } from '../../../../types';
import type { ProPlayerRow } from '../../../../types/pro-liga';
import { seasonLabel } from '../../../../lib/format';
import { useProPlayers } from '../../../../lib/pro/liga';
import { bestHitter, bestPitcher, figureMinimums, outsToIp, type FigureMinimums } from '../../../../lib/pro/previa-final';
import { PlayerPhoto } from '../../../ui/PlayerPhoto';
import { Skeleton } from '../../../ui/States';
import { Enter, ProNote, ProSection, ProSegmented, TeamChip, segmentedPanelProps, withAlpha } from '../../kit';

// Figuras de cada equipo: mejor bateador por OPS y mejor lanzador por EFE de la temporada, con foto.
// Al empezar la temporada (menos de 10 juegos) se abre en la pasada completa y se dice por qué.

type Choice = 'past' | 'current';

const Figure: React.FC<{ row: ProPlayerRow | null; kind: 'hitter' | 'pitcher'; team: GameDetail['away']; index: number }> = ({ row, kind, team, index }) => {
    const { t } = useTranslation();
    if (!row) {
        return (
            <div className="flex min-h-[150px] items-center justify-center rounded-2xl border border-dashed border-line/20 p-3 text-center text-xs text-muted">
                {t(kind === 'hitter' ? 'pro.previa.stars.noHitter' : 'pro.previa.stars.noPitcher')}
            </div>
        );
    }
    const hitting = row.hitting;
    const pitching = row.pitching;
    return (
        <Enter index={index} className="flex min-w-0 flex-col gap-2 rounded-2xl bg-raised p-3">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <PlayerPhoto personId={row.id} name={row.name} size={56} background={withAlpha(team.color, 0.2)} team={team} />
                <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-[1px] text-muted">{t(kind === 'hitter' ? 'pro.previa.stars.hitter' : 'pro.previa.stars.pitcher')}</span>
                    <span className="text-[11px] text-muted">{kind === 'hitter' ? row.pos : 'P'}</span>
                </span>
            </div>
            <span className="text-sm font-extrabold leading-tight tracking-[-0.2px]">{row.name}</span>
            {kind === 'hitter' && hitting ? (
                <div className="mt-auto flex flex-col gap-2">
                    <span className="flex items-baseline gap-1.5">
                        <span className="font-condensed text-[34px] font-extrabold leading-none tabular-nums">{hitting.ops}</span>
                        <span className="text-[11px] font-extrabold tracking-[0.8px] text-muted">OPS</span>
                    </span>
                    <span className="flex flex-col font-condensed text-[13px] font-semibold leading-snug tabular-nums text-muted">
                        <span>{`${hitting.avg}/${hitting.obp}/${hitting.slg}`}</span>
                        <span>{t('pro.previa.stars.hitterLine', { hr: hitting.hr, rbi: hitting.rbi, pa: hitting.pa })}</span>
                    </span>
                </div>
            ) : pitching ? (
                <div className="mt-auto flex flex-col gap-2">
                    <span className="flex items-baseline gap-1.5">
                        <span className="font-condensed text-[34px] font-extrabold leading-none tabular-nums">{pitching.era}</span>
                        <span className="text-[11px] font-extrabold tracking-[0.8px] text-muted">{t('stats.era')}</span>
                    </span>
                    <span className="flex flex-col font-condensed text-[13px] font-semibold leading-snug tabular-nums text-muted">
                        <span>
                            {t('pro.previa.stars.pitcherLine1', { ip: pitching.ip || outsToIp(pitching.outs), w: pitching.w, l: pitching.l })}
                            {pitching.sv > 0 && ` · ${pitching.sv} SV`}
                        </span>
                        <span>{t('pro.previa.stars.pitcherLine2', { k: pitching.k, whip: pitching.whip })}</span>
                    </span>
                </div>
            ) : null}
        </Enter>
    );
};

const Grid: React.FC<{ game: GameDetail; players: ProPlayerRow[]; minimums: FigureMinimums }> = ({ game, players, minimums }) => (
    <div className="grid grid-cols-2 items-stretch gap-2">
        <div className="flex justify-start">
            <TeamChip team={game.away} logo="start" />
        </div>
        <div className="flex justify-end">
            <TeamChip team={game.home} logo="end" />
        </div>
        <Figure row={bestHitter(players, game.away.id, minimums)} kind="hitter" team={game.away} index={0} />
        <Figure row={bestHitter(players, game.home.id, minimums)} kind="hitter" team={game.home} index={1} />
        <Figure row={bestPitcher(players, game.away.id, minimums)} kind="pitcher" team={game.away} index={2} />
        <Figure row={bestPitcher(players, game.home.id, minimums)} kind="pitcher" team={game.home} index={3} />
    </div>
);

interface TeamStarsProps {
    game: GameDetail;
    season: number;
    /** Juegos que lleva cada equipo esta temporada (el mayor de los dos) */
    teamGames: number;
    /** Juegos de una temporada regular completa (50 en LIDOM) */
    fullSeason: number;
}

export const TeamStars: React.FC<TeamStarsProps> = ({ game, season, teamGames, fullSeason }) => {
    const { t } = useTranslation();
    const canGoBack = game.league === 'lidom';
    const [choice, setChoice] = useState<Choice>(canGoBack && teamGames < 10 ? 'past' : 'current');
    const current = useProPlayers(game.league, season, undefined, choice === 'current');
    const past = useProPlayers(game.league, season - 1, undefined, canGoBack && choice === 'past');
    const query = choice === 'past' ? past : current;
    const minimums = choice === 'past' ? figureMinimums(fullSeason) : figureMinimums(teamGames);
    const label = (value: number) => seasonLabel(value, game.league);
    const ip = Math.round(minimums.outs / 3);

    return (
        <ProSection title={t('pro.previa.stars.title')} headerOutside>
            {canGoBack && (
                <ProSegmented
                    value={choice}
                    onChange={setChoice}
                    label={t('pro.previa.stars.seasonPick')}
                    idPrefix="pro-previa-figuras"
                    options={[
                        { value: 'past', label: t('pro.previa.stars.past', { season: label(season - 1) }) },
                        { value: 'current', label: t('pro.previa.stars.current', { season: label(season), count: teamGames }) }
                    ]}
                />
            )}
            <div {...(canGoBack ? segmentedPanelProps('pro-previa-figuras', choice) : {})}>
                <p className="mx-0.5 mb-3 mt-2.5 text-xs leading-snug text-muted">
                    {choice === 'past'
                        ? t('pro.previa.stars.pastNote', { season: label(season), count: teamGames, pa: minimums.pa, ip })
                        : t('pro.previa.stars.currentNote', { count: teamGames, pa: minimums.pa, ip }) + (teamGames < 10 ? ` ${t('pro.previa.stars.small')}` : '')}
                </p>
                {query.isLoading ? (
                    <div className="grid grid-cols-2 gap-2" aria-busy="true">
                        {[0, 1, 2, 3].map((index) => (
                            <Skeleton key={index} className="h-[170px] rounded-2xl" />
                        ))}
                    </div>
                ) : query.isError || !query.data ? (
                    <ProNote tone="warn" title={t('pro.previa.error.title')}>
                        {t('pro.previa.error.body')}
                    </ProNote>
                ) : (
                    <Grid game={game} players={query.data.players} minimums={minimums} />
                )}
            </div>
        </ProSection>
    );
};
