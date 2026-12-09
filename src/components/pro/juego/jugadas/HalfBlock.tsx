import React from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import type { GameDetail } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import type { HalfInning, NameBook } from '../../../../lib/pro/jugadas';
import { MOTION_EASE, MOTION_MS, useMotion } from '../../kit';
import { ChallengeCard, EventChip, PitchingChangeCard } from './EventCards';
import { PlayRow } from './PlayRow';
import { Collapse, fmtSwing, teamText, useStuck } from './parts';
import { halfAria, halfSummary, halfTitle, halfVs } from './texts';

type Game = Pick<GameDetail, 'away' | 'home' | 'state' | 'box'>;

interface HalfBlockProps {
    half: HalfInning;
    game: Game;
    pro?: GamePro;
    names: NameBook;
    open: boolean;
    onToggle: () => void;
    openPlays: Set<number>;
    onTogglePlay: (i: number) => void;
    /** Prefijo de ids (hoja o pestaña) */
    idPrefix: string;
    /** Encabezado pegajoso (en la hoja) */
    sticky?: boolean;
    /** Con chips de eventos entre jugadas (filtro «Todas») */
    withEvents?: boolean;
}

// Media entrada de la jugada a jugada: encabezado pegajoso «▲ 5.ª · LIC 2 C, 3 H» que se pliega (con el
// cambio de probabilidad de toda la mitad) y, abierto, sus jugadas con los chips de lo que pasó entre ellas.
export const HalfBlock: React.FC<HalfBlockProps> = ({ half, game, pro, names, open, onToggle, openPlays, onTogglePlay, idPrefix, sticky = true, withEvents = true }) => {
    const { t, i18n } = useTranslation();
    const motion = useMotion();
    const [stickRef, stuck] = useStuck<HTMLDivElement>(sticky);
    const team = game[half.side];
    const swingTeam = half.swing?.side ? game[half.swing.side] : null;
    const contentId = `${idPrefix}-half-${half.key}`;
    let row = 0;

    return (
        <section aria-label={halfAria(t, half, game, i18n.language)} className="flex flex-col gap-1.5">
            <div
                ref={stickRef}
                className={`${sticky ? 'sticky top-0 z-[3]' : ''} rounded-2xl`}
                style={{
                    boxShadow: stuck ? '0 8px 24px rgb(20 21 26 / 0.18)' : 'none',
                    transition: motion.animate ? `box-shadow ${MOTION_MS.tab}ms ${MOTION_EASE}` : 'none'
                }}
            >
                <button
                    type="button"
                    onClick={onToggle}
                    aria-expanded={open}
                    aria-controls={open ? contentId : undefined}
                    className="flex min-h-[52px] w-full items-center gap-2.5 rounded-2xl bg-raised py-2 pl-3.5 pr-2.5 text-left"
                >
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-[13.5px] font-extrabold">
                            <span aria-hidden="true" style={{ color: teamText(team.color) }}>
                                {half.top ? '▲' : '▼'}
                            </span>{' '}
                            {halfTitle(t, half, game, i18n.language)}
                            {half.current && <span className="ml-1.5 text-[11px] font-bold text-[rgb(var(--pro-live))]">{t('pro.jugadas.half.now')}</span>}
                        </span>
                        <span className="text-xs leading-4 text-muted">{open || half.current ? halfVs(t, half, names) : halfSummary(t, half, names, i18n.language)}</span>
                    </span>
                    {half.swing && (
                        <span
                            className="shrink-0 whitespace-nowrap font-condensed text-[13px] font-bold tabular-nums"
                            style={swingTeam ? { color: teamText(swingTeam.color) } : undefined}
                        >
                            {swingTeam ? `${swingTeam.abbrev} ` : ''}
                            {fmtSwing(half.swing.value, i18n.language)}
                        </span>
                    )}
                    <ChevronDown
                        className="h-[18px] w-[18px] shrink-0 text-muted"
                        aria-hidden="true"
                        style={{ transform: open ? 'rotate(180deg)' : 'none', transition: motion.animate ? `transform ${MOTION_MS.tab}ms ${MOTION_EASE}` : 'none' }}
                    />
                </button>
            </div>
            <Collapse open={open} id={contentId}>
                <div className="flex flex-col gap-1.5 pb-1">
                    {half.plays.map((item) => (
                        <React.Fragment key={item.atBat.i}>
                            {withEvents &&
                                item.events.map((event, index) =>
                                    event.kind === 'pitching_change' ? (
                                        <PitchingChangeCard key={`e${index}`} event={event} names={names} game={game} pro={pro} />
                                    ) : (
                                        <EventChip key={`e${index}`} event={event} item={item} names={names} game={game} />
                                    )
                                )}
                            {withEvents && item.challenges.map((challenge) => <ChallengeCard key={`c${challenge.k}`} challenge={challenge} names={names} game={game} />)}
                            <PlayRow
                                item={item}
                                game={game}
                                names={names}
                                open={openPlays.has(item.atBat.i)}
                                onToggle={() => onTogglePlay(item.atBat.i)}
                                index={row++}
                                anchorId={`${idPrefix}-play-${item.atBat.i}`}
                            />
                            {withEvents && item.aside.map((event, index) => <EventChip key={`a${index}`} event={event} item={item} names={names} game={game} />)}
                        </React.Fragment>
                    ))}
                </div>
            </Collapse>
        </section>
    );
};
