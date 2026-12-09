import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Info, Lock, X } from 'lucide-react';
import { TeamLogo } from '../../ui/TeamLogo';
import { GrowBar, ModuleHeader, ProNote, useInView, withAlpha } from '../kit';
import { formatTime } from '../../../lib/format';
import { gameStarted, isPostponedGame, pickResult, rulesOf, setPick, type DayEntry, type FantasyDay, type FantasyGame } from '../../../lib/fantasy';
import { formCompare, type TeamForm } from '../../../lib/pro/fantasy';
import type { FantasyDayStats } from '../../../types/pro-liga';
import { HelpButton } from '../../fantasy/fantasyUi';
import { Confetti, Num, fmtSignedPts, type T } from './bits';

interface PicksProps {
    day: FantasyDay;
    entry: DayEntry;
    /** El día anterior con lo que pronosticaste (resultados) */
    prevDay?: FantasyDay;
    prevEntry?: DayEntry;
    prevName?: string;
    forms: Map<number, TeamForm>;
    stats: FantasyDayStats | undefined;
    now: number;
}

const recordText = (form: TeamForm | undefined) => (form ? `${form.wins}-${form.losses}` : '—');
const last10Text = (form: TeamForm | undefined) => (form?.last10 ? `${form.last10.wins}-${form.last10.losses}` : '—');
const streakText = (form: TeamForm | undefined, t: T) => (form?.streak ? `${form.streak.won ? t('pro.fantasy.picks.w') : t('pro.fantasy.picks.l')}${form.streak.n}` : '—');
const diffText = (form: TeamForm | undefined) => (form?.runDiff === null || form?.runDiff === undefined ? '—' : fmtSignedPts(form.runDiff));

// Pronósticos PRO: cómo te fue ayer (con confeti en los aciertos) y cada juego cara a cara con récord, últimos 10,
// racha y diferencia de carreras; el % de los fanáticos solo cuando el juego ya empezó (antes no se muestra).
export const Picks: React.FC<PicksProps> = ({ day, entry, prevDay, prevEntry, prevName, forms, stats, now }) => {
    const { t } = useTranslation();
    const prevGames = prevDay && prevEntry ? prevDay.games.filter((game) => prevEntry.picks[game.gamePk]) : [];
    const prevWins = prevGames.filter((game) => pickResult(game, prevEntry!) === 'win').length;
    const prevDone = prevGames.filter((game) => game.state === 'final').length;
    const noProbables = day.games.every((game) => !game.away.probable && !game.home.probable);

    return (
        <section aria-labelledby="fantasy-pro-picks" className="flex flex-col gap-3">
            <ModuleHeader
                id="fantasy-pro-picks"
                title={
                    <span className="inline-flex items-center gap-1">
                        {t('fantasy.picks')}
                        <HelpButton topic="picks" />
                    </span>
                }
                aside={t('pro.fantasy.picks.perHit', { pts: rulesOf(day).picks })}
            />
            {prevGames.length > 0 && prevDone > 0 && (
                <div className="flex flex-col gap-2.5 rounded-2xl bg-surface p-3 shadow-card">
                    <p className="text-xs font-bold">
                        {t('pro.fantasy.picks.yesterday', { won: prevWins, count: prevDone })} · <span className="text-[rgb(var(--pro-up))]">+{prevWins * rulesOf(prevDay).picks}</span>{' '}
                        <span className="font-medium text-muted">· {t('pro.fantasy.picks.yesterdayOf', { day: prevName })}</span>
                    </p>
                    <ul className="grid grid-cols-3 gap-2">
                        {prevGames.map((game) => (
                            <PastPick key={game.gamePk} game={game} pick={prevEntry!.picks[game.gamePk]} result={pickResult(game, prevEntry!)} />
                        ))}
                    </ul>
                </div>
            )}
            {noProbables && day.games.length > 0 ? (
                <p className="flex items-center gap-2 text-xs text-muted">
                    <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {t('pro.fantasy.picks.noProbables', { count: day.games.length })}
                </p>
            ) : null}
            {day.games.map((game) => (
                <GameCard key={game.gamePk} day={day} game={game} entry={entry} forms={forms} stats={stats} now={now} />
            ))}
            {!day.games.length && <ProNote tone="neutral">{t('fantasy.noGames')}</ProNote>}
        </section>
    );
};

const PastPick: React.FC<{ game: FantasyGame; pick: number; result: ReturnType<typeof pickResult> }> = ({ game, pick, result }) => {
    const { t } = useTranslation();
    const [ref, seen] = useInView<HTMLLIElement>();
    const side = game.away.id === pick ? game.away : game.home;
    const rival = game.away.id === pick ? game.home : game.away;
    const win = result === 'win';
    const score = `${side.score ?? 0}-${rival.score ?? 0}`;
    return (
        <li
            ref={ref}
            className="relative flex flex-col items-center gap-1 rounded-2xl px-1.5 pb-2.5 pt-3"
            style={win ? { background: withAlpha(side.color, 0.16), boxShadow: `inset 0 0 0 1.5px ${side.color}` } : { background: 'rgb(var(--raised))' }}
        >
            <TeamLogo team={side} size={30} />
            <span className="text-[13px] font-extrabold">{side.abbrev}</span>
            <span className="whitespace-nowrap text-[11px] text-muted">
                {result === 'pending' ? t('pro.fantasy.picks.pending') : win ? t('pro.fantasy.picks.won') : t('pro.fantasy.picks.lost')} {result !== 'pending' && <Num className="text-[13px] text-ink">{score}</Num>}
            </span>
            {result !== 'pending' && result !== null && (
                <span className="absolute right-1.5 top-1.5 h-[22px] w-[22px]">
                    {win && <Confetti color={side.color} seen={seen} />}
                    <span
                        role="img"
                        aria-label={win ? t('pro.fantasy.picks.hit', { team: side.abbrev, rival: rival.abbrev }) : t('pro.fantasy.picks.miss', { team: side.abbrev, rival: rival.abbrev })}
                        className={`relative flex h-[22px] w-[22px] items-center justify-center rounded-full text-[#0b0c10] ${win ? 'bg-[rgb(52_199_120)]' : 'bg-[rgb(255_90_95)]'}`}
                    >
                        {win ? <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" /> : <X className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />}
                    </span>
                </span>
            )}
        </li>
    );
};

const FormRow: React.FC<{ label: string; away: string; home: string; best: 'away' | 'home' | null; awayColor: string; homeColor: string }> = ({ label, away, home, best, awayColor, homeColor }) => {
    const cell = (text: string, side: 'away' | 'home', color: string) => (
        <span className={`flex ${side === 'away' ? 'justify-start' : 'justify-end'}`}>
            {best === side ? (
                <span className="inline-flex h-6 items-center rounded-full px-2 font-condensed text-[17px] font-extrabold tabular-nums" style={{ background: withAlpha(color, 0.18), color: 'rgb(var(--ink))', boxShadow: `inset 0 0 0 1px ${withAlpha(color, 0.6)}` }}>
                    {text}
                </span>
            ) : (
                <span className="px-2 font-condensed text-[17px] font-bold tabular-nums">{text}</span>
            )}
        </span>
    );
    return (
        <div role="row" className="grid h-7 grid-cols-[minmax(0,1fr)_72px_minmax(0,1fr)] items-center">
            <span role="cell">{cell(away, 'away', awayColor)}</span>
            <span role="rowheader" className="text-center text-[10px] font-extrabold uppercase tracking-[1px] text-muted">
                {label}
            </span>
            <span role="cell">{cell(home, 'home', homeColor)}</span>
        </div>
    );
};

const GameCard: React.FC<{ day: FantasyDay; game: FantasyGame; entry: DayEntry; forms: Map<number, TeamForm>; stats: FantasyDayStats | undefined; now: number }> = ({ day, game, entry, forms, stats, now }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const [ref, seen] = useInView<HTMLElement>();
    const pick = entry.picks[game.gamePk];
    const points = rulesOf(day).picks;
    // El pospuesto no se juega: no se puede pronosticar
    const postponed = isPostponedGame(game);
    const locked = gameStarted(game, now) || postponed;
    const result = pickResult(game, entry);
    const away = forms.get(game.away.id);
    const home = forms.get(game.home.id);
    const best = formCompare(away, home);
    const fans = stats?.games.find((item) => item.gamePk === game.gamePk);
    const awayPct = fans?.picks?.[game.away.id]?.pct ?? null;
    const homePct = fans?.picks?.[game.home.id]?.pct ?? null;
    const picked = pick === game.away.id ? game.away : pick === game.home.id ? game.home : null;
    const status = postponed
        ? t('fantasyHelp.status.postponed')
        : game.state === 'final'
          ? t('fantasy.final')
          : game.state === 'live'
            ? t('fantasy.liveNow')
            : picked
              ? t('pro.fantasy.picks.yourPick', { team: picked.abbrev })
              : locked
                ? t('fantasy.noPick')
                : t('pro.fantasy.picks.tap');
    const hasForms = !!away || !!home;

    return (
        <article ref={ref} aria-label={t('pro.fantasy.picks.gameLabel', { away: game.away.name, home: game.home.name, time: formatTime(game.date, lang) })} className="flex flex-col gap-3 rounded-card bg-surface p-3.5 shadow-card">
            <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-xs font-bold">
                    {formatTime(game.date, lang)} <span className="font-medium text-muted">· {game.venue}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-bold text-muted">
                    {result === 'win' && <span className="text-[rgb(var(--pro-up))]">+{points}</span>}
                    {result === 'loss' && <span className="text-[rgb(var(--pro-down))]">0</span>}
                    {status}
                </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
                {[game.away, game.home].map((side, index) => {
                    const chosen = pick === side.id;
                    const won = chosen && result === 'win';
                    return (
                        <button
                            key={side.id}
                            type="button"
                            disabled={locked}
                            aria-pressed={chosen}
                            onClick={() => setPick(day, game, side.id)}
                            className={`relative flex min-h-[60px] items-center gap-2.5 rounded-2xl border-2 px-2.5 py-2 text-left transition-colors ${chosen ? '' : 'border-transparent bg-raised'} ${locked && !chosen ? 'opacity-60' : ''}`}
                            style={chosen ? { borderColor: side.color, background: withAlpha(side.color, 0.16) } : undefined}
                        >
                            <TeamLogo team={side} size={36} />
                            <span className="flex min-w-0 flex-col gap-px">
                                <span className="text-lg font-black leading-none tracking-[-0.5px]">{side.abbrev}</span>
                                <span className="text-[11px] leading-tight text-muted">
                                    {game.state === 'preview' ? `${index === 0 ? t('pro.fantasy.picks.away') : t('pro.fantasy.picks.home')} · ${t('pro.fantasy.picks.wins', { pts: points })}` : t('pro.fantasy.picks.runs', { count: side.score ?? 0 })}
                                </span>
                            </span>
                            {locked && chosen && <Lock className="absolute right-2 top-2 h-3.5 w-3.5 text-muted" aria-hidden="true" />}
                            {won && <Confetti color={side.color} seen={seen} />}
                        </button>
                    );
                })}
            </div>
            {hasForms ? (
                <div role="table" aria-label={t('pro.fantasy.picks.faceOff')} className="flex flex-col gap-0.5">
                    <FormRow label={t('pro.fantasy.picks.record')} away={recordText(away)} home={recordText(home)} best={best.record} awayColor={game.away.color} homeColor={game.home.color} />
                    <FormRow label={t('pro.fantasy.picks.last10')} away={last10Text(away)} home={last10Text(home)} best={best.last10} awayColor={game.away.color} homeColor={game.home.color} />
                    <FormRow label={t('pro.fantasy.picks.streak')} away={streakText(away, t)} home={streakText(home, t)} best={best.streak} awayColor={game.away.color} homeColor={game.home.color} />
                    <FormRow label={t('pro.fantasy.picks.diff')} away={diffText(away)} home={diffText(home)} best={best.runDiff} awayColor={game.away.color} homeColor={game.home.color} />
                </div>
            ) : game.away.record && game.home.record ? (
                // Sin las posiciones PRO: el récord que trae el día
                <div role="table" aria-label={t('pro.fantasy.picks.faceOff')} className="flex flex-col gap-0.5">
                    <FormRow
                        label={t('pro.fantasy.picks.record')}
                        away={`${game.away.record.wins}-${game.away.record.losses}`}
                        home={`${game.home.record.wins}-${game.home.record.losses}`}
                        best={null}
                        awayColor={game.away.color}
                        homeColor={game.home.color}
                    />
                </div>
            ) : null}
            {(game.away.probable || game.home.probable) && (
                <p className="text-[11px] text-muted">
                    {t('pro.fantasy.picks.probables', { away: game.away.probable?.name ?? t('pro.fantasy.picks.tbd'), home: game.home.probable?.name ?? t('pro.fantasy.picks.tbd') })}
                </p>
            )}
            {awayPct !== null && homePct !== null && fans && fans.picksMade ? (
                <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-[11px] text-muted">
                        <span>
                            <b className="text-ink">{Math.round(awayPct)}%</b> {t('pro.fantasy.picks.with', { team: game.away.abbrev })}
                        </span>
                        <span className="font-bold tracking-[0.6px]">{t('pro.fantasy.picks.fansPct')}</span>
                        <span>
                            {t('pro.fantasy.picks.with', { team: game.home.abbrev })} <b className="text-ink">{Math.round(homePct)}%</b>
                        </span>
                    </div>
                    <div role="img" aria-label={t('pro.fantasy.picks.fansLabel', { away: game.away.abbrev, awayPct: Math.round(awayPct), home: game.home.abbrev, homePct: Math.round(homePct), count: fans.picksMade })} className="flex h-2 gap-[3px]">
                        {awayPct > 0 && (
                            <span className="block min-w-[3px]" style={{ width: `${awayPct}%` }}>
                                <GrowBar value={1} color={game.away.color} track={false} className="h-2" seen={seen} />
                            </span>
                        )}
                        {homePct > 0 && (
                            <span className="block min-w-[3px] flex-1">
                                <GrowBar value={1} color={game.home.color} origin="right" track={false} className="h-2" seen={seen} />
                            </span>
                        )}
                    </div>
                </div>
            ) : !locked ? (
                <p className="text-[11px] text-muted">{t('pro.fantasy.picks.fansLater')}</p>
            ) : stats ? (
                // «Nadie pronosticó» solo si el servidor lo dijo (sin la ruta PRO no se sabe)
                <p className="text-[11px] text-muted">{t('pro.fantasy.picks.fansNone')}</p>
            ) : null}
        </article>
    );
};
