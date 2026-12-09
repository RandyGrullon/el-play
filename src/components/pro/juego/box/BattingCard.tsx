import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BatterLine, GameDetail } from '../../../../types';
import type { GamePro, ProBatter } from '../../../../lib/pro/juego';
import type { NameBook } from '../../../../lib/pro/jugadas';
import { parseSubNote, seasonOf } from '../../../../lib/pro/jugadas';
import { seasonLabel } from '../../../../lib/format';
import { TeamLogo } from '../../../ui/TeamLogo';
import { BatIcon } from '../../../ui/BatIcon';
import { currentBatter } from '../../../game/BoxScore';
import { ordinal } from '../jugadas/texts';
import { toneInk } from '../jugadas/parts';
import { ModuleHeader, ProTable, MOTION_EASE, MOTION_MS, useElementWidth, useMotion, type ProColumn } from '../../kit';

type Side = 'away' | 'home';
type Phase = 'closed' | 'opening' | 'open' | 'closing';

interface Row {
    line: BatterLine;
    pro?: ProBatter;
}

/**
 * Las columnas del modo Expandido entran y salen animando su ancho: se montan cerradas, se abren en el
 * cuadro siguiente y al volver a Básico se cierran y luego se desmontan.
 */
const useReveal = (open: boolean) => {
    const motion = useMotion();
    const [phase, setPhase] = useState<Phase>(open ? 'open' : 'closed');
    useEffect(() => {
        if (!motion.animate) {
            setPhase(open ? 'open' : 'closed');
            return;
        }
        if (open) {
            setPhase('opening');
            let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => setPhase('open'))));
            return () => cancelAnimationFrame(frame);
        }
        setPhase((current) => (current === 'closed' ? 'closed' : 'closing'));
        const timer = window.setTimeout(() => setPhase('closed'), MOTION_MS.flip);
        return () => window.clearTimeout(timer);
    }, [open, motion.animate]);
    return phase;
};

// Contenido de una columna que se abre: el ancho crece de 0 a su medida (con el relleno adentro)
const Reveal: React.FC<{ shown: boolean; children: React.ReactNode }> = ({ shown, children }) => {
    const motion = useMotion();
    return (
        <span
            className="inline-block overflow-hidden whitespace-nowrap align-middle"
            style={{
                maxWidth: shown ? '3.5rem' : 0,
                paddingInline: shown ? 6 : 0,
                opacity: shown ? 1 : 0,
                transition: motion.animate ? `max-width ${MOTION_MS.flip}ms ${MOTION_EASE}, padding ${MOTION_MS.flip}ms ${MOTION_EASE}, opacity ${MOTION_MS.flip}ms ease` : 'none'
            }}
        >
            {children}
        </span>
    );
};

const num = (value: number | null | undefined) => (value === null || value === undefined ? '—' : value);

// Bateo del equipo: primera columna fija (nombre y posición), Básico (VB C H CI BB K AVG) o Expandido
// (+ 2B 3B BR GP ES LOB y OBP/OPS de la temporada). Emergentes con su letra y la nota de MLB en español.
export const BattingCard: React.FC<{ game: GameDetail; pro?: GamePro; side: Side; expanded: boolean; names: NameBook }> = ({ game, pro, side, expanded, names }) => {
    const { t, i18n } = useTranslation();
    const phase = useReveal(expanded && !!pro);
    // La vista básica cabe sin deslizar: las columnas de números tienen ancho fijo y el nombre se lleva el resto.
    // A 320 px las cifras van condensadas, con menos relleno, y la posición baja debajo del nombre.
    const [boxRef, boxWidth] = useElementWidth<HTMLElement>(358);
    const tableWidth = boxWidth - 24; // la tarjeta tiene 16 px de relleno y la tabla sale 4 px a cada lado
    const narrow = tableWidth < 290;
    const countWidth = narrow ? 20 : 24;
    const avgWidth = narrow ? 36 : 44;
    const nameWidth = Math.max(96, Math.min(170, tableWidth - 6 * countWidth - avgWidth));
    const twoLines = nameWidth < 128;
    const pad = narrow ? '!px-[3px]' : '!px-1';
    const digits = (value: React.ReactNode, className = '') => <span className={`${narrow ? 'font-condensed text-[15px]' : ''} ${className}`}>{value}</span>;
    // Los totales: la fila de la tabla del kit lleva 6 px de relleno; con el margen negativo queda como las demás
    const foot = (value: React.ReactNode) => <span className={`inline-block ${narrow ? '-mx-[3px] font-condensed text-[15px]' : '-mx-0.5'}`}>{value}</span>;
    const team = game[side];
    const box = game.box[side];
    const proBox = pro?.box[side];
    const rows: Row[] = box.batters.map((line) => ({ line, pro: proBox?.batters.find((entry) => entry.id === line.id) }));
    const showExtra = phase !== 'closed';
    const shown = phase === 'open';
    // En vivo, el que está al bate (o el que abre tras la pausa) va del color de su equipo, con el bate delante del nombre
    const atBat = currentBatter(game);
    const upId = atBat?.side === side ? atBat.id : null;
    const upLabel = atBat ? t(atBat.leadsOff ? 'box.leadsOff' : 'box.atBat') : '';
    // Lo apagado: sobre el color del equipo va en su letra con algo de transparencia
    const muted = (line: BatterLine) => (line.id === upId ? 'opacity-75' : 'text-muted');

    const extra = (id: string, header: string, title: string, value: (row: Row) => React.ReactNode): ProColumn<Row> => ({
        id,
        header: <Reveal shown={shown}>{header}</Reveal>,
        title,
        className: '!px-0',
        cell: (row) => <Reveal shown={shown}>{value(row)}</Reveal>
    });

    const columns: ProColumn<Row>[] = [
        {
            id: 'name',
            header: t('pro.box.bat.batter'),
            sticky: true,
            width: nameWidth,
            cell: ({ line, pro: extraLine }) => {
                const sub = extraLine?.order ? extraLine.order % 100 !== 0 : line.sub;
                const up = line.id === upId;
                // «PH-SS» → «SS»: la posición en la que quedó (que entró de emergente ya lo dice la letra)
                const pos = (extraLine?.pos ?? line.pos ?? '').split('-').pop();
                const name = (
                    <>
                        {up && <BatIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" label={upLabel} />}
                        {extraLine?.note && <b className="font-extrabold">{extraLine.note}-</b>}
                        <span className={up ? 'font-extrabold' : undefined}>{names.label(line.id, line.name)}</span>
                    </>
                );
                const hr = line.hr > 0 && (
                    <span className={`shrink-0 rounded px-1 text-[9.5px] font-extrabold leading-[14px] ${up ? 'bg-black/15' : 'bg-gold/15'}`} style={up ? undefined : { color: toneInk('pro-warn') }}>
                        HR{line.hr > 1 ? ` ${line.hr}` : ''}
                    </span>
                );
                // Ancho fijo: en una tabla el texto que no se parte ensancharía la columna; si no cabe, se parte
                return twoLines ? (
                    <span className={`block py-1 ${sub ? 'pl-1.5' : ''}`} style={{ width: nameWidth - 12 }}>
                        <span className="block text-[12.5px] leading-4">{name}</span>
                        <span className={`flex items-center gap-1 text-[10px] font-semibold leading-[14px] ${muted(line)}`}>
                            {pos}
                            {hr}
                        </span>
                    </span>
                ) : (
                    <span className={`flex min-w-0 flex-wrap items-center gap-x-1 ${sub ? 'pl-3' : ''}`} style={{ width: nameWidth - 12 }}>
                        <span className="min-w-0">{name}</span>
                        <span className={`shrink-0 text-[10.5px] font-semibold ${muted(line)}`}>{pos}</span>
                        {hr}
                    </span>
                );
            }
        },
        { id: 'ab', header: t('pro.box.bat.ab'), title: t('pro.box.bat.abTitle'), width: countWidth, className: pad, cell: ({ line }) => digits(line.ab) },
        { id: 'r', header: t('pro.box.bat.r'), title: t('pro.box.bat.rTitle'), width: countWidth, className: pad, cell: ({ line }) => digits(line.r, line.r ? '' : muted(line)) },
        { id: 'h', header: t('pro.box.bat.h'), title: t('pro.box.bat.hTitle'), width: countWidth, className: pad, cell: ({ line }) => digits(line.h, line.h ? 'font-extrabold' : muted(line)) },
        { id: 'rbi', header: t('pro.box.bat.rbi'), title: t('pro.box.bat.rbiTitle'), width: countWidth, className: pad, cell: ({ line }) => digits(line.rbi, line.rbi ? '' : muted(line)) },
        { id: 'bb', header: t('pro.box.bat.bb'), title: t('pro.box.bat.bbTitle'), width: countWidth, className: pad, cell: ({ line }) => digits(line.bb, line.bb ? '' : muted(line)) },
        { id: 'k', header: t('pro.box.bat.k'), title: t('pro.box.bat.kTitle'), width: countWidth, className: pad, cell: ({ line }) => digits(line.k, line.k ? '' : muted(line)) }
    ];
    if (showExtra) {
        columns.push(
            extra('d', t('pro.box.bat.d'), t('pro.box.bat.dTitle'), (row) => num(row.pro?.d)),
            extra('t', t('pro.box.bat.t'), t('pro.box.bat.tTitle'), (row) => num(row.pro?.t)),
            extra('sb', t('pro.box.bat.sb'), t('pro.box.bat.sbTitle'), (row) => num(row.pro?.sb)),
            extra('hbp', t('pro.box.bat.hbp'), t('pro.box.bat.hbpTitle'), (row) => num(row.pro?.hbp)),
            extra('sf', t('pro.box.bat.sf'), t('pro.box.bat.sfTitle'), (row) => num(row.pro?.sf)),
            extra('lob', t('pro.box.bat.lob'), t('pro.box.bat.lobTitle'), (row) => num(row.pro?.lob))
        );
    }
    columns.push({ id: 'avg', header: t('pro.box.bat.avg'), title: t('pro.box.bat.avgTitle'), width: avgWidth, className: pad, cell: ({ line }) => digits(line.avg ?? '—', muted(line)) });
    if (showExtra) {
        columns.push(
            extra('obp', t('pro.box.bat.obp'), t('pro.box.bat.obpTitle'), (row) => <span className={muted(row.line)}>{row.pro?.season.obp ?? '—'}</span>),
            extra('ops', t('pro.box.bat.ops'), t('pro.box.bat.opsTitle'), (row) => <span className={muted(row.line)}>{row.pro?.season.ops ?? '—'}</span>)
        );
    }

    const totals = box.totals;
    const proTotals = proBox?.totals;
    const footer: Record<string, React.ReactNode> = {
        name: t('pro.box.totals'),
        ab: foot(num(totals.ab)),
        r: foot(num(totals.r)),
        h: foot(num(totals.h)),
        rbi: foot(num(totals.rbi)),
        bb: foot(num(totals.bb)),
        k: foot(num(totals.k)),
        avg: foot(totals.avg ?? ''),
        d: <Reveal shown={shown}>{num(proTotals?.d)}</Reveal>,
        t: <Reveal shown={shown}>{num(proTotals?.t)}</Reveal>,
        sb: <Reveal shown={shown}>{num(proTotals?.sb)}</Reveal>,
        hbp: <Reveal shown={shown}>{num(proTotals?.hbp)}</Reveal>,
        sf: <Reveal shown={shown}>{num(proTotals?.sf)}</Reveal>,
        lob: <Reveal shown={shown}>{num(totals.lob)}</Reveal>,
        obp: <Reveal shown={shown}>{proTotals?.obp ?? ''}</Reveal>,
        ops: <Reveal shown={shown}>{proTotals?.ops ?? ''}</Reveal>
    };

    // Notas de emergentes («a- Ponchado como emergente por Made en la 8.ª»), en español si se entienden
    const notes = (proBox?.notes ?? []).map((note) => {
        const parsed = parseSubNote(note);
        const verb = parsed.verb && parsed.inning && !i18n.language.startsWith('en') ? (parsed.verb === 'ran' ? 'ran' : t(`pro.box.sub.verb.${parsed.verb}`, { defaultValue: '' })) : '';
        if (!verb) return { letter: parsed.letter, text: names.replace(parsed.text) };
        const who = names.replace(parsed.who ?? '');
        const inning = ordinal(parsed.inning as number, i18n.language);
        return { letter: parsed.letter, text: verb === 'ran' ? t('pro.box.sub.ran', { who, inning }) : t('pro.box.sub.text', { verb, who, inning }) };
    });
    const season = seasonOf(game.date, game.league);
    const games = team.record ? team.record.wins + team.record.losses : null;
    const teamLob = proTotals?.lob ?? null;

    return (
        <section ref={boxRef} aria-labelledby={`pro-box-bat-${side}`} className="rounded-card bg-surface p-4 pb-3 shadow-card ring-1 ring-inset ring-line/[0.06]">
            <div className="mb-1 flex items-center gap-2">
                <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-white p-0.5">
                    <TeamLogo team={team} size={18} />
                </span>
                <ModuleHeader id={`pro-box-bat-${side}`} title={t('pro.box.bat.title', { team: team.name })} className="min-w-0 flex-1" />
            </div>
            {rows.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">{t('pro.box.noLineup')}</p>
            ) : (
                <ProTable
                    columns={columns}
                    rows={rows}
                    rowKey={(row) => row.line.id}
                    rowCurrent={(row) => (row.line.id === upId ? team.color : null)}
                    label={t('pro.box.bat.caption', { team: team.name })}
                    footer={footer}
                    stagger
                    className="-mx-1"
                />
            )}
            {(notes.length > 0 || teamLob !== null || season) && (
                <div className="mt-2 space-y-1.5 text-xs leading-[17px] text-muted">
                    {notes.length > 0 && (
                        <p>
                            {notes.map((note) => (
                                <span key={note.letter} className="mr-1.5">
                                    <b className="font-extrabold text-ink">{note.letter}-</b> {note.text}
                                </span>
                            ))}
                        </p>
                    )}
                    <p>
                        {[
                            teamLob !== null ? t('pro.box.bat.teamLob', { count: teamLob }) : null,
                            season && game.league === 'lidom' ? t(games ? 'pro.box.bat.seasonGames' : 'pro.box.bat.season', { season: seasonLabel(season, game.league), count: games ?? 0 }) : null
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                </div>
            )}
        </section>
    );
};
