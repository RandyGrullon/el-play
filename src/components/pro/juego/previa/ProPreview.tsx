import React from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import { seasonLabel } from '../../../../lib/format';
import { useProCalendar, useProStandings } from '../../../../lib/pro/liga';
import { nextGameNumber, ordinal, usePreviewExtras } from '../../../../lib/pro/previa-final';
import { Ballpark } from './Ballpark';
import { Countdown } from './Countdown';
import { HeadToHead } from './HeadToHead';
import { Lineups } from './Lineups';
import { Probables } from './Probables';
import { RecentForm } from './RecentForm';
import { SeasonSeries } from './SeasonSeries';
import { BlockState, MUTED_READABLE, phaseOf, rowsFor } from './shared';
import { TeamStars } from './TeamStars';

// La cabecera PRO de la previa (ProGame la pinta en lugar de la del Lite)
export { ProPreviewHero, type ProPreviewHeroProps } from './Hero';

export interface ProPreviewProps {
    game: GameDetail;
    /** Extras PRO (estadio con medidas, clima con viento, serie): undefined mientras llegan */
    pro?: GamePro;
    onShare: () => void;
}

// Antesala PRO, en el orden del diseño: cuenta regresiva → cara a cara → serie particular → forma reciente →
// abridores → alineaciones (si MLB las publicó) → figuras de cada equipo → estadio. Cada bloque carga solo y,
// si su dato no existe, no sale o lo dice; nunca se rellena.

export const ProPreview: React.FC<ProPreviewProps> = ({ game, pro }) => {
    const { t, i18n } = useTranslation();
    const league = game.league;
    const phase = phaseOf(game);
    const standings = useProStandings(league);
    const calendar = useProCalendar(league);
    const season = standings.data?.season ?? calendar.data?.season ?? null;
    const previous = useProCalendar(league, season ? season - 1 : undefined, league === 'lidom' && !!season);
    const extras = usePreviewExtras(game.gamePk, league).data;

    // «Serie regular · 2.º juego de cada uno», «Serie final · juego 3 de 7»
    const series = pro?.schedule?.series ?? game.series ?? null;
    const phaseName = league === 'lidom' && game.gameType ? t(`pro.kit.game.phase.${game.gameType}`, { defaultValue: '' }) : series?.name ?? '';
    let phaseText: string | null = phaseName || null;
    if (series && series.total && series.total > 1 && series.game) phaseText = t('pro.kit.game.series', { name: phaseName || series.name, game: series.game, total: series.total });
    else if (phaseName && league === 'lidom') {
        const a = nextGameNumber(game.away.record);
        const b = nextGameNumber(game.home.record);
        // Español con ordinal («2.º juego de cada uno»); inglés con el número («game 2 for both»)
        if (a && b) {
            const lang = i18n.language;
            phaseText = `${phaseName} · ${a === b ? t('pro.previa.phase.each', { n: ordinal(a, lang), num: a }) : t('pro.previa.phase.games', { away: game.away.abbrev, a: ordinal(a, lang), an: a, home: game.home.abbrev, b: ordinal(b, lang), bn: b })}`;
        }
    }

    const teamGames = Math.max(game.away.record ? game.away.record.wins + game.away.record.losses : 0, game.home.record ? game.home.record.wins + game.home.record.losses : 0);
    const label = season ? seasonLabel(season, league) : '';
    const names: Record<number, string> = { [game.away.id]: game.away.name, [game.home.id]: game.home.name };
    for (const team of Object.values(calendar.data?.teams ?? {})) names[team.id] = team.name;
    const homeOf = (extras?.venue?.homeOf ?? []).map((id) => names[id]).filter(Boolean);
    const lineups = extras?.lineups && (extras.lineups.away?.length || extras.lineups.home?.length) ? extras.lineups : null;

    return (
        <div className={`space-y-4 ${MUTED_READABLE}`}>
            <Countdown game={game} phase={phaseText} />

            {standings.data ? (
                <HeadToHead game={game} rows={rowsFor(standings.data, game)} seasonLabel={t('common.season', { season: label })} dayNight={pro?.game.dayNight ?? null} form={calendar.data?.form} />
            ) : (
                <BlockState title={t('pro.previa.h2h.title')} loading={standings.isLoading} height="h-[420px]" onRetry={() => standings.refetch()} />
            )}

            {calendar.data ? (
                <>
                    <SeasonSeries
                        game={game}
                        calendar={calendar.data}
                        previous={previous.data}
                        phase={phase ?? 'regular'}
                        venues={extras?.venues ?? null}
                        seasonLabel={label}
                        previousLabel={season ? seasonLabel(season - 1, league) : null}
                    />
                    <RecentForm game={game} calendar={calendar.data} />
                </>
            ) : (
                <>
                    <BlockState title={t('pro.previa.series.title')} loading={calendar.isLoading} height="h-[220px]" onRetry={() => calendar.refetch()} />
                    <BlockState title={t('pro.previa.form.title')} loading={calendar.isLoading} height="h-[180px]" />
                </>
            )}

            <Probables game={game} />

            {lineups && <Lineups game={game} lineups={lineups} />}

            {season ? (
                <TeamStars game={game} season={season} teamGames={teamGames} fullSeason={standings.data?.pro.regularSeasonGames ?? 50} />
            ) : (
                <BlockState title={t('pro.previa.stars.title')} loading={standings.isLoading || calendar.isLoading} height="h-[380px]" onRetry={() => standings.refetch()} />
            )}

            <Ballpark game={game} pro={pro} venue={extras?.venue ?? null} homeOf={homeOf} />
        </div>
    );
};
