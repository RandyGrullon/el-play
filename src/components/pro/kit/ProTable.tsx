import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { MOTION_MS, MOTION_STAGGER, motionStyle, useMotion } from '../../../lib/motion';
import { useFlip } from './useFlip';
import { teamInk } from './color';

export type SortDir = 'asc' | 'desc';
export interface ProSort {
    id: string;
    dir: SortDir;
}

type SortValue = number | string | null | undefined;

export interface ProColumn<Row> {
    id: string;
    /** Encabezado corto («PCT», «OPS») */
    header: React.ReactNode;
    /** Nombre completo para el lector de pantalla y el botón de ordenar («Porcentaje de victorias») */
    title?: string;
    cell: (row: Row, index: number) => React.ReactNode;
    /** Con esto la columna se puede ordenar */
    sortValue?: (row: Row) => SortValue;
    /** Primer orden al tocarla: desc (más es mejor, por defecto) o asc (EFE, WHIP) */
    firstDir?: SortDir;
    /** left para texto; los números van a la derecha (por defecto) */
    align?: 'left' | 'right' | 'center';
    /** Ancho fijo en px */
    width?: number;
    /** Columna fija a la izquierda al deslizar (la primera: logo + sigla o nombre) */
    sticky?: boolean;
    className?: string;
}

export type RowTone = 'accent' | 'gold' | 'live' | null | undefined;

export interface ProTableProps<Row> {
    columns: ProColumn<Row>[];
    rows: Row[];
    rowKey: (row: Row) => string | number;
    /** Nombre de la tabla (caption para lectores de pantalla) */
    label: string;
    /** Orden controlado por la pantalla; si no, la tabla lo guarda (empezando por `defaultSort`) */
    sort?: ProSort | null;
    defaultSort?: ProSort | null;
    onSortChange?: (sort: ProSort) => void;
    /** Fila resaltada: accent (tú), gold (tu equipo favorito), live (en vivo) */
    rowTone?: (row: Row) => RowTone;
    /** La fila de ahora (el que está al bate en vivo): toda del color de su equipo (el que devuelve), con su letra */
    rowCurrent?: (row: Row) => string | null | undefined;
    /** Tocar la fila (abre la ficha): la primera celda se vuelve un botón con este nombre */
    onRowClick?: (row: Row) => void;
    rowLabel?: (row: Row) => string;
    /** Fila separadora después de esta (p. ej. la línea de corte «Pasan al Round Robin») */
    after?: (row: Row, index: number) => React.ReactNode;
    /** Celdas de la fila de totales, por id de columna */
    footer?: Partial<Record<string, React.ReactNode>>;
    /** Filas de 36 px en vez de 40 (densidad compacta) */
    dense?: boolean;
    /** Las filas entran escalonadas (30 ms) la primera vez */
    stagger?: boolean;
    /** Fondo detrás de la columna fija (el de la tarjeta donde va la tabla) */
    surface?: 'surface' | 'raised' | 'bg';
    className?: string;
}

/** Ordena sin mutar; los vacíos siempre al final; el orden previo se respeta en los empates */
export const sortRows = <Row,>(rows: readonly Row[], value: (row: Row) => SortValue, dir: SortDir): Row[] =>
    rows
        .map((row, index) => ({ row, index, key: value(row) }))
        .sort((a, b) => {
            const emptyA = a.key === null || a.key === undefined || (typeof a.key === 'number' && !Number.isFinite(a.key));
            const emptyB = b.key === null || b.key === undefined || (typeof b.key === 'number' && !Number.isFinite(b.key));
            if (emptyA || emptyB) return emptyA === emptyB ? a.index - b.index : emptyA ? 1 : -1;
            const diff = typeof a.key === 'number' && typeof b.key === 'number' ? a.key - b.key : String(a.key).localeCompare(String(b.key), 'es');
            return diff === 0 ? a.index - b.index : dir === 'asc' ? diff : -diff;
        })
        .map((item) => item.row);

const SURFACE_RGB = { surface: 'var(--surface)', raised: 'var(--raised)', bg: 'var(--bg)' } as const;
const TONE_RGB = { accent: 'var(--accent)', gold: 'var(--gold)', live: 'var(--live)' } as const;

const alignClass = (align: ProColumn<unknown>['align'], fallback: 'left' | 'right') => {
    const value = align ?? fallback;
    return value === 'left' ? 'text-left' : value === 'center' ? 'text-center' : 'text-right';
};

// Tabla PRO: primera columna fija, números tabulares a la derecha, columna ordenada resaltada con el acento
// al 10 % y filas de 40 px. Ordenar mueve las filas con FLIP. Es una <table> de verdad.
export function ProTable<Row>({
    columns,
    rows,
    rowKey,
    label,
    sort: sortProp,
    defaultSort = null,
    onSortChange,
    rowTone,
    rowCurrent,
    onRowClick,
    rowLabel,
    after,
    footer,
    dense = false,
    stagger = false,
    surface = 'surface',
    className = ''
}: ProTableProps<Row>) {
    const { t } = useTranslation();
    const motion = useMotion();
    const [ownSort, setOwnSort] = useState<ProSort | null>(defaultSort);
    const sort = sortProp !== undefined ? sortProp : ownSort;
    const sortColumn = sort ? columns.find((column) => column.id === sort.id && column.sortValue) : undefined;

    const sorted = useMemo(
        () => (sortColumn?.sortValue && sort ? sortRows(rows, sortColumn.sortValue, sort.dir) : rows),
        [rows, sortColumn, sort]
    );
    const flip = useFlip<HTMLTableRowElement>(sorted.map(rowKey).join('|'));

    const toggle = (column: ProColumn<Row>) => {
        const first = column.firstDir ?? 'desc';
        const next: ProSort = sort?.id === column.id ? { id: column.id, dir: sort.dir === 'desc' ? 'asc' : 'desc' } : { id: column.id, dir: first };
        if (sortProp === undefined) setOwnSort(next);
        onSortChange?.(next);
    };

    const rowHeight = dense ? 'h-9' : 'h-10';
    const stickyBackground = (tone: RowTone) =>
        tone ? `linear-gradient(rgb(${TONE_RGB[tone]} / 0.12), rgb(${TONE_RGB[tone]} / 0.12)), rgb(${SURFACE_RGB[surface]})` : `rgb(${SURFACE_RGB[surface]})`;

    return (
        <div className={`min-w-0 overflow-x-auto scrollbar-none ${className}`}>
            <table className="w-full border-separate border-spacing-0 text-[13px]">
                <caption className="sr-only">{label}</caption>
                <thead>
                    <tr>
                        {columns.map((column, index) => {
                            const active = sort?.id === column.id && !!column.sortValue;
                            const align = alignClass(column.align, index === 0 ? 'left' : 'right');
                            const sticky = column.sticky ? 'sticky left-0 z-[2]' : '';
                            const Icon = sort?.dir === 'asc' ? ArrowUp : ArrowDown;
                            return (
                                <th
                                    key={column.id}
                                    scope="col"
                                    aria-sort={active ? (sort?.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                                    className={`whitespace-nowrap px-1.5 text-[10px] font-extrabold uppercase tracking-[0.4px] ${align} ${sticky} ${active ? 'rounded-t-lg bg-accent/10 text-accent-ink' : 'text-muted'} ${column.className ?? ''}`}
                                    style={{ width: column.width, minWidth: column.width, background: column.sticky ? stickyBackground(null) : undefined }}
                                >
                                    {column.sortValue ? (
                                        <button
                                            type="button"
                                            onClick={() => toggle(column)}
                                            aria-label={t('pro.kit.table.sortBy', { column: column.title ?? (typeof column.header === 'string' ? column.header : column.id) })}
                                            className={`inline-flex h-11 w-full items-center gap-0.5 uppercase ${align === 'text-left' ? 'justify-start' : align === 'text-center' ? 'justify-center' : 'justify-end'}`}
                                        >
                                            {column.header}
                                            {active && <Icon className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />}
                                        </button>
                                    ) : (
                                        <span className="inline-flex h-11 items-center" title={column.title}>
                                            {column.header}
                                            {column.title && <span className="sr-only"> ({column.title})</span>}
                                        </span>
                                    )}
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody>
                    {sorted.map((row, rowIndex) => {
                        const key = rowKey(row);
                        const tone = rowTone?.(row) ?? null;
                        const paint = rowCurrent?.(row) ?? null;
                        const extra = after?.(row, rowIndex);
                        return (
                            <React.Fragment key={key}>
                                <tr
                                    ref={flip(key)}
                                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                                    aria-current={paint ? true : undefined}
                                    className={`${rowHeight} ${onRowClick ? 'cursor-pointer' : ''} ${stagger && motion.animate ? 'pro-anim-enter' : ''}`}
                                    style={stagger ? motionStyle(motion, MOTION_MS.flip, rowIndex, MOTION_STAGGER.row) : undefined}
                                >
                                    {columns.map((column, index) => {
                                        const sortedCol = sort?.id === column.id && !!column.sortValue;
                                        const align = alignClass(column.align, index === 0 ? 'left' : 'right');
                                        const content = column.cell(row, rowIndex);
                                        const first = index === 0;
                                        return (
                                            <td
                                                key={column.id}
                                                className={`border-t border-line/[0.08] px-1.5 ${align} ${index === 0 ? 'font-semibold' : 'font-semibold tabular-nums'} ${column.sticky ? 'sticky left-0 z-[1]' : ''} ${sortedCol ? 'bg-accent/10 font-extrabold' : ''} ${column.className ?? ''}`}
                                                style={
                                                    paint
                                                        ? { width: column.width, minWidth: column.width, background: paint, color: teamInk(paint), borderTopColor: paint }
                                                        : {
                                                              width: column.width,
                                                              minWidth: column.width,
                                                              background: column.sticky ? stickyBackground(tone) : tone && !sortedCol ? `rgb(${TONE_RGB[tone]} / 0.12)` : undefined,
                                                              boxShadow: first && tone ? `inset 3px 0 0 rgb(${TONE_RGB[tone]})` : undefined
                                                          }
                                                }
                                            >
                                                {first && onRowClick ? (
                                                    <button
                                                        type="button"
                                                        onClick={(event) => {
                                                            event.stopPropagation();
                                                            onRowClick(row);
                                                        }}
                                                        aria-label={rowLabel?.(row)}
                                                        className="flex min-h-10 w-full items-center text-left"
                                                    >
                                                        {content}
                                                    </button>
                                                ) : (
                                                    content
                                                )}
                                            </td>
                                        );
                                    })}
                                </tr>
                                {extra && (
                                    <tr>
                                        <td colSpan={columns.length} className="p-0">
                                            {extra}
                                        </td>
                                    </tr>
                                )}
                            </React.Fragment>
                        );
                    })}
                </tbody>
                {footer && (
                    <tfoot>
                        <tr className={rowHeight}>
                            {columns.map((column, index) => (
                                <td
                                    key={column.id}
                                    className={`border-t border-line/20 px-1.5 font-extrabold tabular-nums ${alignClass(column.align, index === 0 ? 'left' : 'right')} ${column.sticky ? 'sticky left-0 z-[1]' : ''}`}
                                    style={{ background: column.sticky ? stickyBackground(null) : undefined }}
                                >
                                    {footer[column.id] ?? null}
                                </td>
                            ))}
                        </tr>
                    </tfoot>
                )}
            </table>
        </div>
    );
}
