import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDownWideNarrow, Check, ChevronDown, Crown, Filter, History, Lock, Plus, X } from 'lucide-react';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { ChipButton, ChipRow, ModuleHeader, ProNote, ProSegmented, segmentedPanelProps, shortName, useFlip } from '../kit';
import { formatTime, seasonLabel } from '../../../lib/format';
import { RULES, addPlayer, canAdd, gameStarted, lineText, playerScore, removePlayer, setCaptain, type AddProblem, type DayEntry, type FantasyDay, type FantasyPlayer } from '../../../lib/fantasy';
import { round1 } from '../../../lib/pro/fantasy';
import type { PlayerRow } from '../../../lib/stats';
import type { FantasyDayStats } from '../../../types/pro-liga';
import { Num, fmtPts, type T } from './bits';
import type { FormItem } from './TeamGrid';

export type ScoutSort = 'ppg' | 'last5' | 'ops' | 'era' | 'fans';
export const MIN_GAMES = 10;
/** Filas que se ven de entrada (el resto con «Ver más») */
const PAGE = 12;

interface ScoutingProps {
    day: FantasyDay;
    entry: DayEntry;
    role: 'B' | 'P';
    onRole: (role: 'B' | 'P') => void;
    /** Pelotero que sale al escoger otro («Cambiar») */
    replacing: FantasyPlayer | null;
    onCancelReplace: () => void;
    scout: { rows: Map<number, PlayerRow>; season: number | null; currentSeason: number | null; previous: boolean; teamGames: number; isPending: boolean };
    form: Record<string, FormItem[]> | undefined;
    stats: FantasyDayStats | undefined;
    /** Titulares confirmados (alineaciones publicadas) y los juegos que ya tienen alineación */
    starters: Set<number>;
    lineupGames: Set<number>;
    now: number;
    onInfo: (player: FantasyPlayer) => void;
}

const avgForm = (items: FormItem[] | undefined) => (items?.length ? round1(items.reduce((sum, item) => sum + item.pts, 0) / items.length) : null);

/** Minibarras de los últimos 5 juegos en puntos de fantasy (del más viejo al más nuevo); lo que falta, punteado */
export const FormBars: React.FC<{ items: FormItem[] | undefined; label: string }> = ({ items, label }) => {
    const shown = (items ?? []).slice(0, 5).reverse();
    const max = Math.max(10, ...shown.map((item) => Math.abs(item.pts)));
    const W = 40;
    const H = 22;
    const base = H - 6;
    const bar = 6;
    const gap = 2.5;
    const empty = 5 - shown.length;
    return (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block overflow-visible">
            <line x1={0} x2={W} y1={base} y2={base} className="stroke-line/20" strokeWidth={1} />
            {Array.from({ length: empty }, (_, index) => (
                <rect key={`e${index}`} x={index * (bar + gap) + 0.5} y={base - 8} width={bar - 1} height={8} rx={1.5} fill="none" className="stroke-line/25" strokeDasharray="2 2" />
            ))}
            {shown.map((item, index) => {
                const h = Math.max(2, (Math.abs(item.pts) / max) * (base - 1));
                const x = (empty + index) * (bar + gap);
                return item.pts >= 0 ? (
                    <rect key={item.gamePk} x={x} y={base - h} width={bar} height={h} rx={1.5} className="fill-[rgb(var(--pro-up))]" />
                ) : (
                    <rect key={item.gamePk} x={x} y={base} width={bar} height={Math.min(6, h)} rx={1.5} className="fill-[rgb(var(--pro-down))]" />
                );
            })}
        </svg>
    );
};

const problemText = (problem: AddProblem, role: 'B' | 'P', team: string | undefined, t: T) =>
    problem === 'locked' ? t('fantasy.problem.locked') : problem === 'full' ? (role === 'P' ? t('fantasy.problem.fullP') : t('fantasy.problem.fullB')) : problem === 'team' ? t('pro.fantasy.pick.teamFull', { n: RULES.perTeam, team }) : '';

// «Escoge peloteros»: la lista de hoy con números para decidir (Pts/J, últimos 5, OPS o EFE y % de fanáticos de los
// juegos ya cerrados), los que ya están jugando aparte y plegados, y el chip «Titular» solo si llegó la alineación.
export const Scouting: React.FC<ScoutingProps> = ({ day, entry, role, onRole, replacing, onCancelReplace, scout, form, stats, starters, lineupGames, now, onInfo }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const [sort, setSort] = useState<ScoutSort>('ppg');
    const [minGames, setMinGames] = useState(true);
    const [showLocked, setShowLocked] = useState(false);
    const [limit, setLimit] = useState(PAGE);
    const effectiveSort: ScoutSort = role === 'P' && sort === 'ops' ? 'era' : role === 'B' && sort === 'era' ? 'ops' : sort;
    // Mientras se cambia a alguien, se escoge como si ya hubiera salido
    const base: DayEntry = replacing ? { ...entry, lineup: entry.lineup.filter((id) => id !== replacing.id), captain: entry.captain === replacing.id ? null : entry.captain } : entry;
    const seasonName = scout.season ? seasonLabel(scout.season, day.league) : '';
    const hasNumbers = scout.rows.size > 0;
    const gameLocked = (player: FantasyPlayer) => {
        const game = day.games.find((item) => item.gamePk === player.gamePk);
        return !!game && gameStarted(game, now);
    };

    const all = useMemo(() => day.players.filter((player) => player.role === role), [day.players, role]);
    const open = all.filter((player) => !gameLocked(player));
    const locked = all.filter((player) => gameLocked(player));
    const enough = (player: FantasyPlayer) => !minGames || !hasNumbers || entry.lineup.includes(player.id) || (scout.rows.get(player.id)?.g ?? 0) >= MIN_GAMES;
    const value = (player: FantasyPlayer): number | null => {
        const row = scout.rows.get(player.id);
        if (effectiveSort === 'ppg') return row ? row.ppg : null;
        if (effectiveSort === 'last5') return avgForm(form?.[player.id]);
        if (effectiveSort === 'ops') return row?.hitting ? Number(row.hitting.ops) : null;
        if (effectiveSort === 'era') return row?.pitching && Number(row.pitching.ip) > 0 ? -Number(row.pitching.era) : null;
        return stats?.players[player.id]?.pct ?? null;
    };
    const ordered = (list: FantasyPlayer[]) =>
        list
            .map((player) => ({ player, key: value(player) }))
            .sort((a, b) => (a.key === null ? (b.key === null ? 0 : 1) : b.key === null ? -1 : b.key - a.key) || Number(entry.lineup.includes(b.player.id)) - Number(entry.lineup.includes(a.player.id)) || a.player.name.localeCompare(b.player.name))
            .map((item) => item.player);
    const candidates = ordered(open.filter(enough));
    const shown = candidates.slice(0, limit);
    const flip = useFlip<HTMLLIElement>(shown.map((player) => player.id).join());
    const firstStart = day.games.filter((game) => !gameStarted(game, now)).map((game) => game.date).sort()[0];
    const sorts: { value: ScoutSort; label: string; aria: string }[] = [
        { value: 'ppg', label: t('pro.fantasy.pick.sortPpg'), aria: t('pro.fantasy.pick.sortPpgLong') },
        { value: 'last5', label: t('pro.fantasy.pick.sortLast5'), aria: t('pro.fantasy.pick.sortLast5Long') },
        role === 'B' ? { value: 'ops', label: 'OPS', aria: t('pro.fantasy.pick.sortOpsLong') } : { value: 'era', label: t('pro.fantasy.pick.sortEra'), aria: t('pro.fantasy.pick.sortEraLong') },
        { value: 'fans', label: t('pro.fantasy.pick.sortFans'), aria: t('pro.fantasy.pick.sortFansLong') }
    ];
    const roleCount = (r: 'B' | 'P') => entry.lineup.map((id) => day.players.find((player) => player.id === id)).filter((player) => player?.role === r).length;
    const postedGames = day.games.filter((game) => lineupGames.has(game.gamePk)).length;

    const act = (player: FantasyPlayer) => {
        if (entry.lineup.includes(player.id)) {
            removePlayer(day, player);
            return;
        }
        if (replacing) {
            const wasCaptain = entry.captain === replacing.id;
            if (canAdd(day, base, player)) return;
            removePlayer(day, replacing);
            addPlayer(day, base, player);
            if (wasCaptain) setCaptain(day, base, player);
            onCancelReplace();
            return;
        }
        addPlayer(day, entry, player);
    };

    const rowOf = (player: FantasyPlayer, isLocked: boolean) => {
        const team = day.teams[player.teamId];
        const row = scout.rows.get(player.id);
        const inTeam = entry.lineup.includes(player.id);
        const captain = entry.captain === player.id;
        const problem = inTeam ? null : canAdd(day, base, player, now);
        const pct = stats?.players[player.id]?.pct;
        const game = day.games.find((item) => item.gamePk === player.gamePk);
        const hasLineup = !!game && lineupGames.has(game.gamePk);
        const status = captain ? (
            <span className="text-[rgb(var(--pro-warn))]">{t('pro.fantasy.pick.yourCaptain')}</span>
        ) : inTeam ? (
            <span className="text-[rgb(var(--pro-up))]">{t('pro.fantasy.pick.inTeam')}</span>
        ) : problem === 'team' ? (
            <span>{problemText(problem, role, team?.abbrev, t)}</span>
        ) : player.role === 'B' && hasLineup ? (
            starters.has(player.id) ? (
                <span className="inline-flex h-[18px] items-center rounded-full bg-[rgb(var(--pro-up)/0.14)] px-1.5 text-[10px] font-bold text-[rgb(var(--pro-up))]">{t('pro.fantasy.pick.starter')}</span>
            ) : (
                <span>{t('pro.fantasy.pick.notInLineup')}</span>
            )
        ) : player.role === 'B' && !isLocked ? (
            <span>{t('pro.fantasy.pick.lineupPending')}</span>
        ) : null;
        const sub = row ? (role === 'P' ? (row.pitching ? `${t('pro.fantasy.pick.eraShort')} ${row.pitching.era}` : '') : row.hitting ? `OPS ${row.hitting.ops}` : '') : '';
        const formItems = form?.[player.id];
        const formLabel = formItems?.length
            ? t('pro.fantasy.pick.formLabel', { list: formItems.slice(0, 5).map((item) => fmtPts(item.pts)).join(', ') })
            : t('pro.fantasy.pick.formNone');
        return (
            <li key={player.id} ref={isLocked ? undefined : flip(player.id)} className="grid min-h-[60px] grid-cols-[36px_minmax(0,1fr)_44px_40px_44px] items-center gap-1.5 border-t border-line/10 min-[360px]:grid-cols-[36px_minmax(0,1fr)_48px_44px_38px_44px]">
                <button type="button" onClick={() => onInfo(player)} className="col-span-2 flex min-w-0 items-center gap-1.5 py-2 text-left" aria-label={t('statsPage.viewPlayer', { name: player.name })}>
                    <PlayerPhoto personId={player.id} name={player.name} size={36} team={team ? { id: team.id, logo: team.logo, color: team.color } : null} />
                    <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate text-[13px] font-bold">{shortName(player.name)}</span>
                        <span className="truncate text-[11px] text-muted">
                            {player.role === 'P' ? t('pro.fantasy.card.posP') : player.pos || '—'} · {team?.abbrev}
                            {isLocked && lineText(player, t) ? ` · ${lineText(player, t)}` : ''}
                        </span>
                        {status && <span className="truncate text-[11px] font-semibold text-muted">{status}</span>}
                    </span>
                </button>
                <span className={`flex flex-col items-end justify-center gap-0.5 self-stretch pr-1.5 ${effectiveSort === 'ppg' && !isLocked ? 'bg-accent/10' : ''}`}>
                    {isLocked ? (
                        <>
                            <Num className="text-xl">{fmtPts(inTeam ? playerScore(entry, player) : player.points)}</Num>
                            <span className="whitespace-nowrap text-[9px] font-bold text-muted">{t('pro.fantasy.pick.today')}</span>
                        </>
                    ) : (
                        <>
                            <Num className="text-xl">{row ? fmtPts(row.ppg) : '—'}</Num>
                            {sub && <span className="whitespace-nowrap text-[9px] font-bold text-muted">{sub}</span>}
                        </>
                    )}
                </span>
                <span className={`flex justify-center self-stretch ${effectiveSort === 'last5' && !isLocked ? 'bg-accent/10' : ''} items-center`}>
                    <FormBars items={formItems} label={formLabel} />
                </span>
                <span className={`hidden items-center justify-end self-stretch pr-0.5 text-[11px] font-bold tabular-nums min-[360px]:flex ${effectiveSort === 'fans' && !isLocked ? 'bg-accent/10' : ''}`}>
                    {pct !== undefined ? `${Math.round(pct)}%` : <span className="text-muted" aria-label={t('pro.fantasy.pick.fansHidden')}>—</span>}
                </span>
                <span className="flex justify-end">
                    {isLocked ? (
                        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-raised text-muted" role="img" aria-label={inTeam ? t('pro.fantasy.pick.lockedIn', { name: player.name }) : t('fantasy.problem.locked')}>
                            <Lock className="h-4 w-4" aria-hidden="true" />
                        </span>
                    ) : inTeam ? (
                        <button
                            type="button"
                            onClick={() => act(player)}
                            aria-label={t('pro.fantasy.pick.removeLabel', { name: player.name })}
                            className={`flex h-11 w-11 items-center justify-center rounded-full ${captain ? 'bg-[rgb(var(--gold)/0.18)] text-[rgb(var(--pro-warn))]' : 'bg-[rgb(var(--pro-up)/0.14)] text-[rgb(var(--pro-up))]'}`}
                        >
                            {captain ? <Crown className="h-5 w-5" aria-hidden="true" /> : <Check className="h-5 w-5" aria-hidden="true" />}
                        </button>
                    ) : (
                        <button
                            type="button"
                            disabled={!!problem}
                            onClick={() => act(player)}
                            aria-label={problem ? `${t('fantasy.add', { name: player.name })}: ${problemText(problem, role, team?.abbrev, t)}` : replacing ? t('pro.fantasy.pick.replaceLabel', { name: player.name, out: replacing.name }) : t('fantasy.add', { name: player.name })}
                            className={`flex h-11 w-11 items-center justify-center rounded-full ${problem ? 'border border-dashed border-line/30 text-muted' : 'bg-accent text-white'}`}
                        >
                            <Plus className="h-5 w-5" aria-hidden="true" />
                        </button>
                    )}
                </span>
            </li>
        );
    };

    return (
        <section id="fantasy-pro-pick" aria-labelledby="fantasy-pro-pick-title" className="flex scroll-mt-4 flex-col gap-3">
            <ModuleHeader id="fantasy-pro-pick-title" title={t('pro.fantasy.pick.title')} aside={t('pro.fantasy.pick.aside', { count: day.players.length, games: day.games.length })} />
            {scout.previous && scout.season && (
                <ProNote tone="warn" icon={<History className="h-[18px] w-[18px]" aria-hidden="true" />}>
                    {t('pro.fantasy.pick.previousSeason', { season: seasonName, current: scout.currentSeason ? seasonLabel(scout.currentSeason, day.league) : '', count: scout.teamGames, min: 5 })}
                </ProNote>
            )}
            {!replacing && roleCount(role) >= (role === 'P' ? RULES.pitchers : RULES.batters) && (
                <ProNote tone="neutral">{t(role === 'P' ? 'pro.fantasy.pick.fullP' : 'pro.fantasy.pick.fullB', { n: RULES.batters })}</ProNote>
            )}
            {replacing && (
                <div className="flex items-center gap-2 rounded-2xl bg-accent/[0.12] px-3 py-2" role="status">
                    <p className="min-w-0 flex-1 text-[13px] leading-snug">
                        <b>{t('pro.fantasy.pick.replacing', { name: replacing.name })}</b> {entry.captain === replacing.id ? t('pro.fantasy.pick.replacingCaptain') : ''}
                    </p>
                    <button type="button" onClick={onCancelReplace} aria-label={t('pro.fantasy.pick.cancelReplace')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-raised">
                        <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                </div>
            )}
            <ProSegmented<'B' | 'P'>
                value={role}
                onChange={onRole}
                label={t('fantasy.role')}
                idPrefix="fantasy-pro-role"
                track="surface"
                options={[
                    { value: 'B', label: t('pro.fantasy.pick.batters', { n: RULES.batters, have: roleCount('B') }) },
                    { value: 'P', label: t('pro.fantasy.pick.pitchers', { n: RULES.pitchers, have: roleCount('P') }) }
                ]}
            />
            <div {...segmentedPanelProps('fantasy-pro-role', role)} className="flex flex-col gap-3">
                <ChipRow label={t('pro.fantasy.pick.sortBy')}>
                    {sorts.map((option, index) => (
                        <ChipButton key={option.value} active={effectiveSort === option.value} onClick={() => setSort(option.value)} ariaLabel={option.aria} icon={index === 0 && effectiveSort === option.value ? <ArrowDownWideNarrow className="h-4 w-4" aria-hidden="true" /> : undefined} className="px-3 text-xs">
                            {option.label}
                        </ChipButton>
                    ))}
                </ChipRow>
                {hasNumbers && (
                    <div className="flex items-center gap-2 text-[11px] leading-snug text-muted">
                        <button
                            type="button"
                            aria-pressed={minGames}
                            onClick={() => setMinGames((current) => !current)}
                            className={`inline-flex h-11 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-bold ${minGames ? 'bg-surface text-ink shadow-card' : 'border border-dashed border-line/25 text-muted'}`}
                        >
                            <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                            {t('pro.fantasy.pick.minGames', { n: MIN_GAMES })}
                        </button>
                        <span>{minGames ? t(role === 'P' ? 'pro.fantasy.pick.minGamesTextP' : 'pro.fantasy.pick.minGamesTextB', { count: candidates.length, n: MIN_GAMES, season: seasonName }) : t('pro.fantasy.pick.allText', { count: open.length })}</span>
                    </div>
                )}

                <div className="rounded-card bg-surface px-3 pb-2 pt-1 shadow-card">
                    <div aria-hidden="true" className="grid h-[30px] grid-cols-[36px_minmax(0,1fr)_44px_40px_44px] items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.8px] text-muted min-[360px]:grid-cols-[36px_minmax(0,1fr)_48px_44px_38px_44px]">
                        <span className="col-span-2">{t('pro.fantasy.pick.colPlayer')}</span>
                        <span className={`pr-1.5 text-right ${effectiveSort === 'ppg' ? 'text-accent-ink' : ''}`}>{t('pro.fantasy.pick.colPpg')}</span>
                        <span className={`text-center ${effectiveSort === 'last5' ? 'text-accent-ink' : ''}`}>{t('pro.fantasy.pick.colLast5')}</span>
                        <span className={`hidden text-right min-[360px]:block ${effectiveSort === 'fans' ? 'text-accent-ink' : ''}`}>{t('pro.fantasy.pick.colFans')}</span>
                        <span />
                    </div>
                    <ul aria-label={t('pro.fantasy.pick.listLabel', { sort: sorts.find((option) => option.value === effectiveSort)?.aria ?? '' })}>
                        {shown.map((player) => rowOf(player, false))}
                        {!shown.length && <li className="border-t border-line/10 py-6 text-center text-sm text-muted">{open.length ? t('pro.fantasy.pick.noneWithMin', { n: MIN_GAMES }) : t('pro.fantasy.pick.noneOpen')}</li>}
                    </ul>
                    {candidates.length > shown.length && (
                        <button type="button" onClick={() => setLimit((value) => value + PAGE * 2)} className="mt-1 flex min-h-[44px] w-full items-center justify-center rounded-full bg-raised text-[13px] font-bold">
                            {t('pro.fantasy.pick.more', { count: candidates.length - shown.length })}
                        </button>
                    )}
                    <button type="button" aria-expanded={showLocked} aria-controls="fantasy-pro-locked" onClick={() => setShowLocked((current) => !current)} className="mt-1 flex min-h-[52px] w-full items-center justify-between gap-2 border-t border-line/10 px-1 text-left">
                        <span className="flex min-w-0 flex-col gap-0.5">
                            <span className="text-[13px] font-bold">{t('pro.fantasy.pick.playing', { count: locked.length })}</span>
                            <span className="text-[11px] leading-snug text-muted">
                                {locked.length ? t('pro.fantasy.pick.playingHint') : firstStart ? t('pro.fantasy.pick.playingEmpty', { time: formatTime(firstStart, lang) }) : t('pro.fantasy.pick.playingHint')}
                            </span>
                        </span>
                        <ChevronDown className={`h-5 w-5 shrink-0 text-muted transition-transform ${showLocked ? 'rotate-180' : ''}`} aria-hidden="true" />
                    </button>
                    {showLocked && (
                        <ul id="fantasy-pro-locked" aria-label={t('pro.fantasy.pick.playing', { count: locked.length })}>
                            {[...locked].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name)).map((player) => rowOf(player, true))}
                        </ul>
                    )}
                </div>
                {role === 'B' && (
                    <p className="flex flex-wrap items-center gap-1.5 text-[11px] leading-[1.45] text-muted">
                        <span className="inline-flex h-[22px] items-center rounded-full bg-[rgb(var(--pro-up)/0.14)] px-2 text-[10px] font-bold text-[rgb(var(--pro-up))]">{t('pro.fantasy.pick.starter')}</span>
                        <span>{postedGames ? t('pro.fantasy.pick.lineupsSome', { count: postedGames, total: day.games.length }) : t('pro.fantasy.pick.lineupsNone')}</span>
                    </p>
                )}
                {!scout.isPending && !hasNumbers && <ProNote tone="neutral">{t('pro.fantasy.pick.noNumbers')}</ProNote>}
            </div>
        </section>
    );
};
