import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import type { StatsTeam } from '../../../lib/stats';
import type { ProPlayerRow } from '../../../types/pro-liga';
import type { LeaderBoard } from '../../../lib/pro/posiciones';
import { ProSection, ProTable, fmtSigned, type ProColumn } from '../kit';
import { LeaderPhoto } from './LeaderPhoto';

interface AdvancedTableProps {
    boards: LeaderBoard[];
    teams: Record<string, StatsTeam>;
    /** «Siempre la regular» */
    aside: string;
    caption: string;
    /** Constante FIP de la liga (para el nombre de la fila) */
    fip: number | null;
    onOpen: (row: ProPlayerRow) => void;
    /** Rótulo corto sin confusiones («Weigel», «O. De La Cruz») */
    label: (row: ProPlayerRow) => string;
}

// Ventaja del N.º 1 sobre el 2.º con el signo del valor (en EFE, WHIP, BB/9 y FIP la ventaja es un número negativo)
const advantage = (board: LeaderBoard, t: (key: string, options?: Record<string, unknown>) => string) => {
    const [first, second] = board.leaders;
    if (!first || !second) return null;
    const diff = first.value - second.value;
    if (board.category.id === 'ip') return diff === 0 ? '=' : t('pro.lideres.advanced.outs', { count: Math.round(diff) });
    if (diff === 0) return '=';
    const digits = board.category.kind === 'count' ? 0 : ['k9', 'bb9'].includes(board.category.id) ? 1 : 2;
    return fmtSigned(diff, digits);
};

// Categorías avanzadas: el N.º 1 de cada una (siempre de la regular), su valor y la ventaja sobre el 2.º.
export const AdvancedTable: React.FC<AdvancedTableProps> = ({ boards, teams, aside, caption, fip, onOpen, label }) => {
    const { t } = useTranslation();
    const rows = boards.filter((board) => board.leaders.length > 0);
    if (!rows.length) return null;
    const teamOf = (row: ProPlayerRow) => (row.teamId !== null ? teams[row.teamId] : undefined);

    const columns: ProColumn<LeaderBoard>[] = [
        {
            id: 'category',
            header: t('pro.lideres.advanced.cols.category'),
            sticky: true,
            width: 78,
            cell: (board) => (
                <span className="block py-2 leading-tight">
                    <span className="block text-[15px] font-black">{t(`pro.lideres.categories.${board.category.id}.abbr`)}</span>
                    <span className="block whitespace-normal text-[11px] font-semibold leading-tight text-muted">
                        {board.category.id === 'fip' && fip !== null ? t('pro.lideres.advanced.fipConstant', { c: fip.toFixed(2) }) : t(`pro.lideres.categories.${board.category.id}.title`)}
                    </span>
                </span>
            )
        },
        {
            id: 'first',
            header: t('pro.lideres.advanced.cols.first'),
            align: 'left',
            cell: (board) => {
                const [first, second] = board.leaders;
                const team = teamOf(first.row);
                return (
                    <button type="button" onClick={() => onOpen(first.row)} className="flex min-h-11 w-full min-w-0 items-center gap-1.5 text-left">
                        <LeaderPhoto personId={first.row.id} name={first.row.name} size={24} color={team?.color ?? '#64748b'} teamId={first.row.teamId} logo={team?.logo} />
                        <span className="min-w-0 max-w-[96px] leading-tight min-[360px]:max-w-[100px] min-[375px]:max-w-[108px] min-[390px]:max-w-[124px]">
                            <span className="block truncate text-[13px] font-extrabold">{label(first.row)}</span>
                            <span className="sr-only"> ({first.row.name})</span>
                            <span className="block truncate text-[11px] font-semibold text-muted">
                                {team?.abbrev ?? '—'}
                                {second ? ` · ${t('pro.lideres.advanced.second', { name: label(second.row) })}` : ''}
                            </span>
                            {second && <span className="sr-only">{t('pro.lideres.advanced.secondAria', { name: second.row.name, value: second.display })}</span>}
                        </span>
                    </button>
                );
            }
        },
        {
            id: 'value',
            header: t('pro.lideres.advanced.cols.value'),
            className: 'bg-accent/10',
            cell: (board) => <span className="font-condensed text-[22px] font-extrabold tabular-nums">{board.leaders[0].display}</span>
        },
        {
            id: 'vs',
            header: t('pro.lideres.advanced.cols.vsSecond'),
            cell: (board) => {
                const text = advantage(board, t);
                return <span className={`text-xs font-extrabold ${text === '=' ? 'text-muted' : 'text-[rgb(var(--pro-up))]'}`}>{text ?? '—'}</span>;
            }
        }
    ];

    return (
        <ProSection title={t('pro.lideres.advanced.title')} aside={aside} headerOutside bodyClassName="px-3 pb-2 pt-1">
            <ProTable columns={columns.map((column) => ({ ...column, className: `${column.className ?? ''} !px-1 whitespace-nowrap` }))} rows={rows} rowKey={(board) => board.category.id} label={caption} stagger />
            <Link to="/estadisticas" className="mt-1 flex min-h-11 items-center justify-center gap-1 text-sm font-bold text-accent-ink">
                {t('pro.lideres.advanced.more')}
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
        </ProSection>
    );
};
