import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDownWideNarrow, Check, Crown, Lock, Plus, Search, X } from 'lucide-react';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { TeamLogo } from '../../ui/TeamLogo';
import { ChipButton, ChipRow, ModuleHeader, ProNote, ProSegmented, segmentedPanelProps, shortName, useFlip } from '../kit';
import { formatTime } from '../../../lib/format';
import { addPlayer, lineText, removePlayer, replacePlayer, rulesOf, slotsLeft, type DayEntry, type FantasyDay, type FantasyPlayer, type PlayerStatus } from '../../../lib/fantasy';
import { defaultFilters, opponentOf, pickerGames, pickerRows, seasonLineOf, sortValue, type PickerFilters, type PickerRow, type PickerSort } from '../../../lib/fantasyPicker';
import { valueOf } from '../../../lib/fantasyBest';
import { badgeOf, isFiltered, scoutOptions, scoutingDay, withoutPlayer } from '../../../lib/pro/fantasy';
import type { PlayerRow } from '../../../lib/stats';
import { StatusBadge, credits, gameStatus, shortTime, useOwners, valueText } from '../../fantasy/fantasyUi';
import { needText, reasonText } from '../../fantasy/PlayerPicker';
import { Num, fmtPts, type T } from './bits';
import type { FormItem } from './TeamGrid';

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
    scout: { rows: Map<number, PlayerRow>; previous: boolean };
    form: Record<string, FormItem[]> | undefined;
    /** Cómo llega cada bateador según las alineaciones publicadas o esperadas (si el día no lo dice) */
    lineupStatus: Map<number, PlayerStatus>;
    now: number;
    onInfo: (player: FantasyPlayer) => void;
}

/** Minibarras de los últimos 5 juegos en puntos de fantasy (del más viejo al más nuevo); lo que falta, punteado */
export const Last5Bars: React.FC<{ values: number[] }> = ({ values }) => {
    const { t, i18n } = useTranslation();
    const shown = values.slice(-5);
    const max = Math.max(10, ...shown.map((value) => Math.abs(value)));
    const W = 40;
    const H = 22;
    const base = H - 6;
    const bar = 6;
    const gap = 2.5;
    const empty = 5 - shown.length;
    const label = shown.length ? t('fantasyHelp.picker.last5', { list: shown.map((value) => credits(value, i18n.language)).join(', ') }) : t('fantasyHelp.picker.last5None');
    return (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block overflow-visible">
            <line x1={0} x2={W} y1={base} y2={base} className="stroke-line/20" strokeWidth={1} />
            {Array.from({ length: empty }, (_, index) => (
                <rect key={`e${index}`} x={index * (bar + gap) + 0.5} y={base - 8} width={bar - 1} height={8} rx={1.5} fill="none" className="stroke-line/25" strokeDasharray="2 2" />
            ))}
            {shown.map((value, index) => {
                const h = Math.max(2, (Math.abs(value) / max) * (base - 1));
                const x = (empty + index) * (bar + gap);
                return value >= 0 ? (
                    <rect key={index} x={x} y={base - h} width={bar} height={h} rx={1.5} className="fill-[rgb(var(--pro-up))]" />
                ) : (
                    <rect key={index} x={x} y={base} width={bar} height={Math.min(6, h)} rx={1.5} className="fill-[rgb(var(--pro-down))]" />
                );
            })}
        </svg>
    );
};

/** «LIC vs TOR · 7:30 p. m.», «LIC @ TOR · ▲ 7» o «… · Final» (el pospuesto sin hora: lo dice su insignia) */
const matchupText = (day: FantasyDay, row: PickerRow, t: T, lang: string) => {
    const { player } = row;
    const team = day.teams[player.teamId]?.abbrev ?? '';
    const opp = opponentOf(day, player);
    const head = opp ? t(opp.home ? 'fantasyHelp.picker.vs' : 'fantasyHelp.picker.at', { team, opp: opp.abbrev }) : team;
    const game = day.games.find((item) => item.gamePk === player.gamePk);
    if (!game || row.status === 'postponed') return head;
    const when = row.locked ? gameStatus(day, player.gamePk, lang, t) : game.startTimeTBD ? '' : formatTime(game.date, lang);
    return when ? `${head} · ${when}` : head;
};

/** «.287 · .812 OPS · 4 HR» o «3.12 EFE · 1.10 WHIP · 41 K» (del día o de las estadísticas de la temporada en curso) */
const seasonText = (player: FantasyPlayer, row: PlayerRow | undefined, t: T) => {
    const line = seasonLineOf(player, row);
    if (!line) return null;
    const none = '—';
    return player.role === 'P' ? t('fantasyHelp.picker.seasonPitcher', { era: line.era ?? none, whip: line.whip ?? none, k: line.k ?? none }) : t('fantasyHelp.picker.seasonBatter', { avg: line.avg ?? none, ops: line.ops ?? none, hr: line.hr ?? none });
};

// «Escoge peloteros» del PRO: la misma lista del Lite y la app (lib/fantasyPicker.ts: los mismos datos, filtros, orden
// y razones) con la vista PRO: arriba cuántos faltan y los créditos que quedan, buscar, filtros (Disponibles, Me
// alcanza, Titulares, por juego y por equipo), orden (Proyección, Valor, Precio, Pts/J, Últimos 5, % elegido) y una
// tabla con la métrica del orden, los últimos 5 en barritas y el botón. «Cambiar» saca a uno de tu equipo y mete al
// que escojas en un solo paso (la corona pasa al que entra y «Deshacer» lo vuelve atrás de una vez).
export const Scouting: React.FC<ScoutingProps> = ({ day, entry, role, onRole, replacing, onCancelReplace, scout, form, lineupStatus, now, onInfo }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    // El rol lo maneja la pantalla («Cambiar» lo pone); el resto de los filtros, aquí
    const [state, setState] = useState<PickerFilters>(() => defaultFilters(role));
    const filters = useMemo<PickerFilters>(() => ({ ...state, role }), [state, role]);
    const set = (change: Partial<Omit<PickerFilters, 'role'>>) => setState((current) => ({ ...current, ...change }));
    const reset = (change: Partial<Omit<PickerFilters, 'role'>> = {}) => setState({ ...defaultFilters(role), ...change });
    const [limit, setLimit] = useState(PAGE);
    // Mientras se cambia a alguien, se escoge como si ya hubiera salido
    const base = useMemo(() => withoutPlayer(entry, replacing), [entry, replacing]);
    const owners = useOwners(day);
    const options = scoutOptions(day, owners.size > 0);
    const [chosenSort, setSort] = useState<PickerSort>(options.defaultSort);
    const sort = options.sorts.includes(chosenSort) ? chosenSort : options.defaultSort;
    // Pts/J y la temporada: de la temporada en curso (como el Lite y la app); los últimos 5 del día o, si no vienen, la forma PRO
    const current = !scout.previous;
    const context = useMemo(
        () => ({
            ppg: new Map(current ? [...scout.rows.values()].filter((row) => row.g > 0).map((row) => [row.id, row.ppg] as [number, number]) : []),
            owned: new Map([...owners.entries()].map(([id, row]) => [id, row.pct] as [number, number])),
            now
        }),
        [current, scout.rows, owners, now]
    );
    const scouting = useMemo(() => scoutingDay(day, form, lineupStatus), [day, form, lineupStatus]);
    const rows = useMemo(() => pickerRows(scouting, base, filters, sort, context), [scouting, base, filters, sort, context]);
    const shown = rows.slice(0, limit);
    const flip = useFlip<HTMLLIElement>(shown.map((row) => row.player.id).join());
    const games = pickerGames(day);
    const rules = rulesOf(day);
    const need = needText(t, lang, day, base);
    const filtered = isFiltered(filters);
    const full = !replacing && slotsLeft(day, entry)[role === 'P' ? 'pitchers' : 'batters'] === 0;
    const roleCount = (r: 'B' | 'P') => entry.lineup.map((id) => day.players.find((player) => player.id === id)).filter((player) => player?.role === r).length;
    const sortLabels: Record<PickerSort, string> = {
        proj: t('fantasyHelp.picker.sortProj'),
        value: t('fantasyHelp.picker.sortValue'),
        price: t('fantasyHelp.picker.sortPrice'),
        ppg: t('fantasyHelp.picker.sortPpg'),
        last5: t('fantasyHelp.picker.sortLast5'),
        owned: t('fantasyHelp.picker.sortOwned')
    };

    const act = (player: FantasyPlayer) => {
        if (entry.lineup.includes(player.id)) {
            removePlayer(day, player);
            return;
        }
        if (replacing) {
            // Cambiar a uno por otro se deshace de una vez
            if (replacePlayer(day, entry, replacing, player)) onCancelReplace();
            return;
        }
        addPlayer(day, entry, player);
    };

    // Con su juego empezado, lo que lleva hoy; si no, la métrica del orden
    const metricText = (row: PickerRow) => {
        if (row.locked) return fmtPts(row.player.points);
        const value = sortValue(row.player, sort, context);
        if (value === null) return '—';
        return sort === 'value' ? valueText(value, lang) : sort === 'owned' ? `${Math.round(value)}%` : fmtPts(value);
    };

    const rowOf = (row: PickerRow) => {
        const { player, inTeam, locked, reason } = row;
        const team = day.teams[player.teamId];
        const captain = entry.captain === player.id;
        const blocked = !!reason && reason !== 'already';
        const lockedIn = inTeam && locked;
        const today = locked ? lineText(player, t) : null;
        const seasonLine = seasonText(player, current ? scout.rows.get(player.id) : undefined, t);
        const reasonLine = blocked ? reasonText(t, lang, day, base, player, reason) : '';
        const value = valueOf(player);
        const ppg = context.ppg.get(player.id);
        const owned = context.owned.get(player.id);
        const metrics = [
            player.proj !== undefined ? { key: 'proj', text: t('fantasyHelp.picker.proj', { pts: credits(player.proj, lang) }) } : null,
            value !== null ? { key: 'value', text: t('fantasyHelp.picker.value', { v: valueText(value, lang) }) } : null,
            ppg !== undefined ? { key: 'ppg', text: t('fantasyHelp.picker.ppg', { ppg: credits(ppg, lang) }) } : null,
            owned !== undefined ? { key: 'owned', text: t('fantasyHelp.picker.owned', { pct: credits(owned, lang) }) } : null
        ]
            .filter((item): item is { key: string; text: string } => !!item)
            .sort((a, b) => Number(b.key === sort) - Number(a.key === sort));
        const delta = typeof player.priceDelta === 'number' && Math.abs(player.priceDelta) > 1e-9 ? player.priceDelta : null;
        const priceLabel =
            player.price !== undefined
                ? [t('fantasy.credits.priceLong', { price: credits(player.price, lang) }), delta !== null ? t(delta > 0 ? 'fantasyHelp.picker.priceUp' : 'fantasyHelp.picker.priceDown', { delta: credits(Math.abs(delta), lang) }) : null].filter(Boolean).join('. ')
                : '';
        const reasonId = `fantasy-pro-reason-${player.id}`;
        const actionLabel = inTeam
            ? t('pro.fantasy.pick.removeLabel', { name: player.name })
            : blocked
              ? `${t('fantasy.add', { name: player.name })}: ${reasonLine}`
              : replacing
                ? t('pro.fantasy.pick.replaceLabel', { name: player.name, out: replacing.name })
                : t('fantasy.add', { name: player.name });
        return (
            <li key={player.id} ref={flip(player.id)} className={`grid min-h-[64px] grid-cols-[minmax(0,1fr)_48px_40px_44px] items-stretch gap-1.5 border-t border-line/10 min-[360px]:grid-cols-[minmax(0,1fr)_56px_40px_44px] ${blocked && !inTeam ? 'opacity-75' : ''}`}>
                <button type="button" onClick={() => onInfo(player)} className="flex min-w-0 items-center gap-2 py-2 text-left" aria-label={[t('statsPage.viewPlayer', { name: player.name }), reasonLine].filter(Boolean).join('. ')}>
                    <PlayerPhoto personId={player.id} name={player.name} size={36} team={team ? { id: team.id, logo: team.logo, color: team.color } : null} />
                    <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="flex min-w-0 items-center gap-1.5">
                            {captain && <Crown className="h-3.5 w-3.5 shrink-0 text-[rgb(var(--gold))]" aria-label={t('fantasy.captain')} />}
                            <span className="truncate text-[13px] font-bold">{shortName(player.name)}</span>
                        </span>
                        <span className="truncate text-[11px] font-semibold text-muted">
                            {matchupText(day, row, t, lang)}
                            {player.pos && player.role === 'B' ? ` · ${player.pos}` : ''}
                        </span>
                        <span className="flex flex-wrap items-center gap-1">
                            <StatusBadge status={badgeOf(row)} />
                            {player.price !== undefined && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-raised px-1.5 py-0.5 text-[10px] font-extrabold leading-none tabular-nums" aria-label={priceLabel} title={priceLabel}>
                                    {t('fantasy.credits.price', { price: credits(player.price, lang) })}
                                    {delta !== null && (
                                        <span className={delta > 0 ? 'text-[rgb(var(--pro-up))]' : 'text-[rgb(var(--pro-down))]'} aria-hidden="true">
                                            {delta > 0 ? '↑' : '↓'}
                                            {credits(Math.abs(delta), lang)}
                                        </span>
                                    )}
                                </span>
                            )}
                        </span>
                        {seasonLine && <span className="truncate text-[10px] text-muted tabular-nums">{seasonLine}</span>}
                        {today ? (
                            <span className="truncate text-[10px] font-semibold text-muted">{today}</span>
                        ) : metrics.length && row.status !== 'postponed' ? (
                            <span className="truncate text-[10px] text-muted tabular-nums">
                                {metrics.map((metric, index) => (
                                    <React.Fragment key={metric.key}>
                                        {index > 0 && ' · '}
                                        <span className={metric.key === sort ? 'font-extrabold text-accent-ink' : 'font-semibold'}>{metric.text}</span>
                                    </React.Fragment>
                                ))}
                            </span>
                        ) : null}
                        {blocked && (
                            <span id={reasonId} className={`text-[11px] font-bold ${reason === 'postponed' || reason === 'budget' ? 'text-[rgb(var(--pro-down))]' : 'text-faint'}`}>
                                {reasonLine}
                            </span>
                        )}
                    </span>
                </button>
                <span className={`flex flex-col items-end justify-center pr-1.5 ${!locked ? 'bg-accent/[0.08]' : ''}`}>
                    <Num className="text-xl">{metricText(row)}</Num>
                    <span className="max-w-full truncate text-[9px] font-bold text-muted">{locked ? t('pro.fantasy.pick.today') : sortLabels[sort]}</span>
                </span>
                <span className="flex items-center justify-center">
                    <Last5Bars values={Array.isArray(player.last5) ? player.last5 : []} />
                </span>
                <span className="flex items-center justify-end">
                    {lockedIn ? (
                        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-raised text-muted" role="img" aria-label={t('pro.fantasy.pick.lockedIn', { name: player.name })}>
                            <Lock className="h-4 w-4" aria-hidden="true" />
                        </span>
                    ) : inTeam ? (
                        <button
                            type="button"
                            onClick={() => act(player)}
                            aria-label={actionLabel}
                            className={`flex h-11 w-11 items-center justify-center rounded-full ${captain ? 'bg-[rgb(var(--gold)/0.18)] text-[rgb(var(--pro-warn))]' : 'bg-[rgb(var(--pro-up)/0.14)] text-[rgb(var(--pro-up))]'}`}
                        >
                            {captain ? <Crown className="h-5 w-5" aria-hidden="true" /> : <Check className="h-5 w-5" aria-hidden="true" />}
                        </button>
                    ) : (
                        <button
                            type="button"
                            disabled={blocked}
                            onClick={() => act(player)}
                            aria-label={actionLabel}
                            aria-describedby={blocked ? reasonId : undefined}
                            className={`flex h-11 w-11 items-center justify-center rounded-full ${blocked ? 'border border-dashed border-line/30 text-muted' : 'bg-accent text-white'}`}
                        >
                            {reason === 'locked' ? <Lock className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-5 w-5" aria-hidden="true" />}
                        </button>
                    )}
                </span>
            </li>
        );
    };

    return (
        <section id="fantasy-pro-pick" aria-labelledby="fantasy-pro-pick-title" className="flex scroll-mt-4 flex-col gap-3">
            <ModuleHeader id="fantasy-pro-pick-title" title={t('pro.fantasy.pick.title')} aside={t('fantasyHelp.picker.count', { count: rows.length })} />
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
                    { value: 'B', label: t('pro.fantasy.pick.batters', { n: rules.batters, have: roleCount('B') }) },
                    { value: 'P', label: t('pro.fantasy.pick.pitchers', { n: rules.pitchers, have: roleCount('P') }) }
                ]}
            />
            <div {...segmentedPanelProps('fantasy-pro-role', role)} className="flex flex-col gap-3">
                {/* Siempre a la vista: cuántos faltan y cuántos créditos quedan */}
                <p className={`m-0 text-sm font-extrabold tabular-nums ${need.over ? 'text-[rgb(var(--pro-down))]' : ''}`} aria-live="polite">
                    {need.text}
                </p>
                <label className="flex h-11 min-w-0 items-center gap-2 rounded-2xl bg-surface px-3.5 shadow-card">
                    <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    <span className="sr-only">{t('fantasy.search')}</span>
                    <input type="search" value={filters.search} onChange={(event) => set({ search: event.target.value })} placeholder={t('fantasy.search')} className="min-w-0 flex-1 bg-transparent text-sm outline-none [&::-webkit-search-cancel-button]:hidden" />
                    {filters.search && (
                        <button type="button" onClick={() => set({ search: '' })} className="flex h-7 w-7 items-center justify-center rounded-full bg-raised text-muted" aria-label={t('fantasy.fans.clear')}>
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                    )}
                </label>
                <ChipRow label={t('fantasyHelp.picker.filters')}>
                    <ChipButton active={filters.available} onClick={() => set({ available: !filters.available })} className="px-3 text-xs">
                        {t('fantasyHelp.picker.available')}
                    </ChipButton>
                    {options.affordable && (
                        <ChipButton active={filters.affordable} onClick={() => set({ affordable: !filters.affordable })} className="px-3 text-xs">
                            {t('fantasyHelp.picker.affordable')}
                        </ChipButton>
                    )}
                    <ChipButton active={filters.starters} onClick={() => set({ starters: !filters.starters })} className="px-3 text-xs">
                        {t('fantasyHelp.picker.starters')}
                    </ChipButton>
                </ChipRow>
                {games.length > 1 && (
                    <ChipRow label={t('fantasyHelp.picker.byGame')}>
                        <ChipButton active={filters.gamePk === null} onClick={() => set({ gamePk: null })} className="px-3 text-xs">
                            {t('fantasyHelp.picker.allGames')}
                        </ChipButton>
                        {games.map((game) => (
                            <ChipButton key={game.gamePk} active={filters.gamePk === game.gamePk} onClick={() => set({ gamePk: game.gamePk, teamId: null })} className="px-3 text-xs tabular-nums">
                                {`${game.away}-${game.home}${game.tbd ? '' : ` ${shortTime(game.date, lang)}`}`}
                            </ChipButton>
                        ))}
                    </ChipRow>
                )}
                <ChipRow label={t('fantasyHelp.picker.byTeam')}>
                    <ChipButton active={filters.teamId === null} onClick={() => set({ teamId: null })} className="px-3 text-xs">
                        {t('fantasyHelp.picker.allTeams')}
                    </ChipButton>
                    {Object.values(day.teams).map((team) => (
                        <ChipButton key={team.id} active={filters.teamId === team.id} onClick={() => set({ teamId: team.id, gamePk: null })} icon={<TeamLogo team={{ ...team, name: team.abbrev }} size={22} />} className="pl-1.5 pr-3 text-xs">
                            {team.abbrev}
                        </ChipButton>
                    ))}
                </ChipRow>
                <ChipRow label={t('fantasyHelp.picker.sort')}>
                    {options.sorts.map((option) => (
                        <ChipButton key={option} active={sort === option} onClick={() => setSort(option)} icon={sort === option ? <ArrowDownWideNarrow className="h-4 w-4" aria-hidden="true" /> : undefined} className="px-3 text-xs">
                            {sortLabels[option]}
                        </ChipButton>
                    ))}
                </ChipRow>
                {filtered && (
                    <button type="button" onClick={() => reset()} className="-my-2 min-h-[44px] self-start text-xs font-bold text-accent-ink">
                        {t('fantasyHelp.picker.clearFilters')}
                    </button>
                )}
                {full && filters.available && (
                    <ProNote tone="neutral">{`${role === 'P' ? t('fantasyHelp.reason.fullP', { count: rules.pitchers }) : t('fantasyHelp.reason.fullB', { n: rules.batters })}. ${t('fantasyHelp.picker.fullHint')}`}</ProNote>
                )}

                <div className="rounded-card bg-surface px-3 pb-2 pt-1 shadow-card">
                    <div aria-hidden="true" className="grid h-[30px] grid-cols-[minmax(0,1fr)_48px_40px_44px] items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.8px] text-muted min-[360px]:grid-cols-[minmax(0,1fr)_56px_40px_44px]">
                        <span>{t('pro.fantasy.pick.colPlayer')}</span>
                        <span className="truncate pr-1.5 text-right text-accent-ink">{sortLabels[sort]}</span>
                        <span className="text-center">{t('pro.fantasy.pick.colLast5')}</span>
                        <span />
                    </div>
                    <ul aria-label={t('pro.fantasy.pick.listLabel', { sort: sortLabels[sort] })}>
                        {shown.map(rowOf)}
                        {!shown.length && (
                            <li className="flex flex-col items-center gap-2 border-t border-line/10 py-6 text-center text-sm text-muted">
                                <span>{filters.available ? t('fantasyHelp.picker.emptyAvailable') : t('fantasyHelp.picker.empty')}</span>
                                {filtered && (
                                    <button type="button" onClick={() => reset({ available: false })} className="min-h-[44px] font-bold text-accent-ink">
                                        {t('fantasyHelp.picker.clearFilters')}
                                    </button>
                                )}
                            </li>
                        )}
                    </ul>
                    {rows.length > shown.length && (
                        <button type="button" onClick={() => setLimit((value) => value + PAGE * 2)} className="mt-1 flex min-h-[44px] w-full items-center justify-center rounded-full bg-raised text-[13px] font-bold">
                            {t('pro.fantasy.pick.more', { count: rows.length - shown.length })}
                        </button>
                    )}
                </div>
            </div>
        </section>
    );
};
