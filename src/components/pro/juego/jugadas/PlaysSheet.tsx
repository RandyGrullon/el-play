import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Gauge } from 'lucide-react';
import type { GameDetail } from '../../../../types';
import type { GamePro, WinProb } from '../../../../lib/pro/juego';
import type { HalfInning, NameBook, PlayFilter } from '../../../../lib/pro/jugadas';
import { filterCounts, filterHalves } from '../../../../lib/pro/jugadas';
import { eventName } from '../../../../lib/baseball';
import { ChipButton, ChipRow, ModuleHeader, ProSection, WinProbChart, fmtPercent, motionStyle, MOTION_MS, useMotion, type WinProbMarker } from '../../kit';
import { HalfBlock } from './HalfBlock';
import { fmtSwing, teamText } from './parts';
import { ordinal, totalsText } from './texts';

type Game = Pick<GameDetail, 'away' | 'home' | 'state' | 'box' | 'atBats'>;

interface PlaysSheetProps {
    game: Game;
    pro?: GamePro;
    winProb?: WinProb;
    halves: HalfInning[];
    names: NameBook;
}

const ID = 'pro-jb';

// Probabilidad de ganar por jugada, con las 3 jugadas que más la movieron (al tocarlas se abre la jugada)
const WinProbBlock: React.FC<{ game: Game; winProb: WinProb; names: NameBook; onSelect: (i: number) => void }> = ({ game, winProb, names, onSelect }) => {
    const { t, i18n } = useTranslation();
    const plays = useMemo(() => winProb.plays.filter((play) => play.complete).sort((a, b) => a.i - b.i), [winProb.plays]);
    if (!plays.length) return null;
    const first = plays[0];
    const points = [{ x: 0, top: 100 - (first.home - first.wpa) }, ...plays.map((play, index) => ({ x: index + 1, top: 100 - play.home }))];
    const ticks: { value: number; label: string }[] = [];
    plays.forEach((play, index) => {
        if (play.top && play.inning && !ticks.some((tick) => tick.label === String(play.inning))) ticks.push({ value: index, label: String(play.inning) });
    });
    const last = plays[plays.length - 1];
    const leader = last.home >= 50 ? game.home : game.away;
    const leaderPct = fmtPercent(last.home >= 50 ? last.home : 100 - last.home, 0, i18n.language, true);
    const keyPlays = winProb.key
        .map((i, index) => {
            const at = plays.findIndex((play) => play.i === i);
            const atBat = game.atBats.find((entry) => entry.i === i);
            if (at < 0 || !atBat) return null;
            const play = plays[at];
            const team = play.wpa > 0 ? game.home : game.away;
            const value = fmtSwing(Math.round(Math.abs(play.wpa) * 10) / 10, i18n.language);
            const name = names.label(atBat.batter.id, atBat.batter.name);
            return {
                i,
                badge: String(index + 1),
                team,
                value,
                name,
                aria: t('pro.jugadas.chart.marker', { event: eventName(atBat, i18n.language), name, inning: ordinal(atBat.inning, i18n.language), value, team: team.abbrev }),
                x: at + 1,
                top: 100 - play.home
            };
        })
        .filter((entry): entry is NonNullable<typeof entry> => !!entry);
    const markers: WinProbMarker[] = keyPlays.map((entry) => ({ x: entry.x, top: entry.top, badge: entry.badge, name: entry.aria, onSelect: () => onSelect(entry.i) }));
    const aside = t(game.state === 'final' ? 'pro.jugadas.chart.final' : 'pro.jugadas.chart.now', { team: leader.abbrev, value: leaderPct });

    return (
        <ProSection
            title={t('pro.jugadas.chart.title')}
            // En pantallas angostas («final · LIC 100 %» le quitaría espacio al título) va debajo, sobre la gráfica
            aside={<span className="hidden min-[360px]:inline">{aside}</span>}
            bodyClassName="p-4 pb-3"
        >
            <p className="-mt-2 mb-1 text-right text-[11px] font-semibold text-muted min-[360px]:hidden">{aside}</p>
            <WinProbChart
                points={points}
                topTeam={game.away}
                bottomTeam={game.home}
                label={t('pro.jugadas.chart.aria', { away: game.away.abbrev, home: game.home.abbrev })}
                xDomain={[0, Math.max(points.length - 1, 1)]}
                xTicks={ticks}
                markers={markers}
                live={game.state === 'live'}
                height={140}
            />
            {keyPlays.length > 0 && (
                <ChipRow label={t('pro.jugadas.chart.keyPlays')} className="mt-2">
                    {keyPlays.map((entry) => (
                        <button
                            key={entry.i}
                            type="button"
                            onClick={() => onSelect(entry.i)}
                            aria-label={entry.aria}
                            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-raised pl-1.5 pr-3 text-[13px] font-bold"
                        >
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink text-[11px] font-extrabold text-bg">{entry.badge}</span>
                            {entry.name}
                            <span className="font-condensed tabular-nums" style={{ color: teamText(entry.team.color) }}>
                                {entry.team.abbrev} {entry.value}
                            </span>
                        </button>
                    ))}
                </ChipRow>
            )}
        </ProSection>
    );
};

// Hoja «Jugadas y box score» (vista Jugadas): toda la jugada a jugada en orden, agrupada por media entrada,
// con la probabilidad de ganar arriba y el filtro Todas · Anotadoras · Clave.
export const PlaysSheet: React.FC<PlaysSheetProps> = ({ game, pro, winProb, halves, names }) => {
    const { t } = useTranslation();
    const motion = useMotion();
    const [filter, setFilter] = useState<PlayFilter>('all');
    // Abiertas por defecto, menos las 1-2-3 (no traen nada); el usuario las abre o cierra
    const [toggled, setToggled] = useState<Record<string, boolean>>({});
    const [openPlays, setOpenPlays] = useState<Set<number>>(() => new Set());
    const counts = filterCounts(halves);
    const shown = useMemo(() => filterHalves(halves, filter), [halves, filter]);
    const pitches = halves.reduce((total, half) => total + half.pitches, 0);
    const isOpen = (half: HalfInning) => toggled[half.key] ?? (filter !== 'all' || half.current || !half.oneTwoThree);

    const togglePlay = (i: number) =>
        setOpenPlays((current) => {
            const next = new Set(current);
            if (next.has(i)) next.delete(i);
            else next.add(i);
            return next;
        });

    // Desde la gráfica: se abre su media entrada y la jugada, y se lleva a la vista
    const goTo = (i: number) => {
        const half = halves.find((entry) => entry.plays.some((item) => item.atBat.i === i));
        if (filter !== 'all' && !shown.some((entry) => entry.plays.some((item) => item.atBat.i === i))) setFilter('all');
        if (half) setToggled((current) => ({ ...current, [half.key]: true }));
        setOpenPlays((current) => new Set(current).add(i));
        window.setTimeout(() => {
            const node = document.getElementById(`${ID}-play-${i}`);
            node?.scrollIntoView({ block: 'center', behavior: motion.animate ? 'smooth' : 'auto' });
            node?.querySelector('button')?.focus({ preventScroll: true });
        }, motion.animate ? MOTION_MS.flip : 0);
    };

    const options: { value: PlayFilter; count: number }[] = [
        { value: 'all', count: counts.all },
        { value: 'scoring', count: counts.scoring },
        { value: 'key', count: counts.key }
    ];

    return (
        <div className="space-y-3 pb-2">
            <ModuleHeader title={t('pro.jugadas.title')} aside={totalsText(t, counts.all, pitches)} className="pt-1" />
            {winProb && winProb.plays.length > 0 && <WinProbBlock game={game} winProb={winProb} names={names} onSelect={goTo} />}

            <ChipRow label={t('pro.jugadas.filter.label')}>
                {options.map((option) => (
                    <ChipButton key={option.value} active={filter === option.value} onClick={() => setFilter(option.value)} disabled={option.value === 'key' && option.count === 0}>
                        {t(`pro.jugadas.filter.${option.value}`)}
                        <span className="font-condensed text-sm font-semibold tabular-nums opacity-80">{option.count}</span>
                    </ChipButton>
                ))}
            </ChipRow>
            {winProb && winProb.plays.length > 0 && (
                <p className="-mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-muted">
                    <span className="inline-flex items-center gap-1.5">
                        <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: game.away.color }} />
                        <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: game.home.color }} />
                        {t('pro.jugadas.legend.wpa')}
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <Gauge className="h-3 w-3 text-[rgb(var(--pro-warn))]" aria-hidden="true" />
                        {t('pro.jugadas.legend.pressure')}
                    </span>
                </p>
            )}

            <div key={filter} className={`flex flex-col gap-2.5 ${motion.animate ? 'pro-anim-fade' : ''}`} style={motionStyle(motion, MOTION_MS.tab)}>
                {shown.length === 0 ? (
                    <p className="rounded-card bg-surface px-4 py-8 text-center text-sm text-muted">{t(filter === 'scoring' ? 'pro.jugadas.empty.scoring' : filter === 'key' ? 'pro.jugadas.empty.key' : 'pro.jugadas.empty.all')}</p>
                ) : (
                    shown.map((half) => (
                        <HalfBlock
                            key={half.key}
                            half={half}
                            game={game}
                            pro={pro}
                            names={names}
                            open={isOpen(half)}
                            onToggle={() => setToggled((current) => ({ ...current, [half.key]: !isOpen(half) }))}
                            openPlays={openPlays}
                            onTogglePlay={togglePlay}
                            idPrefix={ID}
                            withEvents={filter === 'all'}
                        />
                    ))
                )}
            </div>

            {game.state === 'final' && counts.all > 0 && (
                <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-2xl bg-surface px-4 py-3.5 text-center shadow-card">
                    <span className="text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">{t('pro.jugadas.end', { count: counts.all })}</span>
                    <span className="font-condensed text-xl font-extrabold tabular-nums">
                        {game.away.abbrev} {game.away.runs} – {game.home.runs} {game.home.abbrev}
                    </span>
                </p>
            )}
        </div>
    );
};
