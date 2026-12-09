import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import type { GameDetail } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import { isNotPlayed, stateName } from '../../../../lib/baseball';
import { formatShortDate } from '../../../../lib/format';
import { clubNames } from '../../../../lib/pro/previa-final';
import { teamDisplayName } from '../../../../lib/teams';
import { TeamLogo } from '../../../ui/TeamLogo';
import { teamInk } from '../../kit';
import { HeroBar } from '../previa/shared';

// Cabecera PRO del final (en lugar de la del Lite): las dos mitades con el color de cada equipo, logo y nombre corto
// («Licey» / «Tigres · 1-0»), las carreras grandes con H y E al lado, las chapas «Ganó» y «Perdió», y la píldora
// «Final PRO» con la fecha y las entradas jugadas.

export interface ProFinalHeroProps {
    game: GameDetail;
    /** Extras PRO: el linescore de MLB trae H y E por entrada (si no, los totales del juego) */
    pro?: GamePro;
    onShare?: () => void;
}

export const ProFinalHero: React.FC<ProFinalHeroProps> = ({ game, onShare }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const notPlayed = isNotPlayed(game.detailedState);
    const innings = game.linescore.length || game.scheduledInnings;
    const decided = game.away.isWinner || game.home.isWinner;
    const status = notPlayed ? stateName(game.detailedState, lang) : t('pro.final.hero.status');
    const sub = [game.date ? formatShortDate(game.date, lang).replace(',', '') : null, !notPlayed && innings ? t('pro.final.hero.innings', { count: innings }) : null].filter(Boolean).join(' · ');

    const half = (side: 'away' | 'home') => {
        const team = game[side];
        const ink = teamInk(team.color);
        const end = side === 'home';
        const names = team.flag ? { title: teamDisplayName(team, lang), sub: null } : clubNames(team);
        const record = team.record ? `${team.record.wins}-${team.record.losses}` : null;
        const second = [names.sub, record].filter(Boolean).join(' · ');
        const lost = decided && !team.isWinner;
        return (
            <div className={`flex min-w-0 flex-col gap-2.5 px-4 pb-4 pt-[76px] min-[360px]:pt-[82px] ${end ? 'items-end text-right' : 'items-start'}`} style={{ backgroundColor: team.color, color: ink }}>
                <div className={`flex max-w-full items-center gap-2 ${end ? 'flex-row-reverse' : ''}`}>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white">
                        <TeamLogo team={team} size={26} loading="eager" />
                    </span>
                    <div className="min-w-0">
                        <p className="break-words text-lg font-extrabold leading-[1.1] tracking-[-0.5px] min-[360px]:text-xl">{names.title}</p>
                        {second && <p className="text-xs font-semibold">{second}</p>}
                    </div>
                </div>
                {notPlayed ? (
                    <span className="text-3xl font-extrabold leading-none">{team.abbrev}</span>
                ) : (
                    <div className={`flex items-end gap-2 min-[360px]:gap-2.5 ${end ? 'flex-row-reverse' : ''}`}>
                        <span className={`font-condensed text-[84px] font-extrabold leading-[0.82] tracking-[-1px] tabular-nums min-[360px]:text-[112px] ${lost ? 'opacity-80' : ''}`}>{team.runs}</span>
                        <div className={`flex flex-col gap-1.5 pb-1.5 ${end ? 'items-end' : 'items-start'}`}>
                            <span className="flex items-baseline gap-1">
                                <span className="font-condensed text-[22px] font-bold leading-none tabular-nums min-[360px]:text-[28px]">{team.hits}</span>
                                <abbr title={t('pro.final.hero.hits')} className="text-[11px] font-extrabold tracking-[1px] no-underline">
                                    {t('lineScore.hits')}
                                </abbr>
                            </span>
                            <span className="flex items-baseline gap-1">
                                <span className="font-condensed text-[22px] font-bold leading-none tabular-nums min-[360px]:text-[28px]">{team.errors}</span>
                                <abbr title={t('pro.final.hero.errors')} className="text-[11px] font-extrabold tracking-[1px] no-underline">
                                    {t('lineScore.errors')}
                                </abbr>
                            </span>
                        </div>
                    </div>
                )}
                {!notPlayed && decided && (
                    <span className="inline-flex h-6 items-center gap-1 rounded-full bg-black/30 px-2.5 text-[11px] font-extrabold uppercase tracking-[0.6px]">
                        {team.isWinner && <Check className="h-[13px] w-[13px]" aria-hidden="true" />}
                        {t(team.isWinner ? 'pro.final.hero.won' : 'pro.final.hero.lost')}
                    </span>
                )}
            </div>
        );
    };

    return (
        <section aria-label={t('game.scoreboard')} className="relative grid grid-cols-2 overflow-hidden sm:mx-4 sm:mt-4 sm:rounded-card">
            <h1 className="sr-only">
                {notPlayed
                    ? `${status}: ${game.away.name} - ${game.home.name}`
                    : t('pro.final.hero.title', { away: game.away.name, awayRuns: game.away.runs, home: game.home.name, homeRuns: game.home.runs })}
            </h1>
            <HeroBar away={game.away.color} home={game.home.color} status={status} sub={sub || null} onShare={onShare} />
            {half('away')}
            {half('home')}
        </section>
    );
};
