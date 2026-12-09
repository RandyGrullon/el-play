import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, Plus, Search, Trophy, UserX, Users, X } from 'lucide-react';
import type { LeagueId } from '../../../types';
import { ErrorState, OfflineState, Skeleton, waitingForNetwork } from '../../ui/States';
import { ChipButton, ChipRow, Enter, ModuleHeader, ProNote } from '../kit';
import { MIN_SEARCH, SEASON_TOP, cleanSearch, useFanSearch } from '../../../lib/fans';
import { useFantasySeasonPro } from '../../../lib/pro/liga';
import type { LeagueInfo } from '../../../lib/pro/fantasy';
import type { SeasonRankingProRow } from '../../../types/pro-liga';
import { FanAvatar, fanLabel } from '../../fantasy/FanProfile';
import { FanRow, type OpenFan } from '../../fantasy/FanSearch';
import { SeasonRows, shortDayName } from '../fantasy/TablePro';
import { Num, fmtPts, ordinal } from '../fantasy/bits';

interface ProFansProps {
    league: LeagueId;
    userId: string;
    leagues: LeagueInfo[];
    onOpen: OpenFan;
    onOpenLeagues: () => void;
}

const enough = (text: string) => Array.from(cleanSearch(text)).length >= MIN_SEARCH;

type Ranked = SeasonRankingProRow & { rank: number };

const withRank = (rows: SeasonRankingProRow[], local: boolean): Ranked[] => {
    const list = [...rows].sort((a, b) => b.points - a.points);
    let rank = 0;
    return list.map((row, index) => {
        if (index === 0 || row.points !== list[index - 1].points) rank = index + 1;
        return { ...row, rank: local ? rank : row.rank ?? rank };
    });
};

// Fanáticos PRO: buscar por nombre, otros fanáticos para mirar (el líder, el de tu liga, el de arriba y el de abajo)
// y la tabla de la temporada con flechas, distancia al de arriba y filtro por liga privada.
export const ProFans: React.FC<ProFansProps> = ({ league, userId, leagues, onOpen, onOpenLeagues }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const input = useRef<HTMLInputElement>(null);
    const [text, setText] = useState('');
    const [q, setQ] = useState('');
    const [scope, setScope] = useState('all');
    useEffect(() => {
        const timer = setTimeout(() => setQ(text), 300);
        return () => clearTimeout(timer);
    }, [text]);

    const search = useFanSearch(q);
    const general = useFantasySeasonPro(league);
    const members = scope === 'all' ? undefined : leagues.find((item) => item.id === scope)?.members.map((member) => member.userId);
    const scoped = useFantasySeasonPro(league, members, !!members);
    const table = members ? scoped : general;
    const allRows = useMemo(() => withRank(general.data?.ranking ?? [], false), [general.data]);
    const rows = useMemo(() => (members ? withRank(scoped.data?.ranking ?? [], true) : allRows), [members, scoped.data, allRows]);
    const byId = useMemo(() => new Map(allRows.map((row) => [row.userId, row])), [allRows]);
    const total = general.data?.total ?? allRows.length;
    const searching = enough(q) && enough(text);
    const settling = enough(text) && cleanSearch(text) !== cleanSearch(q);
    const results = search.data ?? [];
    const firstDay = (general.data?.daily.length ?? 0) <= 1;
    const lastDate = general.data?.lastDate;

    // Otros fanáticos para mirar: el líder, quien encabeza tu liga, el de arriba y el de abajo de ti
    const suggestions = useMemo(() => {
        const out: { row: Ranked; tag: string; Icon: typeof Trophy }[] = [];
        const add = (row: Ranked | undefined, tag: string, Icon: typeof Trophy) => {
            if (row && row.userId !== userId && !out.some((item) => item.row.userId === row.userId)) out.push({ row, tag, Icon });
        };
        add(allRows[0], t('pro.fanaticos.others.leader'), Trophy);
        const myLeague = leagues[0];
        if (myLeague) {
            const ids = new Set(myLeague.members.map((member) => member.userId));
            add(allRows.find((row) => ids.has(row.userId)), t('pro.fanaticos.others.leagueLeader'), Users);
        }
        const mine = allRows.findIndex((row) => row.userId === userId);
        if (mine > 0) add(allRows[mine - 1], t('pro.fanaticos.others.above'), Eye);
        if (mine >= 0) add(allRows[mine + 1], t('pro.fanaticos.others.below'), Eye);
        return out;
    }, [allRows, leagues, userId, t]);

    const detailOf = (id: string) => {
        const row = byId.get(id);
        if (row) return t('fantasy.fans.rankDetail', { rank: row.rank, count: row.days });
        return allRows.length >= SEASON_TOP ? t('fantasy.fans.outsideTop', { n: SEASON_TOP }) : t('fantasy.fans.noSeason');
    };

    return (
        <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
                <label className="flex h-[52px] items-center gap-2.5 rounded-2xl bg-surface px-4 shadow-card">
                    <Search className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                    <span className="sr-only">{t('fantasy.fans.search')}</span>
                    <input
                        ref={input}
                        type="search"
                        value={text}
                        onChange={(event) => setText(event.target.value)}
                        placeholder={total > 1 ? t('pro.fanaticos.searchCount', { count: total }) : t('fantasy.fans.search')}
                        enterKeyHint="search"
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        maxLength={40}
                        className="min-w-0 flex-1 bg-transparent text-[15px] outline-none [&::-webkit-search-cancel-button]:hidden"
                    />
                    {text && (
                        <button
                            type="button"
                            onClick={() => {
                                setText('');
                                input.current?.focus();
                            }}
                            className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted"
                            aria-label={t('fantasy.fans.clear')}
                        >
                            <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                    )}
                </label>
                {text.trim() && !enough(text) && <p className="px-1 text-xs font-semibold text-muted">{t('fantasy.fans.minChars', { n: MIN_SEARCH })}</p>}
            </div>

            {(searching || settling) && (
                <section aria-labelledby="fanaticos-results" className="flex flex-col gap-2">
                    <ModuleHeader id="fanaticos-results" title={t('fantasy.fans.results')} />
                    {waitingForNetwork(search) ? (
                        <OfflineState />
                    ) : settling || search.isPending ? (
                        <Skeleton className="h-[150px] rounded-card" />
                    ) : search.isError ? (
                        <ErrorState error={search.error} onRetry={() => search.refetch()} compact />
                    ) : results.length ? (
                        <ul className="card divide-y divide-line/10 overflow-hidden">
                            {results.map((fan) => (
                                <li key={fan.id}>
                                    <FanRow userId={fan.id} name={fan.name} own={fan.id === userId} onOpen={onOpen} detail={detailOf(fan.id)} />
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <div className="card flex flex-col items-center gap-2 px-6 py-8 text-center">
                            <UserX className="h-7 w-7 text-faint" aria-hidden="true" />
                            <p className="font-semibold [overflow-wrap:anywhere]">{t('fantasy.fans.noResults', { q: cleanSearch(q) })}</p>
                            <p className="text-sm text-muted">{t('fantasy.fans.noResultsHint')}</p>
                        </div>
                    )}
                    <p className="sr-only" aria-live="polite">
                        {searching && !settling && search.isSuccess ? t('fantasy.fans.resultsCount', { count: results.length }) : ''}
                    </p>
                </section>
            )}

            {suggestions.length > 0 && (
                <section aria-labelledby="fanaticos-others" className="flex flex-col gap-2.5">
                    <ModuleHeader id="fanaticos-others" title={t('pro.fanaticos.others.title')} />
                    <ul className="-mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 scrollbar-none" style={{ scrollPaddingInline: 16 }}>
                        {suggestions.map(({ row, tag, Icon }, index) => (
                            <Enter as="li" key={row.userId} index={index} className="w-[176px] shrink-0 snap-start">
                                <button
                                    type="button"
                                    onClick={() => onOpen(row.userId, row.name)}
                                    aria-label={`${t('fantasy.fans.viewProfile', { name: fanLabel(t, row.name, false) })}, ${tag}, ${fmtPts(row.points)} ${t('pro.fantasy.pts')}, #${row.rank}`}
                                    className={`flex h-full w-full flex-col gap-2 rounded-2xl p-3 text-left ${index === 0 ? 'bg-[rgb(var(--pro-fantasy)/0.12)] shadow-[inset_0_0_0_1.5px_rgb(var(--pro-fantasy)/0.6)]' : 'bg-surface shadow-card'}`}
                                >
                                    <span className="flex items-center gap-2">
                                        <FanAvatar name={row.name} size={32} />
                                        <span className="min-w-0 flex-1 truncate text-[13px] font-extrabold">{fanLabel(t, row.name, false)}</span>
                                    </span>
                                    <span className="flex items-center gap-1 text-[11px] font-semibold text-muted">
                                        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                        <span className="truncate">{tag}</span>
                                    </span>
                                    <span className="flex items-baseline gap-1.5">
                                        <Num className="text-[26px]">{fmtPts(row.points)}</Num>
                                        <span className="text-[11px] font-semibold text-muted">
                                            {t('pro.fantasy.pts')} · {ordinal(row.rank, lang)}
                                        </span>
                                    </span>
                                </button>
                            </Enter>
                        ))}
                    </ul>
                </section>
            )}

            <section aria-labelledby="fanaticos-table" className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-2">
                    <h2 id="fanaticos-table" className="m-0 text-[22px] font-black tracking-[-0.5px]">
                        {t('pro.fantasy.table.title')}
                    </h2>
                    {lastDate && <span className="shrink-0 text-[11px] font-semibold text-muted">{t('pro.fantasy.table.dayN', { n: general.data?.daily.length ?? 0, day: shortDayName(lastDate, lang) })}</span>}
                </div>
                <div className="flex flex-col gap-3 rounded-card bg-surface p-3 shadow-card">
                    <ChipRow label={t('pro.fantasy.table.scope')} bleed={false}>
                        <ChipButton active={scope === 'all'} onClick={() => setScope('all')}>
                            {t('pro.fantasy.table.general')}
                        </ChipButton>
                        {leagues.map((item) => (
                            <ChipButton key={item.id} active={scope === item.id} onClick={() => setScope(item.id)}>
                                {item.name}
                            </ChipButton>
                        ))}
                        <button type="button" onClick={onOpenLeagues} aria-label={t('pro.fantasy.leagues.open')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-dashed border-line/30 text-muted hover:text-ink">
                            <Plus className="h-5 w-5" aria-hidden="true" />
                        </button>
                    </ChipRow>
                    {waitingForNetwork(table) ? (
                        <OfflineState />
                    ) : table.isPending ? (
                        <Skeleton className="h-[260px] rounded-2xl" />
                    ) : table.isError && !table.data ? (
                        <ErrorState error={table.error} onRetry={() => table.refetch()} compact />
                    ) : !rows.length ? (
                        <ProNote tone="neutral">{members ? t('fantasy.fans.emptyLeague') : t('fantasy.fans.emptySeason')}</ProNote>
                    ) : (
                        <SeasonRows rows={rows} me={userId} metric="above" firstDay={firstDay} onOpen={onOpen} label={t('pro.fantasy.table.title')} avatars />
                    )}
                    {rows.length > 0 && (
                        <div className="flex flex-col gap-1 px-1 text-[11px] leading-snug text-muted">
                            <p>
                                {members
                                    ? t('pro.fanaticos.table.leagueNote', { count: rows.length, rank: ordinal(rows.find((row) => row.userId === userId)?.rank ?? 0, lang) })
                                    : t('pro.fanaticos.table.note', { count: total, rank: byId.get(userId) ? ordinal(byId.get(userId)!.rank, lang) : '—' })}
                            </p>
                            <p>
                                <b className="text-ink">{t('pro.fantasy.table.move')}</b> {firstDay ? t('pro.fantasy.table.moveFirst') : t('pro.fantasy.table.moveHint')}
                            </p>
                            <p>
                                <b className="text-ink">{t('pro.fantasy.table.diff')}</b> {t('pro.fanaticos.table.diffNote')}
                            </p>
                        </div>
                    )}
                </div>
            </section>
        </div>
    );
};
