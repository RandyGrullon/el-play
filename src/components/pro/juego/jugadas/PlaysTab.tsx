import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, ListFilter } from 'lucide-react';
import type { AtBat, GameDetail } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import type { HalfInning, NameBook, PlayEvent, PlayItem } from '../../../../lib/pro/jugadas';
import { filterCounts } from '../../../../lib/pro/jugadas';
import { pitchTypeColor, RESULT_COLORS } from '../../../../lib/baseball';
import { GradientCard, LiveDot, ModuleHeader, ProButton, MOTION_EASE, MOTION_MS, useMotion } from '../../kit';
import { ChallengeCard, EventChip, PitchingChangeCard } from './EventCards';
import { PlayRow, ScorebookRow } from './PlayRow';
import { Collapse, fmtSwing, teamText } from './parts';
import { eventText, halfAria, occupiedText, ordinal } from './texts';

type Game = Pick<GameDetail, 'away' | 'home' | 'state' | 'box' | 'atBats' | 'currentAtBat' | 'count' | 'runners' | 'inning'>;

interface PlaysTabProps {
    game: Game;
    pro?: GamePro;
    halves: HalfInning[];
    names: NameBook;
    onOpenAll?: () => void;
}

const ID = 'pro-jt';

// ------------------------------------------------------------------ Al bate ahora

const NowCard: React.FC<{ game: Game; atBat: AtBat; names: NameBook }> = ({ game, atBat, names }) => {
    const { t, i18n } = useTranslation();
    const onBase = (['first', 'second', 'third'] as const).filter((base) => game.runners[base]);
    const bases = onBase.map((base) => ({ first: '1B', second: '2B', third: '3B' } as const)[base]);
    const runners =
        bases.length === 3 ? t('pro.jugadas.now.loaded') : bases.length ? t('pro.jugadas.now.runners', { bases: occupiedText(t, bases), count: bases.length }) : t('pro.jugadas.now.empty');
    const next = atBat.pitches.length + 1;
    return (
        <GradientCard innerClassName="space-y-2.5 px-4 py-3.5" role="group" aria-label={t('pro.jugadas.now.title')}>
            <div className="flex items-center gap-2">
                <LiveDot pulse />
                <span className="flex-1 text-[11px] font-extrabold uppercase tracking-[1.2px]">{t('pro.jugadas.now.title')}</span>
                <span className="font-condensed text-base font-bold tabular-nums text-muted">
                    {t('pro.jugadas.now.count', { balls: game.count.balls, strikes: game.count.strikes, outs: t('pro.kit.game.outs', { count: game.count.outs }) })}
                </span>
            </div>
            <p className="text-[15px] leading-[21px]">
                <b className="font-extrabold">{names.full(atBat.batter.id, atBat.batter.name)}</b> {t('pro.jugadas.now.vs')} <b className="font-extrabold">{names.full(atBat.pitcher.id, atBat.pitcher.name)}</b>, {runners}.
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
                <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label={t('pro.jugadas.line.pitches', { count: atBat.pitches.length })}>
                    {atBat.pitches.map((pitch, index) => (
                        <li
                            key={index}
                            className="flex h-7 w-7 items-center justify-center rounded-full font-condensed text-sm font-extrabold text-white"
                            style={{ backgroundColor: pitch.type ? pitchTypeColor(pitch.type) : RESULT_COLORS[pitch.r] }}
                            title={pitch.typeDesc ?? undefined}
                        >
                            <span className="sr-only">{`${pitch.typeDesc ?? ''} ${pitch.mph ?? ''}`}</span>
                            <span aria-hidden="true">{pitch.n ?? index + 1}</span>
                        </li>
                    ))}
                </ol>
                <span className="text-xs text-muted">{t('pro.jugadas.now.waiting', { n: i18n.language.startsWith('en') ? ordinal(next, i18n.language) : `${next}.º` })}</span>
            </div>
        </GradientCard>
    );
};

// ------------------------------------------------------------------ Encabezado de una media entrada

const SectionTitle: React.FC<{ half: HalfInning; game: Game; aside: string }> = ({ half, game, aside }) => {
    const { t, i18n } = useTranslation();
    return (
        <ModuleHeader
            as="h3"
            title={
                <span className="normal-case tracking-normal text-ink">
                    <span aria-hidden="true" style={{ color: teamText(game[half.side].color) }}>
                        {half.top ? '▲' : '▼'}
                    </span>{' '}
                    <span className="sr-only">{halfAria(t, half, game, i18n.language)}</span>
                    <span aria-hidden="true" className="text-[12.5px] font-extrabold">
                        {t('pro.jugadas.tab.batting', { inning: ordinal(half.inning, i18n.language), team: game[half.side].teamName })}
                    </span>
                    <span aria-hidden="true" className="ml-2 text-[11px] font-semibold text-muted">
                        {aside}
                    </span>
                </span>
            }
        />
    );
};

const halfLine = (t: ReturnType<typeof useTranslation>['t'], half: HalfInning) =>
    half.lob !== null && !half.current ? t('pro.jugadas.tab.lineLob', { runs: half.runs, hits: half.hits, lob: half.lob }) : t('pro.jugadas.tab.line', { runs: half.runs, hits: half.hits });

// Chips y tarjetas de un turno: lo de antes (eventos y retos) o lo del último pitcheo (aside).
// En orden del juego, o al revés (lo más nuevo arriba) en la media entrada que se juega.
const EventsOf: React.FC<{ item: PlayItem; names: NameBook; game: Game; pro?: GamePro; aside?: boolean; newestFirst?: boolean }> = ({ item, names, game, pro, aside = false, newestFirst = false }) => {
    const events = (aside ? item.aside : item.events).map((event, index) =>
        event.kind === 'pitching_change' ? (
            <PitchingChangeCard key={`e${index}`} event={event} names={names} game={game} pro={pro} />
        ) : (
            <EventChip key={`e${index}`} event={event} item={item} names={names} game={game} />
        )
    );
    const challenges = aside ? [] : item.challenges.map((challenge) => <ChallengeCard key={`c${challenge.k}`} challenge={challenge} names={names} game={game} />);
    const list = [...events, ...challenges];
    return <>{newestFirst ? list.reverse() : list}</>;
};

// Etiquetas de una media entrada vieja: visitas, cambios, retos, WP/PB, robos, golpeados y errores
const useHalfTags = (game: Game, names: NameBook) => {
    const { t, i18n } = useTranslation();
    return (half: HalfInning) => {
        const tags = new Map<string, number>();
        const add = (text: string) => tags.set(text, (tags.get(text) ?? 0) + 1);
        for (const item of half.plays) {
            const events: PlayEvent[] = [...item.events, ...item.aside];
            for (const event of events) {
                if (event.kind === 'pitching_change') add(t('pro.jugadas.tab.relieves', { name: names.label(event.player), out: names.label(event.replaced) }));
                else if (event.kind === 'mound_visit') add(t('pro.jugadas.event.mound_visit'));
                else if (event.kind !== 'defense' && event.kind !== 'other') add(eventText(t, event, item, names, game, i18n.language).title + (event.runner ? ` · ${names.label(event.runner.id)}` : ''));
            }
            for (const challenge of item.challenges) add(t(challenge.over ? 'pro.jugadas.tab.absOver' : 'pro.jugadas.tab.absKept'));
            if (item.atBat.event === 'hit_by_pitch') add(t('pro.jugadas.tab.hbp', { name: names.label(item.atBat.batter.id, item.atBat.batter.name) }));
            for (const credit of item.pro?.runners.flatMap((runner) => runner.credits ?? []) ?? []) {
                if (credit.c?.includes('error')) add(t(credit.c.includes('throwing') ? 'pro.jugadas.tab.errorThrow' : 'pro.jugadas.tab.error', { name: names.label(credit.id) }));
            }
        }
        return [...tags.entries()].map(([text, count]) => (count > 1 ? `${text} ×${count}` : text));
    };
};

// ------------------------------------------------------------------ Pestaña «Jugadas» del juego en vivo

// Cronología en vivo (diseño del juego en vivo): arriba el turno de ahora y las jugadas de esta media entrada
// (lo más nuevo primero), luego la media entrada anterior con la anotación del anotador y, plegadas, las de antes.
export const PlaysTab: React.FC<PlaysTabProps> = ({ game, pro, halves, names, onOpenAll }) => {
    const { t, i18n } = useTranslation();
    const motion = useMotion();
    const [onlyScoring, setOnlyScoring] = useState(false);
    const [openPlays, setOpenPlays] = useState<Set<number>>(() => new Set());
    const [openHalves, setOpenHalves] = useState<Set<string>>(() => new Set());
    const tags = useHalfTags(game, names);
    const counts = filterCounts(halves);
    const toggle = <T,>(set: React.Dispatch<React.SetStateAction<Set<T>>>, value: T) =>
        set((current) => {
            const next = new Set(current);
            if (next.has(value)) next.delete(value);
            else next.add(value);
            return next;
        });

    const current = halves[halves.length - 1];
    const previous = halves.length > 1 ? halves[halves.length - 2] : null;
    const older = halves.slice(0, Math.max(0, halves.length - 2)).reverse();
    const nowAtBat = game.state === 'live' ? game.atBats.find((atBat) => atBat.i === game.currentAtBat && !atBat.complete) : undefined;
    const scoring = useMemo(() => halves.flatMap((half) => half.plays.filter((item) => item.scoring && item.atBat.complete)).reverse(), [halves]);

    if (!current) return <p className="rounded-card bg-surface px-4 py-8 text-center text-sm text-muted">{t('pro.jugadas.empty.all')}</p>;

    // La media entrada que se juega: lo más nuevo arriba (lo del último pitcheo, la jugada y lo de antes)
    const bigRows = (half: HalfInning) =>
        half.plays
            .filter((item) => item.atBat.complete)
            .reverse()
            .map((item, index) => (
                <React.Fragment key={item.atBat.i}>
                    <EventsOf item={item} names={names} game={game} pro={pro} aside newestFirst />
                    <PlayRow item={item} game={game} names={names} open={openPlays.has(item.atBat.i)} onToggle={() => toggle(setOpenPlays, item.atBat.i)} index={index} anchorId={`${ID}-play-${item.atBat.i}`} big />
                    <EventsOf item={item} names={names} game={game} pro={pro} newestFirst />
                </React.Fragment>
            ));

    // Las anteriores, como en la hoja del anotador: en el orden del juego
    const scoreRows = (half: HalfInning) =>
        half.plays
            .filter((item) => item.atBat.complete)
            .map((item) => (
                <React.Fragment key={item.atBat.i}>
                    <EventsOf item={item} names={names} game={game} pro={pro} />
                    <ScorebookRow item={item} names={names} open={openPlays.has(item.atBat.i)} onToggle={() => toggle(setOpenPlays, item.atBat.i)} anchorId={`${ID}-play-${item.atBat.i}`} />
                    <EventsOf item={item} names={names} game={game} pro={pro} aside />
                </React.Fragment>
            ));

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="flex items-center gap-1.5 text-[12.5px] text-muted">
                    <ListFilter className="h-4 w-4" aria-hidden="true" />
                    {t('pro.jugadas.tab.summary', { plays: t('pro.jugadas.count.plays', { count: counts.all }), scoring: t('pro.jugadas.count.scoring', { count: counts.scoring }) })}
                </p>
                <button type="button" role="switch" aria-checked={onlyScoring} onClick={() => setOnlyScoring((value) => !value)} className="inline-flex h-11 items-center gap-2.5 text-[13px] font-bold">
                    {t('pro.jugadas.tab.onlyScoring')}
                    <span aria-hidden="true" className={`relative h-6 w-10 rounded-full ${onlyScoring ? 'bg-ink' : 'bg-line/20'}`} style={{ transition: motion.animate ? `background-color ${MOTION_MS.tab}ms ease` : 'none' }}>
                        <span
                            className="absolute top-0.5 h-5 w-5 rounded-full bg-bg shadow-card"
                            style={{ left: onlyScoring ? 18 : 2, transition: motion.animate ? `left ${MOTION_MS.tab}ms ${MOTION_EASE}` : 'none' }}
                        />
                    </span>
                </button>
            </div>

            <div key={String(onlyScoring)} className={`space-y-4 ${motion.animate ? 'pro-anim-fade' : ''}`}>
                {onlyScoring ? (
                    scoring.length ? (
                        <div className="flex flex-col gap-2">
                            {scoring.map((item, index) => (
                                <PlayRow key={item.atBat.i} item={item} game={game} names={names} open={openPlays.has(item.atBat.i)} onToggle={() => toggle(setOpenPlays, item.atBat.i)} index={index} anchorId={`${ID}-play-${item.atBat.i}`} big />
                            ))}
                        </div>
                    ) : (
                        <p className="rounded-card bg-surface px-4 py-8 text-center text-sm text-muted">{t('pro.jugadas.empty.scoring')}</p>
                    )
                ) : (
                    <>
                        <section className="space-y-2" aria-label={halfAria(t, current, game, i18n.language)}>
                            <SectionTitle half={current} game={game} aside={`${halfLine(t, current)}${current.current ? ` · ${t('pro.jugadas.tab.inProgress')}` : ''}`} />
                            {nowAtBat && <NowCard game={game} atBat={nowAtBat} names={names} />}
                            <div className="flex flex-col gap-2">{bigRows(current)}</div>
                        </section>

                        {previous && (
                            <section className="space-y-2" aria-label={halfAria(t, previous, game, i18n.language)}>
                                <SectionTitle half={previous} game={game} aside={halfLine(t, previous)} />
                                <div className="rounded-card bg-surface px-3.5 py-2 shadow-card ring-1 ring-inset ring-line/[0.06]">
                                    {previous.oneTwoThree && (
                                        <p className="flex items-center gap-2 border-b border-line/10 pb-1.5 pt-1">
                                            <span className="rounded-full bg-raised px-2 py-0.5 text-[10.5px] font-extrabold uppercase tracking-[0.5px]">{t('pro.jugadas.tab.oneTwoThree')}</span>
                                            <span className="min-w-0 flex-1 truncate text-xs text-muted">
                                                {names.label(previous.pitchers[0])} · {t('pro.jugadas.line.pitches', { count: previous.pitches })}
                                            </span>
                                            {previous.swing && (
                                                <span className="font-condensed text-[13px] font-bold tabular-nums" style={previous.swing.side ? { color: teamText(game[previous.swing.side].color) } : undefined}>
                                                    {previous.swing.side ? `${game[previous.swing.side].abbrev} ` : ''}
                                                    {fmtSwing(previous.swing.value, i18n.language)}
                                                </span>
                                            )}
                                        </p>
                                    )}
                                    <div className="flex flex-col gap-1 py-1">{scoreRows(previous)}</div>
                                </div>
                            </section>
                        )}

                        {older.length > 0 && (
                            <section className="space-y-2" aria-label={t('pro.jugadas.tab.earlier')}>
                                <ModuleHeader as="h3" title={t('pro.jugadas.tab.earlier')} aside={t('pro.jugadas.tab.earlierHint', { count: older.length })} />
                                <ul className="m-0 list-none overflow-hidden rounded-card bg-surface p-0 shadow-card ring-1 ring-inset ring-line/[0.06]">
                                    {older.map((half) => {
                                        const open = openHalves.has(half.key);
                                        const list = tags(half);
                                        const team = game[half.side];
                                        return (
                                            <li key={half.key} className="border-t border-line/10 first:border-t-0" style={{ boxShadow: half.runs > 0 ? `inset 3px 0 0 ${team.color}` : undefined }}>
                                                <button
                                                    type="button"
                                                    onClick={() => toggle(setOpenHalves, half.key)}
                                                    aria-expanded={open}
                                                    aria-label={halfAria(t, half, game, i18n.language)}
                                                    className="flex min-h-[48px] w-full items-center gap-3 px-3.5 py-2 text-left"
                                                >
                                                    <span className="min-w-[2.75rem] shrink-0 whitespace-nowrap text-[13.5px] font-extrabold">
                                                        <span aria-hidden="true" style={{ color: teamText(team.color) }}>
                                                            {half.top ? '▲' : '▼'}
                                                        </span>
                                                        {ordinal(half.inning, i18n.language)}
                                                    </span>
                                                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-bold">{team.teamName}</span>
                                                    <span className="whitespace-nowrap font-condensed text-[14px] font-extrabold tabular-nums">{halfLine(t, half)}</span>
                                                    <ChevronDown
                                                        className="h-4 w-4 shrink-0 text-muted"
                                                        aria-hidden="true"
                                                        style={{ transform: open ? 'rotate(180deg)' : 'none', transition: motion.animate ? `transform ${MOTION_MS.tab}ms ${MOTION_EASE}` : 'none' }}
                                                    />
                                                </button>
                                                {list.length > 0 && (
                                                    <p className="m-0 flex flex-wrap gap-1.5 px-3.5 pb-2.5">
                                                        {list.map((text) => (
                                                            <span key={text} className="inline-flex h-6 items-center rounded-full bg-raised px-2.5 text-[11.5px] font-semibold">
                                                                {text}
                                                            </span>
                                                        ))}
                                                    </p>
                                                )}
                                                <Collapse open={open}>
                                                    <div className="flex flex-col gap-1 border-t border-line/10 px-3.5 py-1.5">{scoreRows(half)}</div>
                                                </Collapse>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </section>
                        )}
                    </>
                )}
            </div>

            {onOpenAll && (
                <ProButton block onClick={onOpenAll} icon={<ChevronRight className="h-4 w-4" aria-hidden="true" />}>
                    {t('pro.jugadas.tab.all')}
                </ProButton>
            )}
        </div>
    );
};
