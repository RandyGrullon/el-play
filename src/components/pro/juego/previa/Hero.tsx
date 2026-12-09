import React from 'react';
import { useTranslation } from 'react-i18next';
import { Star } from 'lucide-react';
import type { GameDetail } from '../../../../types';
import { isNotPlayed, stateName } from '../../../../lib/baseball';
import { useProStandings } from '../../../../lib/pro/liga';
import { ordinal } from '../../../../lib/pro/previa-final';
import { teamDisplayName } from '../../../../lib/teams';
import { usePreferences } from '../../../../store/preferences';
import { TeamLogo } from '../../../ui/TeamLogo';
import { teamInk } from '../../kit';
import { HeroBar, rowsFor } from './shared';

// Cabecera PRO de la previa (en lugar de la del Lite): las dos mitades con el color de cada equipo, «Visitante» y
// «Local», el logo grande, el nombre con la estrella de favorito, la sigla, el récord y la posición en la liga, y la
// píldora «Previa PRO». Abajo se funde con el fondo para que la cuenta regresiva quede pegada.

export interface ProPreviewHeroProps {
    game: GameDetail;
    onShare?: () => void;
}

export const ProPreviewHero: React.FC<ProPreviewHeroProps> = ({ game, onShare }) => {
    const { t, i18n } = useTranslation();
    const { favoriteTeamId, toggleFavoriteTeam } = usePreferences();
    const standings = useProStandings(game.league).data;
    const rows = standings ? rowsFor(standings, game) : [];
    const notPlayed = isNotPlayed(game.detailedState);
    const status = notPlayed ? stateName(game.detailedState, i18n.language) : t('pro.previa.hero.status');

    const half = (side: 'away' | 'home') => {
        const team = game[side];
        const ink = teamInk(team.color);
        const end = side === 'home';
        const favorite = favoriteTeamId === team.id;
        const name = teamDisplayName(team, i18n.language);
        const rank = game.league === 'lidom' ? rows.find((row) => row.team.id === team.id)?.rank ?? null : null;
        return (
            <div className={`flex min-w-0 flex-col gap-2 ${end ? 'items-end text-right' : 'items-start'}`} style={{ color: ink }}>
                <span className="text-[11px] font-extrabold uppercase tracking-[1.4px]">{t(side === 'away' ? 'pro.previa.hero.away' : 'pro.previa.hero.home')}</span>
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white shadow-[0_0_0_3px_rgba(255,255,255,0.9),0_8px_24px_rgba(20,21,26,0.3)]">
                    <TeamLogo team={team} size={44} />
                </span>
                <span className={`flex max-w-full items-center gap-0.5 ${end ? 'flex-row-reverse' : ''}`}>
                    <span className="min-w-0 break-words text-[15px] font-bold leading-tight tracking-[-0.2px]">{name}</span>
                    <button
                        type="button"
                        onClick={() => toggleFavoriteTeam(team.id)}
                        aria-pressed={favorite}
                        aria-label={favorite ? t('teams.removeFavorite', { name: team.name }) : t('teams.addFavorite', { name: team.name })}
                        className="-my-3 flex h-11 w-11 shrink-0 items-center justify-center"
                    >
                        <Star className={`h-[18px] w-[18px] ${favorite ? 'fill-current' : ''}`} aria-hidden="true" />
                    </button>
                </span>
                <span className="text-[40px] font-black leading-[0.9] tracking-[-1px] min-[360px]:text-[46px]">{team.abbrev}</span>
                {(team.record || rank) && (
                    <span className={`flex flex-wrap items-center gap-x-1.5 text-xs font-bold ${end ? 'justify-end' : ''}`}>
                        {team.record && <span className="font-condensed text-base tabular-nums">{`${team.record.wins}-${team.record.losses}`}</span>}
                        {team.record && rank && <span aria-hidden="true">·</span>}
                        {rank && <span className="whitespace-nowrap">{t('pro.previa.hero.rank', { rank: ordinal(rank, i18n.language), league: t(`leagues.${game.league}.name`) })}</span>}
                    </span>
                )}
            </div>
        );
    };

    return (
        <section aria-label={t('game.scoreboard')} className="relative overflow-hidden sm:mx-4 sm:mt-4 sm:rounded-card">
            <h1 className="sr-only">{t('pro.previa.hero.title', { away: game.away.name, home: game.home.name })}</h1>
            {/* Fondo: mitad y mitad con el color de cada equipo; el pie se funde con la página */}
            <div aria-hidden="true" className="absolute inset-0 flex">
                <span className="flex-1" style={{ backgroundColor: game.away.color }} />
                <span className="flex-1" style={{ backgroundColor: game.home.color }} />
            </div>
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-7 bg-[linear-gradient(180deg,rgb(var(--bg)/0)_0%,rgb(var(--bg))_100%)]" />
            <HeroBar away={game.away.color} home={game.home.color} status={status} onShare={onShare} />
            <div className="relative grid grid-cols-2 gap-3 px-5 pb-11 pt-[78px]">
                {half('away')}
                {half('home')}
            </div>
        </section>
    );
};
