import React from 'react';
import { useTranslation } from 'react-i18next';
import type { AtBat, GameDetail } from '../../../../types';
import type { GamePro, WinProb } from '../../../../lib/pro/juego';
import { eventName, pitchTypeColor, pitchTypeName } from '../../../../lib/baseball';
import {
    bestStrikeout,
    bigInning,
    countBeforeLast,
    cumulativeRuns,
    halfInning,
    inningLabel,
    keySwings,
    leadStory,
    maxLeverage,
    ordinal,
    pitchSpot,
    scoreBefore,
    type Side,
    type SwingPlay
} from '../../../../lib/pro/previa-final';
import { StrikeZone } from '../../../game/StrikeZone';
import { uniformColors } from '../../../game/BatterFigure';
import { DrawPath, fmtSigned, linePath, stepPath, linearScale, useInView } from '../../kit';
import { contextText, headlineOf, joinNames, resultText } from './text';

// Diapositivas de la historia PRO del final. Cada una sale solo si su dato existe:
// la jugada que lo cambió todo (mayor |WPA| de MLB), el mejor pitcheo (el ponche que más ayudó), el batazo más duro
// (con su trayectoria desde home), la entrada grande y «así fue el juego» (marcador por entrada).

export interface StoryTheme {
    /** Color del ganador (fondo de la historia) */
    bg: string;
    /** Texto sobre el color del ganador */
    ink: string;
    /** Relleno suave de tiles y chips sobre ese color */
    soft: string;
    /** Color de lo destacado (oro si contrasta; si no, el texto) */
    accent: string;
}

export interface StorySlide {
    id: string;
    pill: string;
    content: React.ReactNode;
}

const Pill: React.FC<{ children: React.ReactNode; theme: StoryTheme }> = ({ children, theme }) => (
    <span className="self-start rounded-full px-3 py-1.5 text-xs font-extrabold" style={{ background: theme.soft }}>
        {children}
    </span>
);

const Tiles: React.FC<{ items: { value: React.ReactNode; label: string }[]; theme: StoryTheme }> = ({ items, theme }) => (
    <div className="grid grid-cols-3 gap-2">
        {items.map((item) => (
            <div key={item.label} className="flex min-w-0 flex-col gap-0.5 rounded-[14px] px-2 py-2 min-[360px]:px-2.5" style={{ background: theme.soft }}>
                <span className="truncate font-condensed text-[clamp(16px,5.4vw,22px)] font-bold leading-none tabular-nums">{item.value}</span>
                <span className="text-[10px] font-extrabold uppercase leading-tight tracking-[0.8px] opacity-90">{item.label}</span>
            </div>
        ))}
    </div>
);

const Title: React.FC<{ children: React.ReactNode }> = ({ children }) => <h3 className="text-[clamp(24px,7.5vw,30px)] font-black leading-[1.04] tracking-[-0.5px]">{children}</h3>;
const Lead: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="text-sm font-semibold leading-snug">{children}</p>;

// ---------------------------------------------------------------- 1. La jugada que lo cambió todo

const TeamLine: React.FC<{ winProb: WinProb; swing: SwingPlay; theme: StoryTheme; label: string }> = ({ winProb, swing, theme, label }) => {
    const [ref, seen] = useInView<SVGSVGElement>();
    const plays = winProb.plays;
    const x = linearScale([0, Math.max(1, plays.length - 1)], [2, 298]);
    const y = linearScale([0, 100], [60, 4]);
    const value = (home: number) => (swing.side === 'home' ? home : 100 - home);
    const points = plays.map((play, index) => [x(index), y(value(play.home))] as [number, number]);
    const at = plays.findIndex((play) => play.i === swing.play.i);
    const end = points[at];
    const start = points[at - 1] ?? [x(0), y(swing.before)];
    return (
        <svg ref={ref} role="img" aria-label={label} viewBox="0 0 300 64" preserveAspectRatio="none" className="block h-16 w-full overflow-visible">
            <line x1={0} x2={300} y1={32} y2={32} stroke={theme.ink} strokeOpacity={0.45} strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
            <DrawPath d={linePath(points)} seen={seen} fill="none" stroke={theme.ink} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {end && (
                <>
                    <line x1={start[0]} y1={start[1]} x2={end[0]} y2={end[1]} stroke={theme.accent} strokeWidth={5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    <circle cx={end[0]} cy={end[1]} r={4} fill={theme.accent} stroke={theme.ink} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                </>
            )}
        </svg>
    );
};

const turningSlide = (game: GameDetail, pro: GamePro | undefined, winProb: WinProb, swing: SwingPlay, theme: StoryTheme, t: TFn, lang: string): StorySlide => {
    const atBat = swing.atBat;
    const team = game[swing.side].abbrev;
    const last = atBat.pitches[atBat.pitches.length - 1];
    const hit = last?.hit;
    const result = resultText(game, pro, atBat, t);
    const top = maxLeverage(winProb);
    const tiles = [
        last?.mph ? { value: last.mph.toFixed(1), label: t('pro.final.story.pitchMph', { type: pitchTypeName(last, lang) }) } : null,
        { value: countBeforeLast(atBat), label: t('pro.final.story.count') },
        hit?.ev ? { value: hit.ev.toFixed(1), label: t('pro.final.story.exitMph') } : hit?.dist ? { value: `${hit.dist}`, label: t('pro.final.story.feet') } : null
    ].filter(Boolean) as { value: string; label: string }[];
    return {
        id: 'turning',
        pill: t('pro.final.story.turning'),
        content: (
            <>
                <Pill theme={theme}>{t('pro.final.story.turning')}</Pill>
                <Title>{headlineOf(atBat, t, lang)}</Title>
                <Lead>{[contextText(game, pro, atBat, t, lang), result].filter(Boolean).join(' · ')}</Lead>
                <div className="flex flex-col gap-1">
                    <span className="whitespace-nowrap font-condensed text-[clamp(48px,15vw,64px)] font-extrabold leading-[0.88] tabular-nums" style={{ color: theme.accent }}>
                        {`${fmtSigned(swing.gain, 1)} %`}
                    </span>
                    <span className="text-[13px] font-bold">
                        {t('pro.final.story.probOf', { team })} <span className="whitespace-nowrap font-condensed text-[17px] tabular-nums">{`${swing.before.toFixed(1)} % → ${swing.after.toFixed(1)} %`}</span>
                    </span>
                </div>
                <div className="rounded-2xl px-3 pb-2 pt-2.5" style={{ background: theme.soft }}>
                    <div className="mb-1 flex justify-between gap-2 text-[10px] font-extrabold uppercase tracking-[0.8px]">
                        <span>{t('pro.final.story.allGame', { team })}</span>
                        {swing.play.li !== null && (
                            <span className="normal-case tracking-normal" style={{ color: theme.accent }}>
                                {t(swing.play.li >= top ? 'pro.final.story.pressureTop' : 'pro.final.story.pressure', { value: swing.play.li.toFixed(2) })}
                            </span>
                        )}
                    </div>
                    <TeamLine winProb={winProb} swing={swing} theme={theme} label={t('pro.final.story.lineAria', { team, batter: atBat.batter.name })} />
                </div>
                {tiles.length > 0 && <Tiles items={tiles} theme={theme} />}
            </>
        )
    };
};

// ---------------------------------------------------------------- 2. Mejor pitcheo

const pitchSlide = (game: GameDetail, best: NonNullable<ReturnType<typeof bestStrikeout>>, theme: StoryTheme, t: TFn, lang: string): StorySlide => {
    const atBat = best.atBat;
    const last = atBat.pitches[atBat.pitches.length - 1];
    const spot = last ? pitchSpot(last, atBat.batter.side) : null;
    const called = last?.code === 'C';
    const types = [...new Set(atBat.pitches.map((pitch) => pitch.type).filter(Boolean))] as string[];
    const pitcherSide: Side = atBat.top ? 'home' : 'away';
    const ks = game.box[pitcherSide].pitchers.find((line) => line.id === atBat.pitcher.id)?.k ?? null;
    return {
        id: 'pitch',
        pill: t('pro.final.story.bestPitch'),
        content: (
            <>
                <Pill theme={theme}>{t('pro.final.story.bestPitch')}</Pill>
                <Title>{t('pro.final.story.pitchOf', { pitch: last ? pitchTypeName(last, lang) : t('pro.final.play.pitch'), pitcher: atBat.pitcher.name })}</Title>
                <Lead>{`${inningLabel(atBat.inning, atBat.top, lang)} · ${t(called ? 'pro.final.story.kCalled' : 'pro.final.story.kSwinging', { batter: atBat.batter.name })}`}</Lead>
                <div className="flex items-center gap-3.5 rounded-2xl p-3" style={{ background: theme.soft }}>
                    <div className="light-scope w-[118px] shrink-0 rounded-2xl bg-white/90 p-1.5 text-[#14151a]">
                        <StrikeZone pitches={atBat.pitches} batterSide={atBat.batter.side} uniform={uniformColors(game[atBat.top ? 'away' : 'home'], !atBat.top)} showLegend={false} />
                    </div>
                    <div className="flex min-w-0 flex-col gap-2">
                        {last?.mph && (
                            <span>
                                <span className="font-condensed text-[44px] font-extrabold leading-[0.9] tabular-nums">{last.mph.toFixed(1)}</span>
                                <span className="text-[13px] font-bold"> mph</span>
                            </span>
                        )}
                        <p className="text-[13px] font-semibold leading-snug">
                            {[last?.spin ? `${last.spin} rpm` : null, t('pro.final.story.countAt', { value: countBeforeLast(atBat) })].filter(Boolean).join(' · ')}
                            {spot && (
                                <>
                                    <br />
                                    {t(`pro.final.story.spot.${spot.inZone ? 'in' : 'out'}`, { height: t(`pro.final.story.height.${spot.height}`), side: t(`pro.final.story.side.${spot.side}`) })}
                                </>
                            )}
                        </p>
                        {types.length > 0 && (
                            <div className="flex flex-wrap gap-x-2.5 gap-y-1">
                                {types.map((type) => (
                                    <span key={type} className="inline-flex items-center gap-1.5 text-[11px] font-bold">
                                        <span className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10" style={{ background: pitchTypeColor(type) }} />
                                        {pitchTypeName({ type, typeDesc: null }, lang)}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
                <Tiles
                    theme={theme}
                    items={[
                        { value: `${fmtSigned(best.gain, 1)} %`, label: t('pro.final.story.probGain') },
                        { value: atBat.pitches.length, label: t('pro.final.story.pitches') },
                        ...(ks !== null ? [{ value: `${ks} K`, label: t('pro.final.story.ksGame') }] : [])
                    ]}
                />
            </>
        )
    };
};

// ---------------------------------------------------------------- 3. Batazo más duro

const HOME_X = 125.42;
const HOME_Y = 198.27;
const POLE = 92;
const FIELD_NAMES: Record<number, string> = { 1: 'P', 2: 'C', 3: '1B', 4: '2B', 5: '3B', 6: 'SS', 7: 'LF', 8: 'CF', 9: 'RF' };

const HitPath: React.FC<{ x: number; y: number; la: number | null; theme: StoryTheme; label: string; tag: string }> = ({ x, y, la, theme, label, tag }) => {
    const [ref, seen] = useInView<SVGSVGElement>();
    const dx = x - HOME_X;
    const dy = y - HOME_Y;
    // Rodado: recto por el suelo; elevado o línea: arco más alto mientras mayor el ángulo
    const lift = la !== null && la > 8 ? Math.min(70, la * 1.6) : 0;
    const path = lift ? `M0 0 Q${dx / 2} ${dy / 2 - lift} ${dx} ${dy}` : `M0 0 L${dx} ${dy}`;
    return (
        <svg ref={ref} role="img" aria-label={label} viewBox="-112 -182 224 198" className="mx-auto block h-auto w-full max-w-[270px] overflow-visible">
            <path d={`M0 0 L${-POLE} ${-POLE} Q0 -228 ${POLE} ${-POLE} Z`} fill={theme.ink} fillOpacity={0.08} stroke={theme.ink} strokeOpacity={0.55} strokeWidth={1.2} />
            <path d="M0 0 L-38 -38 Q0 -84 38 -38 Z" fill={theme.ink} fillOpacity={0.06} stroke={theme.ink} strokeOpacity={0.4} strokeWidth={1} />
            <path d="M0 -5 L-21 -26 L0 -47 L21 -26 Z" fill="none" stroke={theme.ink} strokeOpacity={0.55} strokeDasharray="2 3" />
            <path d={path} fill="none" stroke={theme.accent} strokeOpacity={0.35} strokeWidth={9} strokeLinecap="round" />
            <DrawPath d={path} seen={seen} fill="none" stroke={theme.accent} strokeWidth={3.5} strokeLinecap="round" />
            <circle cx={dx} cy={dy} r={6} fill={theme.accent} stroke={theme.ink} strokeWidth={2} />
            <text x={dx + (dx > 0 ? -10 : 10)} y={dy - 12} textAnchor={dx > 0 ? 'end' : 'start'} fontSize={11} fontWeight={800} fill={theme.ink}>
                {tag}
            </text>
            <circle cx={0} cy={0} r={3} fill={theme.ink} />
        </svg>
    );
};

const hardestSlide = (game: GameDetail, pro: GamePro, theme: StoryTheme, t: TFn, lang: string): StorySlide | null => {
    const record = pro.records.hardest;
    if (!record) return null;
    const atBat = game.atBats.find((item) => item.i === record.i);
    const hit = atBat?.pitches.find((pitch) => pitch.hit)?.hit;
    if (!atBat || !hit) return null;
    const play = pro.plays.find((item) => item.i === atBat.i);
    const trajectory = hit.traj ? t(`pro.final.story.traj.${hit.traj}`, { defaultValue: '' }) : '';
    const where = play?.loc ? t(`pro.final.story.to.${FIELD_NAMES[play.loc]}`, { defaultValue: '' }) : '';
    const result = resultText(game, pro, atBat, t);
    const tag = [trajectory, `${record.ev.toFixed(1)} mph`].filter(Boolean).join(' · ');
    const position = hit.x !== null && hit.x !== undefined && hit.y !== null && hit.y !== undefined ? { x: hit.x, y: hit.y } : null;
    return {
        id: 'hardest',
        pill: t('pro.final.story.hardest'),
        content: (
            <>
                <Pill theme={theme}>{t('pro.final.story.hardest')}</Pill>
                <Title>{t('pro.final.story.hardestTitle', { ev: record.ev.toFixed(1), batter: atBat.batter.name })}</Title>
                <Lead>{[inningLabel(atBat.inning, atBat.top, lang), [trajectory, where].filter(Boolean).join(' ') || eventName(atBat, lang), result].filter(Boolean).join(' · ')}</Lead>
                {position && (
                    <div className="rounded-2xl px-3 py-2" style={{ background: theme.soft }}>
                        <HitPath x={position.x} y={position.y} la={record.la} theme={theme} tag={tag} label={t('pro.final.story.hitAria', { batter: atBat.batter.name, event: eventName(atBat, lang), ev: record.ev.toFixed(1), la: record.la ?? '—' })} />
                    </div>
                )}
                <Tiles
                    theme={theme}
                    items={[
                        ...(record.la !== null ? [{ value: `${fmtSigned(record.la)}°`, label: t('pro.final.story.angle') }] : []),
                        ...(record.dist !== null ? [{ value: `${record.dist}`, label: t('pro.final.story.feet') }] : []),
                        { value: eventName(atBat, lang), label: t('pro.final.story.result') }
                    ]}
                />
            </>
        )
    };
};

// ---------------------------------------------------------------- 4. La entrada grande

const bigInningSlide = (game: GameDetail, pro: GamePro | undefined, theme: StoryTheme, t: TFn, lang: string): StorySlide | null => {
    const big = bigInning(pro?.linescore, game.linescore);
    if (!big || big.runs < 2) return null;
    const turns = halfInning(game.atBats, big.inning, big.side);
    if (!turns.length) return null;
    const other: Side = big.side === 'away' ? 'home' : 'away';
    const before = scoreBefore(game.atBats, turns[0].i);
    const after = turns[turns.length - 1];
    const pitchers = [...new Set(turns.map((atBat) => atBat.pitcher.name))];
    const team = game[big.side].abbrev;
    const score = (atBat: Pick<AtBat, 'away' | 'home'>) => `${atBat[big.side] ?? 0}-${atBat[other] ?? 0}`;
    return {
        id: 'inning',
        pill: t('pro.final.story.bigInning'),
        content: (
            <>
                <Pill theme={theme}>{t('pro.final.story.bigInning')}</Pill>
                <Title>
                    {big.hits !== null
                        ? t('pro.final.story.bigTitle', { runs: big.runs, hits: big.hits, inning: ordinal(big.inning, lang, 'f') })
                        : t('pro.final.story.bigTitleRuns', { runs: big.runs, inning: ordinal(big.inning, lang, 'f') })}
                </Title>
                <Lead>{`${t('pro.final.story.against', { names: joinNames(pitchers, t) })} · ${t('pro.final.story.fromTo', { team, from: score(before), to: score(after) })}`}</Lead>
                <ol className="flex flex-col gap-0.5 rounded-2xl px-3 py-2.5" style={{ background: theme.soft }}>
                    {turns.slice(0, 11).map((atBat, index) => {
                        const good = ['single', 'double', 'triple', 'home_run', 'walk', 'intent_walk', 'hit_by_pitch'].includes(atBat.event ?? '') || atBat.rbi > 0;
                        return (
                            <li key={atBat.i} className="grid h-6 grid-cols-[18px_minmax(0,1fr)_auto_40px] items-center gap-2 text-[13px] font-semibold">
                                <span className="font-condensed text-sm font-bold tabular-nums opacity-90">{index + 1}</span>
                                <span className="truncate">{atBat.batter.name}</span>
                                <span
                                    className="whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-extrabold"
                                    style={good ? { background: theme.ink, color: theme.bg } : { background: theme.soft }}
                                >
                                    {eventName(atBat, lang)}
                                    {atBat.rbi > 0 && ` · ${t('pro.final.story.rbi', { count: atBat.rbi })}`}
                                </span>
                                <span className="text-right font-condensed text-[15px] font-bold tabular-nums">{score(atBat)}</span>
                            </li>
                        );
                    })}
                </ol>
            </>
        )
    };
};

// ---------------------------------------------------------------- 5. Así fue el juego

const ScoreSteps: React.FC<{ game: GameDetail; theme: StoryTheme; winner: Side; label: string }> = ({ game, theme, winner, label }) => {
    const [ref, seen] = useInView<SVGSVGElement>();
    const innings = Math.max(game.scheduledInnings || 9, game.linescore.length);
    const away = cumulativeRuns(game.linescore, 'away');
    const home = cumulativeRuns(game.linescore, 'home');
    const top = Math.max(1, ...away, ...home);
    const x = linearScale([0, innings], [0, 272]);
    const y = linearScale([0, top], [158, 12]);
    const ticks = [0, Math.round(top / 2), top].filter((value, index, list) => list.indexOf(value) === index);
    const loser: Side = winner === 'away' ? 'home' : 'away';
    const values = { away, home };
    return (
        <svg ref={ref} role="img" aria-label={label} viewBox="0 0 300 188" className="block h-auto w-full overflow-visible">
            {ticks.map((tick) => (
                <g key={tick}>
                    <line x1={0} x2={274} y1={y(tick)} y2={y(tick)} stroke={theme.ink} strokeOpacity={0.18} />
                    <text x={300} y={y(tick) + 4} textAnchor="end" fontSize={11} fontWeight={700} fill={theme.ink}>
                        {tick}
                    </text>
                </g>
            ))}
            <DrawPath d={stepPath(values[loser], x, y)} seen={seen} fill="none" stroke={theme.ink} strokeOpacity={0.55} strokeWidth={3} strokeLinejoin="round" />
            <DrawPath d={stepPath(values[winner], x, y)} seen={seen} index={1} fill="none" stroke={theme.ink} strokeWidth={3.5} strokeLinejoin="round" />
            {Array.from({ length: innings }, (_, index) => (
                <text key={index} x={x(index + 0.5)} y={184} textAnchor="middle" fontSize={11} fontWeight={700} fill={theme.ink}>
                    {index + 1}
                </text>
            ))}
        </svg>
    );
};

const summarySlide = (game: GameDetail, theme: StoryTheme, t: TFn, lang: string): StorySlide => {
    const winner: Side = game.home.isWinner ? 'home' : 'away';
    const loser: Side = winner === 'away' ? 'home' : 'away';
    const story = leadStory(game.atBats, winner, game.scheduledInnings || 9);
    const team = game[winner].abbrev;
    const title = story ? t(`pro.final.story.lead.${story.kind}`, { team, inning: ordinal(story.inning, lang, 'f') }) : t('pro.final.story.won', { team });
    const loserInnings = game.linescore.filter((inning) => (inning[loser] ?? 0) > 0).map((inning) => ordinal(inning.n, lang, 'f'));
    const sub = `${t('pro.final.story.runsHits', { runs: game[winner].runs, hits: game[winner].hits })}; ${
        loserInnings.length ? t('pro.final.story.loserScored', { team: game[loser].abbrev, innings: joinNames(loserInnings, t) }) : t('pro.final.story.shutout', { team: game[loser].abbrev })
    }`;
    const away = cumulativeRuns(game.linescore, 'away');
    const home = cumulativeRuns(game.linescore, 'home');
    return {
        id: 'summary',
        pill: t('pro.final.story.summary'),
        content: (
            <>
                <Pill theme={theme}>{t('pro.final.story.summary')}</Pill>
                <Title>{title}</Title>
                <Lead>{sub}</Lead>
                <div className="rounded-2xl px-3 pb-1.5 pt-3" style={{ background: theme.soft }}>
                    <ScoreSteps game={game} theme={theme} winner={winner} label={t('pro.final.story.stepsAria', { away: game.away.abbrev, awayList: away.join(', '), home: game.home.abbrev, homeList: home.join(', ') })} />
                    <div className="mt-0.5 flex gap-3.5 text-xs font-bold">
                        <span className="inline-flex items-center gap-1.5">
                            <span className="h-[3px] w-3.5 rounded-sm" style={{ background: theme.ink }} />
                            {`${game[winner].abbrev} ${game[winner].runs}`}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <span className="h-[3px] w-3.5 rounded-sm opacity-55" style={{ background: theme.ink }} />
                            {`${game[loser].abbrev} ${game[loser].runs}`}
                        </span>
                    </div>
                </div>
            </>
        )
    };
};

type TFn = ReturnType<typeof useTranslation>['t'];

/** Las diapositivas que hay datos para armar, en orden */
export const buildSlides = (game: GameDetail, pro: GamePro | undefined, winProb: WinProb | undefined, theme: StoryTheme, t: TFn, lang: string): StorySlide[] => {
    const slides: (StorySlide | null)[] = [];
    const swing = keySwings(winProb, game.atBats)[0];
    if (winProb && swing) slides.push(turningSlide(game, pro, winProb, swing, theme, t, lang));
    const best = bestStrikeout(winProb, game.atBats);
    if (best) slides.push(pitchSlide(game, best, theme, t, lang));
    if (pro) slides.push(hardestSlide(game, pro, theme, t, lang));
    slides.push(bigInningSlide(game, pro, theme, t, lang));
    if (game.linescore.length) slides.push(summarySlide(game, theme, t, lang));
    return slides.filter((slide): slide is StorySlide => slide !== null);
};
