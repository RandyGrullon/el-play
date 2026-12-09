// Carrusel «Lo mejor de la jornada»: las figuras de MLB de cada juego terminado (boxscore.topPerformers) de mayor a
// menor Game Score, con foto, el color de su equipo, su línea y el resultado. Tocar abre la ficha del pelotero.
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ScheduleGame } from '../../../types';
import { teamFill, type PortadaPerformer } from '../../../lib/pro/portada';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { TeamLogo } from '../../ui/TeamLogo';
import { Enter, MOTION_STAGGER, ModuleHeader, mix } from '../kit';
import { useLineText } from './shared';

export interface BestItem {
    performer: PortadaPerformer;
    gamePk: number | null;
}

interface BestOfDayProps {
    items: BestItem[];
    games: ScheduleGame[];
    aside: string;
    onOpen: (performer: PortadaPerformer, team: ScheduleGame['away'] | null) => void;
}

export const BestOfDay: React.FC<BestOfDayProps> = ({ items, games, aside, onOpen }) => {
    const { t } = useTranslation();
    const lineText = useLineText();
    if (!items.length) return null;
    return (
        <section aria-label={t('pro.portada.best.aria', { when: aside })} className="flex flex-col gap-3">
            <ModuleHeader title={t('pro.portada.best.title')} aside={aside} />
            <div className="-mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 scrollbar-none" style={{ scrollPaddingInline: 16 }}>
                {items.map(({ performer, gamePk }, index) => {
                    const game = games.find((item) => item.gamePk === gamePk);
                    const team = game ? (performer.teamId === game.away.id ? game.away : performer.teamId === game.home.id ? game.home : null) : null;
                    const opponent = game && team ? (team === game.away ? game.home : game.away) : null;
                    const color = team?.color ?? '#475569';
                    const { bg, ink } = teamFill(color);
                    // Arriba el color del equipo (con 4.5:1 para su texto) y abajo más oscuro, como en el diseño
                    const bottom = mix(bg, '#000000', ink === '#ffffff' ? 0.3 : 0.08);
                    const result =
                        game && team && opponent
                            ? `${performer.decision ? `${t(`pro.portada.final.${performer.decision}`)} · ` : ''}${team.score ?? 0}-${opponent.score ?? 0} ${t(team === game.home ? 'pro.portada.vs' : 'pro.portada.at', { team: opponent.abbrev })}`
                            : null;
                    const line = lineText(performer);
                    return (
                        <Enter key={`${performer.id}-${gamePk}`} as="div" index={index} step={MOTION_STAGGER.bar} className="shrink-0 snap-start">
                            <button
                                type="button"
                                onClick={() => onOpen(performer, team)}
                                aria-label={t('pro.portada.best.cardAria', { name: performer.name, line, result: result ?? '', score: performer.gameScore ?? '—' })}
                                className="flex min-h-[214px] w-[150px] flex-col gap-1.5 rounded-card p-3 text-left"
                                style={{ background: `linear-gradient(180deg, ${bg} 0%, ${bottom} 58%)`, color: ink }}
                            >
                                <span className="relative block h-16 w-16">
                                    <span className="block h-16 w-16 rounded-full text-[#14151a]" style={{ boxShadow: '0 0 0 3px rgba(255,255,255,0.9)' }}>
                                        <PlayerPhoto personId={performer.id} name={performer.name} size={64} team={team ? { id: team.id, color: null } : null} background="#ffffff" />
                                    </span>
                                    {team && (
                                        <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-white" style={{ boxShadow: `0 0 0 2px ${bg}` }} aria-hidden="true">
                                            <TeamLogo team={team} size={20} />
                                        </span>
                                    )}
                                </span>
                                <span className="mt-1.5 text-base font-extrabold leading-[1.15] tracking-[-0.2px]">{performer.name}</span>
                                {line && <span className="text-[13px] font-bold">{line}</span>}
                                <span className="mt-auto flex flex-col gap-1">
                                    {result && <span className="whitespace-nowrap text-xs font-bold">{result}</span>}
                                    <span className="flex items-baseline gap-1.5">
                                        <span className="font-condensed text-[26px] font-extrabold leading-none tabular-nums">{performer.gameScore ?? '—'}</span>
                                        <span className="text-[10px] font-extrabold uppercase tracking-[0.8px]">{t('pro.portada.best.gameScore')}</span>
                                    </span>
                                </span>
                            </button>
                        </Enter>
                    );
                })}
            </div>
        </section>
    );
};
