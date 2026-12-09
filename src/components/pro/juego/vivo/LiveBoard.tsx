import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import { boardRows, gameErrors, type BoardCell } from '../../../../lib/pro/vivo';
import { TeamLogo } from '../../../ui/TeamLogo';
import { Flash, ProSection, shortName, teamInk } from '../../kit';
import { ordinal } from './parts';

// Pizarra por entradas: 1-9 (o las extras) con C H E LOB fijos a la derecha. Debajo de cada carrera van los hits
// y los dejados en base de esa entrada; el fondo se intensifica con los dejados y un punto rojo marca el error de
// ese equipo. La media entrada que se juega va con el color del equipo al bate.

interface LiveBoardProps {
    game: GameDetail;
    pro?: GamePro;
}

type Side = 'away' | 'home';

export const LiveBoard: React.FC<LiveBoardProps> = ({ game, pro }) => {
    const { t, i18n } = useTranslation();
    const board = boardRows(game, pro);
    const scroller = useRef<HTMLDivElement>(null);
    const live = game.state === 'live';
    const current = live && game.inning && (game.inning.state === 'Top' || game.inning.state === 'Bottom') ? { n: game.inning.n, side: (game.inning.isTop ? 'away' : 'home') as Side } : null;
    const played = Math.max(game.linescore.length, current?.n ?? 0);
    const errors = gameErrors(game.atBats, pro);
    const totals = (side: Side) => ({
        r: game[side].runs,
        h: pro?.totals?.[side].h ?? game[side].hits,
        e: pro?.totals?.[side].e ?? game[side].errors,
        lob: pro?.totals?.[side].lob ?? game[side].lob
    });

    // A 320 px no caben las 9: la tira se desliza sola hasta la entrada que se juega
    useEffect(() => {
        const node = scroller.current;
        if (!node || !current) return;
        const cell = node.querySelector<HTMLElement>(`[data-inning="${current.n}"]`);
        if (cell) node.scrollLeft = Math.max(0, cell.offsetLeft - node.clientWidth / 2);
    }, [current?.n]); // eslint-disable-line react-hooks/exhaustive-deps

    const cellText = (cell: BoardCell) =>
        t('pro.vivo.board.cellAria', { n: cell.n, runs: cell.r ?? 0, hits: cell.h ?? '—', lob: cell.lob ?? '—', count: cell.r ?? 0 }) + (cell.e ? ` ${t('pro.vivo.board.errorAria', { count: cell.e })}` : '');

    const renderCell = (side: Side, cell: BoardCell) => {
        const isNow = current?.n === cell.n && current.side === side;
        const future = cell.n > played || (cell.r === null && !isNow);
        const team = game[side];
        const lob = cell.lob ?? 0;
        const style = isNow ? { backgroundColor: team.color, color: teamInk(team.color) } : !future && board.detailed ? { backgroundColor: `rgb(var(--accent) / ${Math.min(0.28, 0.05 + lob * 0.07)})` } : undefined;
        return (
            <td key={cell.n} data-inning={cell.n} className="p-px text-center align-middle" style={{ minWidth: 24 }}>
                <span className={`relative flex h-11 min-w-[22px] flex-col items-center justify-center rounded-lg ${future ? '' : 'bg-raised'}`} style={style}>
                    {future ? (
                        <span aria-hidden="true" className="text-faint">–</span>
                    ) : (
                        <>
                            <span aria-hidden="true" className="font-condensed text-lg font-extrabold leading-none tabular-nums">
                                {cell.r ?? (isNow ? 0 : '–')}
                            </span>
                            {board.detailed && cell.h !== null && (
                                <span aria-hidden="true" className={`mt-0.5 text-[9px] font-bold leading-none tabular-nums ${isNow ? '' : 'text-muted'}`}>
                                    {cell.h}·{cell.lob ?? '–'}
                                </span>
                            )}
                            {!!cell.e && <span aria-hidden="true" className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-[rgb(var(--pro-down))]" />}
                            <span className="sr-only">{cellText(cell)}</span>
                        </>
                    )}
                </span>
            </td>
        );
    };

    const sticky = 'sticky z-[1] bg-surface';
    // Anchos fijos de C H E LOB: la tira de entradas se desliza por debajo cuando no cabe (320 px, extras)
    const TOTAL_W = [30, 22, 20, 30];
    const TOTAL_RIGHT = [72, 50, 30, 0];
    const errorLine = errors
        .map((error) => {
            const player = pro?.players?.[String(error.player)];
            const team = player?.teamId === game.away.id ? game.away : player?.teamId === game.home.id ? game.home : null;
            return t('pro.vivo.board.errorItem', {
                name: player ? shortName(player.name) : '—',
                kind: t(`pro.vivo.board.${error.kind}`),
                team: team?.abbrev ?? '',
                inning: ordinal(error.inning, i18n.language)
            });
        })
        .join(' · ');

    return (
        <ProSection title={t('pro.vivo.board.title')} aside={board.detailed ? t('pro.vivo.board.aside') : undefined} bodyClassName="px-3 pb-4 pt-4">
            <div ref={scroller} className="-mx-1 overflow-x-auto scrollbar-none">
                <table className="min-w-full border-separate border-spacing-0 tabular-nums">
                    <caption className="sr-only">{t('pro.vivo.board.caption')}</caption>
                    <thead>
                        <tr className="text-[11px] font-bold text-muted">
                            <th scope="col" className={`${sticky} left-0 w-8 pr-1`}>
                                <span className="sr-only">{t('pro.vivo.board.team')}</span>
                            </th>
                            {board.away.map((cell) => (
                                <th key={cell.n} scope="col" className={`pb-1 font-bold ${current?.n === cell.n ? 'text-ink' : ''}`}>
                                    {cell.n}
                                </th>
                            ))}
                            {(['r', 'h', 'e', 'lob'] as const).map((key, index) => (
                                <th key={key} scope="col" className={`${sticky} pb-1 font-bold`} style={{ right: TOTAL_RIGHT[index], width: TOTAL_W[index], minWidth: TOTAL_W[index] }}>
                                    <abbr title={t(`pro.vivo.board.totals.${key}.name`)} className="no-underline">
                                        {t(`pro.vivo.board.totals.${key}.short`)}
                                    </abbr>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {(['away', 'home'] as const).map((side) => {
                            const team = game[side];
                            const sum = totals(side);
                            return (
                                <tr key={side}>
                                    <th scope="row" className={`${sticky} left-0 pr-1`}>
                                        <span className="flex h-11 w-7 items-center justify-center">
                                            <TeamLogo team={team} size={24} />
                                        </span>
                                        <span className="sr-only">{team.name}</span>
                                    </th>
                                    {board[side].map((cell) => renderCell(side, cell))}
                                    {(['r', 'h', 'e', 'lob'] as const).map((key, index) => (
                                        <td key={key} className={`${sticky} text-center`} style={{ right: TOTAL_RIGHT[index], width: TOTAL_W[index], minWidth: TOTAL_W[index] }}>
                                            {index === 0 ? (
                                                <Flash value={sum.r} tone="live" className="inline-block px-0.5 font-condensed text-[22px] font-extrabold">
                                                    {sum.r}
                                                </Flash>
                                            ) : (
                                                <span className="font-condensed text-[17px] font-bold text-muted">{sum[key] ?? '—'}</span>
                                            )}
                                        </td>
                                    ))}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            {board.detailed && (
                <ul className="mt-3 space-y-1 text-xs text-muted">
                    <li>{t('pro.vivo.board.legendSub')}</li>
                    <li className="flex items-center gap-1.5">
                        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--pro-down))]" />
                        {t('pro.vivo.board.legendError')}
                    </li>
                    <li>{t('pro.vivo.board.legendLob')}</li>
                    {errorLine && <li className="text-ink">{t('pro.vivo.board.errors', { list: errorLine })}</li>}
                </ul>
            )}
        </ProSection>
    );
};
