import React from 'react';
import { useTranslation } from 'react-i18next';
import { Share2 } from 'lucide-react';
import type { StatsTeam } from '../../../lib/stats';
import type { ProPlayerRow } from '../../../types/pro-liga';
import { leaderBar, type LeaderBoard, type RankedLeader } from '../../../lib/pro/posiciones';
import { CountUp, GrowBar, mix, teamInk, useInView } from '../kit';
import { leaderDetail } from './detail';
import { LeaderPhoto } from './LeaderPhoto';

interface LeaderCardProps {
    board: LeaderBoard;
    teams: Record<string, StatsTeam>;
    onOpen: (row: ProPlayerRow) => void;
    onShare: (board: LeaderBoard) => void;
    /** Rótulo corto sin confusiones («Sanó», «B. De La Cruz»; ver shortLabels) */
    label: (row: ProPlayerRow) => string;
}

const NEUTRAL = '#64748b';

/** Puesto con empate: «T-4» */
export const rankText = (item: Pick<RankedLeader, 'rank' | 'tied'>) => (item.tied ? `T-${item.rank}` : String(item.rank));

/** Degradado de los dos tonos del equipo: hacia oscuro si el texto va blanco, hacia claro si va oscuro (AGU) */
export const teamGradient = (color: string) => {
    const ink = teamInk(color);
    return `linear-gradient(135deg, ${color} 0%, ${mix(color, ink === '#ffffff' ? '#000000' : '#ffffff', 0.32)} 100%)`;
};

// Tarjeta de una categoría del tablero: el N.º 1 con foto sobre el degradado de su equipo y un detalle útil, y las
// filas 2-10 con mini foto, nombre, sigla y una barra proporcional al líder (desde el promedio de la liga en las tasas).
export const LeaderCard: React.FC<LeaderCardProps> = ({ board, teams, onOpen, onShare, label }) => {
    const { t } = useTranslation();
    const [ref, seen] = useInView<HTMLOListElement>();
    const { category, leaders, tiedOut, average } = board;
    const title = t(`pro.lideres.categories.${category.id}.title`);
    const abbr = t(`pro.lideres.categories.${category.id}.abbr`);
    const first = leaders[0];
    const rest = leaders.slice(1);
    const teamOf = (row: ProPlayerRow) => (row.teamId !== null ? teams[row.teamId] : undefined);
    const firstTeam = first ? teamOf(first.row) : undefined;
    const color = firstTeam?.color ?? NEUTRAL;
    const ink = teamInk(color);

    return (
        <article className="flex min-w-0 flex-col rounded-[20px] bg-surface px-1.5 pb-2.5 shadow-card ring-1 ring-inset ring-line/[0.06]" aria-label={title}>
            {/* Como el diseño: título de 13.5 px y el botón de compartir pegado al borde, para que «Poder aislado» quepa */}
            <header className="flex min-h-11 items-center gap-0.5 pl-1.5">
                <h3 className="line-clamp-2 min-w-0 flex-1 break-words text-[13.5px] font-extrabold leading-[1.1] tracking-[-0.2px]">
                    {title}
                    <span className="ml-[5px] text-[10px] font-extrabold tracking-[0.6px] text-muted">{abbr}</span>
                </h3>
                {first && (
                    <button
                        type="button"
                        onClick={() => onShare(board)}
                        aria-label={t('pro.lideres.board.share', { category: title })}
                        className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink"
                    >
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-raised">
                            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                    </button>
                )}
            </header>

            {!first ? (
                <p className="rounded-2xl bg-raised px-3 py-6 text-center text-xs font-semibold text-muted">
                    {category.kind === 'rate' ? t('pro.lideres.board.emptyRate') : t('pro.lideres.board.empty')}
                </p>
            ) : (
                <>
                    <button
                        type="button"
                        onClick={() => onOpen(first.row)}
                        aria-label={t('pro.lideres.board.heroAria', { rank: rankText(first), name: first.row.name, team: firstTeam?.abbrev ?? '', value: first.display, category: title })}
                        className="relative flex min-h-[150px] flex-col overflow-hidden rounded-2xl p-3 text-left"
                        style={{ background: teamGradient(color), color: ink }}
                    >
                        <span aria-hidden="true" className="self-start rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.6px]" style={{ backgroundColor: ink === '#ffffff' ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.45)' }}>
                            {first.tied ? t('pro.lideres.board.rankTied', { rank: first.rank, team: firstTeam?.abbrev ?? '' }) : t('pro.lideres.board.rank', { team: firstTeam?.abbrev ?? '' })}
                        </span>
                        <span aria-hidden="true" className="mt-1 flex items-end justify-between gap-1">
                            <span className="font-condensed text-[38px] font-extrabold leading-none tracking-tight tabular-nums">
                                <CountUp value={first.value} format={category.format} />
                            </span>
                            <LeaderPhoto personId={first.row.id} name={first.row.name} size={56} color={color} teamId={first.row.teamId} logo={firstTeam?.logo} hero className="-mb-1" />
                        </span>
                        <span aria-hidden="true" className="mt-2 line-clamp-2 text-[15px] font-black leading-tight">
                            {first.row.name}
                        </span>
                        <span aria-hidden="true" className="mt-0.5 line-clamp-2 text-[11px] font-semibold leading-snug opacity-85">
                            {leaderDetail(category.id, first.row, t)}
                        </span>
                    </button>

                    <ol ref={ref} className="mt-1.5">
                        {rest.map((item, index) => {
                            const team = teamOf(item.row);
                            const barColor = team?.color ?? NEUTRAL;
                            return (
                                <li key={item.row.id}>
                                    <button
                                        type="button"
                                        onClick={() => onOpen(item.row)}
                                        aria-label={t('pro.lideres.board.rowAria', { rank: rankText(item), name: item.row.name, team: team?.abbrev ?? '', value: item.display })}
                                        className="grid min-h-11 w-full grid-cols-[20px_22px_minmax(0,1fr)] items-center gap-1 rounded-xl text-left hover:bg-raised/70"
                                    >
                                        <span aria-hidden="true" className="whitespace-nowrap font-condensed text-[11px] font-bold tabular-nums text-muted">
                                            {rankText(item)}
                                        </span>
                                        <span aria-hidden="true" className="flex">
                                            <LeaderPhoto personId={item.row.id} name={item.row.name} size={22} color={barColor} teamId={item.row.teamId} logo={team?.logo} />
                                        </span>
                                        <span aria-hidden="true" className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1 gap-y-[3px]">
                                            <span className="truncate text-[11px] font-bold leading-[13px]">{label(item.row)}</span>
                                            <span className="text-right font-condensed text-[15px] font-bold tabular-nums leading-[13px]">{item.display}</span>
                                            <GrowBar value={leaderBar(item.value, first.value, category, average)} color={barColor} index={index} seen={seen} className="h-1" />
                                            <span className="text-right text-[10px] font-bold leading-none text-muted">{team?.abbrev ?? ''}</span>
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ol>

                    {(tiedOut.length > 0 || average !== null) && (
                        <div className="mt-1 flex items-start justify-between gap-2 px-1 text-[11px] font-semibold text-muted">
                            {tiedOut.length > 0 ? (
                                <details className="min-w-0">
                                    <summary className="flex min-h-11 cursor-pointer items-center font-extrabold text-ink/80">{t('pro.lideres.board.tiedOut', { count: tiedOut.length })}</summary>
                                    <p className="mt-0.5 leading-snug">
                                        {t('pro.lideres.board.tiedOutDetail', {
                                            rank: tiedOut[0].rank,
                                            value: tiedOut[0].display,
                                            names: tiedOut.map((item) => `${item.row.name} (${teamOf(item.row)?.abbrev ?? '—'})`).join(', ')
                                        })}
                                    </p>
                                </details>
                            ) : (
                                <span />
                            )}
                            {average !== null && category.kind === 'rate' && (
                                <span className="shrink-0 whitespace-nowrap">
                                    {t('pro.lideres.board.league')} <b className="font-extrabold text-ink/80">{category.format(average)}</b>
                                </span>
                            )}
                        </div>
                    )}
                </>
            )}
        </article>
    );
};
