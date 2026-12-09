import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Columns, Copy, Lock, LogOut, Share2 } from 'lucide-react';
import type { LeagueId } from '../../../types';
import { BottomSheet } from '../../ui/BottomSheet';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { ErrorState, Skeleton } from '../../ui/States';
import { ChipButton, ChipRow, ModuleHeader, ProButton, ProNote, ProSegmented, segmentedPanelProps, shortName } from '../kit';
import { localeFor } from '../../../lib/format';
import { createLeague, joinLeague } from '../../../lib/account';
import { useFantasySeasonPro } from '../../../lib/pro/liga';
import { leaguesKey, leaveLeague, ranked, useDayRivals, type LeagueInfo } from '../../../lib/pro/fantasy';
import { useLeagueWeeks } from '../../../lib/fantasyLeagues';
import { effectiveEntry, isLocked, playerScore, pickPoints, rulesOf, teamPoints, type FantasyDay, type FantasyPlayer } from '../../../lib/fantasy';
import { fanLabel } from '../../fantasy/FanProfile';
import type { OpenFan } from '../../fantasy/FanSearch';
import { LeagueOwnerTools, LeagueWeeks } from '../../fantasy/LeagueWeeks';
import { credits } from '../../fantasy/fantasyUi';
import { showToast } from '../../../lib/toast';
import { Num, fmtPts } from './bits';

interface LeaguesSheetProps {
    league: LeagueId;
    userId: string;
    /** El día que se está viendo (sin él, no hay tabla del día ni «Comparar equipos») */
    day: FantasyDay | undefined;
    leagues: LeagueInfo[];
    loading: boolean;
    error: unknown;
    onRetry: () => void;
    onClose: () => void;
    /** Abre el perfil de un fanático (la hoja se cierra) */
    onOpenFan: OpenFan;
}

const SHOWN = 4;

// Ligas privadas en una hoja: la tabla de cada liga del día, de la semana (si el servidor la tiene, con el campeón de la
// semana pasada) o de la temporada, sus miembros, el código para copiar o compartir, comparar los equipos del día (lo
// de un juego que no ha empezado no se ve), salir y, para el dueño, renombrar, sacar a alguien o borrarla. Abajo, crear
// o unirse a otra.
export const LeaguesSheet: React.FC<LeaguesSheetProps> = ({ league, userId, day, leagues, loading, error, onRetry, onClose, onOpenFan }) => {
    const { t } = useTranslation();
    const client = useQueryClient();
    const [selected, setSelected] = useState<string | null>(null);
    const current = leagues.find((item) => item.id === selected) ?? leagues[0] ?? null;
    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState<'create' | 'join' | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const refresh = () => client.invalidateQueries({ queryKey: leaguesKey(userId) });
    const openFan: OpenFan = (id, fanName) => {
        onClose();
        onOpenFan(id, fanName);
    };

    return (
        <BottomSheet open onClose={onClose} title={t('pro.fantasy.leagues.title')} tall>
            <div className="flex flex-col gap-4 pb-6">
                {loading ? (
                    <Skeleton className="h-[320px] rounded-card" />
                ) : error && !leagues.length ? (
                    <ErrorState error={error} onRetry={onRetry} compact />
                ) : current ? (
                    <>
                        {leagues.length > 1 && (
                            <ChipRow label={t('pro.fantasy.leagues.pick')} bleed={false}>
                                {leagues.map((item) => (
                                    <ChipButton key={item.id} active={item.id === current.id} onClick={() => setSelected(item.id)}>
                                        {item.name}
                                    </ChipButton>
                                ))}
                            </ChipRow>
                        )}
                        <LeagueDetail
                            key={current.id}
                            league={league}
                            userId={userId}
                            day={day}
                            info={current}
                            onLeft={refresh}
                            onOpenFan={openFan}
                            onChanged={(change) => {
                                if (change === 'deleted') setSelected(null);
                                refresh();
                            }}
                        />
                    </>
                ) : (
                    <ProNote tone="info" title={t('pro.fantasy.leagues.noneTitle')}>
                        {t('pro.fantasy.leagues.none')}
                    </ProNote>
                )}

                <section aria-labelledby="fantasy-pro-leagues-new" className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card">
                    <ModuleHeader id="fantasy-pro-leagues-new" title={t('pro.fantasy.leagues.newTitle')} />
                    <form
                        className="flex gap-2"
                        onSubmit={async (event) => {
                            event.preventDefault();
                            if (!name.trim() || busy) return;
                            setBusy('create');
                            const created = await createLeague(name).catch(() => null);
                            setBusy(null);
                            setMessage(created?.[0]?.code ? t('fantasy.created', { code: created[0].code }) : t('account.errors.unknown'));
                            setName('');
                            refresh();
                        }}
                    >
                        <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={40} placeholder={t('fantasy.newLeague')} aria-label={t('fantasy.newLeague')} className="h-11 min-w-0 flex-1 rounded-2xl bg-raised px-3 text-sm outline-none focus:ring-2 focus:ring-accent" />
                        <button type="submit" disabled={busy !== null} className="h-11 shrink-0 rounded-full bg-ink px-4 text-sm font-bold text-bg disabled:opacity-50">
                            {t('fantasy.create')}
                        </button>
                    </form>
                    <form
                        className="flex gap-2"
                        onSubmit={async (event) => {
                            event.preventDefault();
                            if (!code.trim() || busy) return;
                            setBusy('join');
                            const ok = await joinLeague(code)
                                .then(() => true)
                                .catch(() => false);
                            setBusy(null);
                            setMessage(ok ? t('fantasy.joined') : t('fantasy.badCode'));
                            setCode('');
                            refresh();
                        }}
                    >
                        <input
                            value={code}
                            onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                            required
                            maxLength={6}
                            placeholder={t('fantasy.code')}
                            aria-label={t('fantasy.code')}
                            autoCapitalize="characters"
                            autoComplete="off"
                            className="h-11 min-w-0 flex-1 rounded-2xl bg-raised px-3 text-sm uppercase tracking-widest outline-none focus:ring-2 focus:ring-accent"
                        />
                        <button type="submit" disabled={busy !== null} className="h-11 shrink-0 rounded-full bg-accent px-4 text-sm font-bold text-white disabled:opacity-50">
                            {t('fantasy.join')}
                        </button>
                    </form>
                    {message && (
                        <p className="text-sm font-semibold" role="status">
                            {message}
                        </p>
                    )}
                </section>
            </div>
        </BottomSheet>
    );
};

type Period = 'day' | 'week' | 'season';

interface LeagueDetailProps {
    league: LeagueId;
    userId: string;
    day: FantasyDay | undefined;
    info: LeagueInfo;
    onLeft: () => void;
    onOpenFan: OpenFan;
    onChanged: (change: 'renamed' | 'removed' | 'deleted') => void;
}

const LeagueDetail: React.FC<LeagueDetailProps> = ({ league, userId, day, info, onLeft, onOpenFan, onChanged }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const ids = useMemo(() => info.members.map((member) => member.userId), [info.members]);
    const names = useMemo(() => Object.fromEntries(info.members.map((member) => [member.userId, member.name])), [info.members]);
    const season = useFantasySeasonPro(league, ids);
    const [all, setAll] = useState(false);
    const [compare, setCompare] = useState(false);
    const [confirm, setConfirm] = useState(false);
    // Día / Semana / Temporada, como la Tabla del Lite y la app (la semana solo si el servidor la tiene)
    const [chosenPeriod, setPeriod] = useState<Period>(day ? 'day' : 'season');
    const weeks = useLeagueWeeks(league, ids);
    const hasWeeks = weeks.isSuccess && weeks.data.weeks.length > 0;
    const period: Period = chosenPeriod === 'week' && !hasWeeks ? (day ? 'day' : 'season') : chosenPeriod === 'day' && !day ? 'season' : chosenPeriod;
    const rows = useMemo(() => ranked([...(season.data?.ranking ?? [])].sort((a, b) => b.points - a.points)), [season.data]);
    const owner = info.members.find((member) => member.userId === info.owner);
    const others = info.members.length - rows.length;
    const mine = rows.findIndex((row) => row.userId === userId);
    // Los primeros y tu fila (aunque vayas más abajo)
    const shown = all ? rows : mine >= SHOWN ? [...rows.slice(0, SHOWN - 1), rows[mine]] : rows.slice(0, SHOWN);
    const shareText = t('pro.fantasy.leagues.shareText', { name: info.name, code: info.code });

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(info.code);
            showToast(t('pro.fantasy.leagues.copied'));
        } catch {
            showToast(t('pro.fantasy.leagues.copyFailed'));
        }
    };
    const share = async () => {
        const url = `${window.location.origin}/fantasy`;
        try {
            if (navigator.share) await navigator.share({ title: 'El Play Fantasy', text: shareText, url });
            else window.open(`https://wa.me/?text=${encodeURIComponent(`${shareText}\n${url}`)}`, '_blank', 'noopener');
        } catch {
            /* el usuario cerró la lista de apps */
        }
    };
    const leave = async () => {
        // Toca dos veces: la primera pide confirmar
        if (!confirm) {
            setConfirm(true);
            return;
        }
        try {
            await leaveLeague(info.id, userId);
            showToast(t('pro.fantasy.leagues.left', { name: info.name }));
            onLeft();
        } catch {
            showToast(t('account.errors.unknown'));
        }
        setConfirm(false);
    };

    return (
        <section aria-labelledby="fantasy-pro-league-name" className="flex flex-col gap-3.5 rounded-card bg-surface p-4 shadow-card">
            <div className="flex flex-col gap-1">
                <span className="text-[10px] font-extrabold uppercase tracking-[1.4px] text-muted">{t('pro.fantasy.leagues.eyebrow')}</span>
                <h3 id="fantasy-pro-league-name" className="m-0 text-[24px] font-black leading-tight tracking-[-0.5px] [overflow-wrap:anywhere]">
                    {info.name}
                </h3>
                <p className="m-0 text-xs text-muted">
                    {t('pro.fantasy.leagues.members', { count: info.members.length })}
                    {owner && info.createdAt ? ` · ${t('pro.fantasy.leagues.createdBy', { name: fanLabel(t, owner.name, owner.userId === userId), date: new Date(info.createdAt).toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'short' }) })}` : ''}
                </p>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-raised px-3.5 py-3">
                <div className="flex min-w-0 flex-col gap-1">
                    <span className="text-[11px] font-extrabold uppercase tracking-[1px] text-muted">{t('pro.fantasy.leagues.code')}</span>
                    <Num className="text-[30px] tracking-[2px]">{info.code}</Num>
                </div>
                <div className="flex shrink-0 gap-2">
                    <button type="button" onClick={copy} aria-label={t('pro.fantasy.leagues.copy')} className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-ink shadow-card">
                        <Copy className="h-[18px] w-[18px]" aria-hidden="true" />
                    </button>
                    <button type="button" onClick={share} aria-label={t('pro.fantasy.leagues.share')} className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-white">
                        <Share2 className="h-[18px] w-[18px]" aria-hidden="true" />
                    </button>
                </div>
            </div>
            <ProSegmented<Period>
                value={period}
                onChange={setPeriod}
                label={t('fantasyLeagues.period')}
                idPrefix={`fantasy-pro-league-period-${info.id}`}
                size="sm"
                options={[
                    ...(day ? [{ value: 'day' as const, label: t('games.today') }] : []),
                    ...(hasWeeks ? [{ value: 'week' as const, label: t('fantasyLeagues.week') }] : []),
                    { value: 'season' as const, label: t('pro.fantasy.leagues.season') }
                ]}
            />
            <div {...segmentedPanelProps(`fantasy-pro-league-period-${info.id}`, period)} className="flex flex-col gap-3">
                {period === 'day' && day ? (
                    <DayTable league={league} userId={userId} day={day} members={ids} names={names} />
                ) : period === 'week' ? (
                    <LeagueWeeks fantasyLeague={league} members={ids} ownId={userId} onOpen={onOpenFan} names={names} />
                ) : season.isPending ? (
                    <Skeleton className="h-[160px] rounded-2xl" />
                ) : season.isError && !season.data ? (
                    <ErrorState error={season.error} onRetry={() => season.refetch()} compact />
                ) : (
                    <table className="w-full table-fixed border-collapse text-left">
                        <caption className="sr-only">{t('pro.fantasy.leagues.tableLabel', { name: info.name })}</caption>
                        <colgroup>
                            <col className="w-9" />
                            <col />
                            <col className="w-24" />
                        </colgroup>
                        <thead>
                            <tr className="h-[30px] text-[10px] font-extrabold uppercase tracking-[0.8px] text-muted">
                                <th scope="col" className="pl-2 font-extrabold">
                                    #
                                </th>
                                <th scope="col" className="font-extrabold">
                                    {t('pro.fantasy.leagues.member')}
                                </th>
                                <th scope="col" className="pr-2 text-right font-extrabold">
                                    {t('pro.fantasy.leagues.season')}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {shown.map((row) => (
                                <tr key={row.userId} className={`h-10 ${row.userId === userId ? 'bg-accent/[0.12]' : ''}`}>
                                    <td className="pl-2 font-condensed text-base font-extrabold tabular-nums">{row.rank}</td>
                                    <td className={`truncate text-[13px] ${row.userId === userId ? 'font-extrabold' : 'font-semibold'}`}>{fanLabel(t, row.name, row.userId === userId)}</td>
                                    <td className="pr-2 text-right">
                                        <Num className="text-lg">{fmtPts(row.points)}</Num>
                                    </td>
                                </tr>
                            ))}
                            {!rows.length && (
                                <tr>
                                    <td colSpan={3} className="py-4 text-center text-sm text-muted">
                                        {t('fantasy.fans.emptyLeague')}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                )}
                {period === 'season' && (rows.length > SHOWN || others > 0) && (
                    <button type="button" onClick={() => setAll((value) => !value)} aria-expanded={all} className="-mt-1 min-h-[44px] self-start rounded-full px-2 text-xs font-bold text-accent-ink hover:bg-accent/10">
                        {all ? t('pro.fantasy.leagues.less') : t('pro.fantasy.leagues.more', { count: Math.max(0, rows.length - shown.length) + Math.max(0, others) })}
                    </button>
                )}
                {period === 'season' && all && others > 0 && <p className="-mt-2 text-[11px] text-muted">{t('pro.fantasy.leagues.noPoints', { count: others })}</p>}
            </div>
            <div className="grid grid-cols-2 gap-2">
                <ProButton icon={<Columns className="h-4 w-4" aria-hidden="true" />} onClick={() => setCompare((value) => !value)} aria-expanded={compare} disabled={!day} className="px-3">
                    {t('pro.fantasy.leagues.compare')}
                </ProButton>
                <ProButton icon={<LogOut className="h-4 w-4" aria-hidden="true" />} onClick={leave} className={`px-3 ${confirm ? 'bg-[rgb(var(--pro-down)/0.16)]' : ''} text-[rgb(var(--pro-down))]`}>
                    {confirm ? t('pro.fantasy.leagues.leaveConfirm') : t('pro.fantasy.leagues.leave')}
                </ProButton>
            </div>
            {compare && day && <CompareTeams league={league} userId={userId} day={day} members={ids} />}
            <LeagueOwnerTools league={{ id: info.id, code: info.code, name: info.name, owner: info.owner, members: ids }} fantasyLeague={league} ownId={userId} onChanged={onChanged} names={names} />
        </section>
    );
};

/** La tabla del día de la liga: cada equipo como estaba al empezar cada juego; los empates comparten el puesto */
const DayTable: React.FC<{ league: LeagueId; userId: string; day: FantasyDay; members: string[]; names: Record<string, string | null> }> = ({ league, userId, day, members, names }) => {
    const { t } = useTranslation();
    const live = day.games.some((game) => game.state === 'live');
    const rivals = useDayRivals(league, day.date, members, live);
    if (rivals.isPending) return <Skeleton className="h-[160px] rounded-2xl" />;
    if (rivals.isError) return <ErrorState error={rivals.error} onRetry={() => rivals.refetch()} compact />;
    const rows = ranked(
        (rivals.data ?? [])
            .map((rival) => {
                const entry = effectiveEntry(day, rival.entry);
                return { userId: rival.userId, name: names[rival.userId] ?? rival.name, points: Math.round((teamPoints(day, entry) + pickPoints(day, entry)) * 10) / 10 };
            })
            .sort((a, b) => b.points - a.points || a.userId.localeCompare(b.userId))
    );
    if (!rows.length) return <p className="py-4 text-center text-sm text-muted">{t('fantasy.emptyTable')}</p>;
    return (
        <ol className="flex flex-col" aria-label={t('pro.fantasy.table.dayTitle', { day: t('games.today').toLowerCase() })}>
            {rows.map((row) => {
                const own = row.userId === userId;
                return (
                    <li key={row.userId} className={`flex h-10 items-center gap-2 rounded-2xl px-2 ${own ? 'bg-accent/[0.12]' : ''}`}>
                        <span className="w-7 font-condensed text-base font-extrabold tabular-nums">{row.rank}</span>
                        <span className={`min-w-0 flex-1 truncate text-[13px] ${own ? 'font-extrabold' : 'font-semibold'}`}>{fanLabel(t, row.name, own)}</span>
                        <Num className="text-lg">{fmtPts(row.points)}</Num>
                    </li>
                );
            })}
        </ol>
    );
};

/** Los equipos del día de los miembros: cada pelotero se ve cuando empieza su juego (los tuyos siempre) */
const CompareTeams: React.FC<{ league: LeagueId; userId: string; day: FantasyDay; members: string[] }> = ({ league, userId, day, members }) => {
    const { t, i18n } = useTranslation();
    const live = day.games.some((game) => game.state === 'live');
    const rivals = useDayRivals(league, day.date, members, live);
    const times = rulesOf(day).captain;
    if (rivals.isPending) return <Skeleton className="h-[200px] rounded-2xl" />;
    if (rivals.isError) return <ErrorState error={rivals.error} onRetry={() => rivals.refetch()} compact />;
    const teams = (rivals.data ?? [])
        .map((rival) => {
            const entry = effectiveEntry(day, rival.entry);
            return { ...rival, entry, points: teamPoints(day, entry) + pickPoints(day, entry) };
        })
        .sort((a, b) => b.points - a.points);
    if (!teams.length) return <p className="text-sm text-muted">{t('fantasy.emptyTable')}</p>;
    return (
        <ul className="flex flex-col gap-2" aria-label={t('pro.fantasy.leagues.compareLabel')}>
            {teams.map((team) => {
                const own = team.userId === userId;
                const players = team.entry.lineup.map((id) => day.players.find((player) => player.id === id)).filter((player): player is FantasyPlayer => !!player);
                return (
                    <li key={team.userId} className={`flex flex-col gap-2 rounded-2xl p-3 ${own ? 'bg-accent/[0.10]' : 'bg-raised'}`}>
                        <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[13px] font-extrabold">{fanLabel(t, team.name, own)}</span>
                            <Num className="text-lg">
                                {fmtPts(team.points)} <span className="font-display text-xs font-bold text-muted">{t('pro.fantasy.pts')}</span>
                            </Num>
                        </div>
                        <ul className="flex flex-wrap gap-1.5">
                            {players.map((player) => {
                                const hidden = !own && !isLocked(day, player);
                                const club = day.teams[player.teamId];
                                return hidden ? (
                                    <li key={player.id} className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-muted" aria-label={t('fantasy.fans.hidden')} role="img">
                                        <Lock className="h-4 w-4" aria-hidden="true" />
                                    </li>
                                ) : (
                                    <li key={player.id} className="flex items-center gap-1.5 rounded-full bg-surface py-0.5 pl-0.5 pr-2.5">
                                        <PlayerPhoto personId={player.id} name={player.name} size={36} team={club ? { id: club.id, logo: club.logo, color: club.color } : null} />
                                        <span className="text-[11px] font-bold">
                                            {shortName(player.name)}
                                            {team.entry.captain === player.id ? ` ×${credits(times, i18n.language)}` : ''} · {fmtPts(playerScore(team.entry, player, times))}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                    </li>
                );
            })}
        </ul>
    );
};
