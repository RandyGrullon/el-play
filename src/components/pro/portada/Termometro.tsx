// Termómetro de la liga: un círculo por equipo en el orden de las posiciones, con el arco del % de ganados (rojo y
// latiendo si juega en vivo), récord, racha y diferencia de carreras. Tocar uno abre su mini panel (últimos 5 y
// próximos 3) y filtra el feed a sus juegos; tocarlo otra vez o cerrar el panel quita el filtro.
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Filter, X } from 'lucide-react';
import type { StandingRow } from '../../../types';
import type { CalendarGame, FormGame } from '../../../types/pro-liga';
import { formatTime } from '../../../lib/format';
import { dayIn, runDiffOf, winFraction } from '../../../lib/pro/portada';
import { teamDisplayName } from '../../../lib/teams';
import { TeamLogo } from '../../ui/TeamLogo';
import { Enter, MOTION_MS, ModuleHeader, motionStyle, useInView, useMotion } from '../kit';
import { MUTED_STRONG, StreakChip, diffTone, ordinal, signed, streakText, toneText, weekdayShort } from './shared';

type Row = StandingRow & { pro?: { runDiff: number | null } };

/** Equipo del calendario (logo y sigla de los rivales) */
export interface ThermoTeam {
    id: number;
    abbrev: string;
    logo: string;
    color: string;
}

/** Últimos y próximos de un equipo; `complete` es false si salen del calendario del Lite (solo la semana que se ve) */
export interface ThermoForm {
    last: FormGame[];
    next: CalendarGame[];
    complete: boolean;
}

interface TermometroProps {
    rows: Row[];
    /** Equipos que juegan en vivo ahora */
    live: Set<number>;
    selected: number | null;
    onSelect: (teamId: number | null) => void;
    /** Últimos y próximos del equipo elegido (del calendario PRO o, si no hay, del calendario del Lite) */
    formOf: (teamId: number) => ThermoForm | null;
    teamOf: (teamId: number) => ThermoTeam | undefined;
    today: string;
    timeZone: string;
}

const Ring: React.FC<{ row: Row; live: boolean; index: number; seen: boolean }> = ({ row, live, index, seen }) => {
    const motion = useMotion();
    const fraction = winFraction(row.wins, row.losses) ?? 0;
    const color = live ? 'rgb(var(--live))' : row.team.color;
    const animate = motion.animate && seen;
    return (
        <svg aria-hidden="true" viewBox="0 0 54 54" className="absolute inset-0 h-full w-full overflow-visible">
            <circle cx={27} cy={27} r={23} fill="none" className="stroke-raised" strokeWidth={3.5} />
            {fraction > 0 && (
                <circle
                    cx={27}
                    cy={27}
                    r={23}
                    fill="none"
                    stroke={color}
                    strokeWidth={3.5}
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray={100}
                    transform="rotate(-90 27 27)"
                    className={animate && !live ? 'pro-anim-ring' : live && motion.animate ? 'pro-anim-pulse' : ''}
                    style={{
                        strokeDashoffset: motion.animate && !seen && !live ? 100 : 100 - fraction * 100,
                        ['--pro-from' as string]: 100,
                        ...motionStyle(motion, MOTION_MS.count + 200, index, 40)
                    }}
                />
            )}
        </svg>
    );
};

export const Termometro: React.FC<TermometroProps> = ({ rows, live, selected, onSelect, formOf, teamOf, today, timeZone }) => {
    const { t, i18n } = useTranslation();
    const [ref, seen] = useInView<HTMLDivElement>();
    const lang = i18n.language;
    if (!rows.length) return null;
    const chosen = rows.find((row) => row.team.id === selected) ?? null;

    return (
        <section aria-label={t('pro.portada.thermo.title')} className="flex flex-col gap-3">
            <ModuleHeader title={t('pro.portada.thermo.title')} aside={t('pro.portada.thermo.byRank')} />
            {/* A 320 px el espacio baja a 4 px para que cada círculo mida al menos 44 px de ancho */}
            <div ref={ref} className="grid grid-cols-6 gap-1 min-[360px]:gap-1.5">
                {rows.slice(0, 6).map((row, index) => {
                    const diff = runDiffOf(row);
                    const playing = live.has(row.team.id);
                    const active = selected === row.team.id;
                    const name = teamDisplayName(row.team, lang);
                    const record = `${row.wins}-${row.losses}`;
                    return (
                        <button
                            key={row.team.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onSelect(active ? null : row.team.id)}
                            aria-label={t('pro.portada.thermo.aria', {
                                name,
                                rank: ordinal(row.rank, lang),
                                record,
                                streak: streakText(row.streak, t) ?? '—',
                                diff: diff === null ? '—' : signed(diff),
                                live: playing ? t('pro.portada.thermo.liveNow') : ''
                            })}
                            className="flex min-h-11 min-w-0 flex-col items-center gap-1 text-ink"
                        >
                            <span
                                className="relative block aspect-square w-full max-w-[54px] rounded-full transition-shadow duration-200"
                                style={{ boxShadow: active ? '0 0 0 2px rgb(var(--bg)), 0 0 0 4px rgb(var(--ink))' : 'none' }}
                            >
                                <Ring row={row} live={playing} index={index} seen={seen} />
                                <span className="absolute inset-[13%] flex items-center justify-center overflow-hidden rounded-full bg-surface">
                                    <TeamLogo team={row.team} size={40} className="!h-full !w-full" />
                                </span>
                            </span>
                            <span className="text-xs font-extrabold tracking-[0.3px]">{row.team.abbrev}</span>
                            <span className="flex flex-wrap items-center justify-center gap-[3px]">
                                <span className="font-condensed text-sm font-bold tabular-nums">{record}</span>
                                <StreakChip code={row.streak} />
                            </span>
                            {diff !== null && <span className={`font-condensed text-[13px] font-bold tabular-nums ${diffTone(diff)}`}>{t('pro.portada.thermo.diff', { diff: signed(diff) })}</span>}
                        </button>
                    );
                })}
            </div>
            {chosen && <TeamPanel key={chosen.team.id} row={chosen} form={formOf(chosen.team.id)} teamOf={teamOf} today={today} timeZone={timeZone} onClose={() => onSelect(null)} />}
        </section>
    );
};

const TeamPanel: React.FC<{ row: Row; form: ThermoForm | null; teamOf: (teamId: number) => ThermoTeam | undefined; today: string; timeZone: string; onClose: () => void }> = ({
    row,
    form,
    teamOf,
    today,
    timeZone,
    onClose
}) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const name = teamDisplayName(row.team, lang);
    const diff = runDiffOf(row);
    const last = form?.last ?? [];
    const next = form?.next ?? [];
    const latest = last[0];
    const streak = streakText(row.streak, t);
    const summary = [ordinal(row.rank, lang), `${row.wins}-${row.losses}`, streak ? t('pro.portada.thermo.streak', { code: streak }) : null, diff !== null ? t('pro.portada.thermo.runs', { diff: signed(diff) }) : null]
        .filter(Boolean)
        .join(' · ');
    return (
        <Enter as="section" aria-label={t('pro.portada.thermo.panelAria', { name })} className="flex flex-col gap-3 rounded-card bg-surface p-3.5 shadow-float ring-1 ring-inset ring-line/10">
            <div className="flex items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                    <TeamLogo team={row.team} size={36} />
                    <div className="min-w-0">
                        <p className="truncate text-base font-extrabold tracking-[-0.3px]">{name}</p>
                        <p className="text-xs font-semibold text-muted">{summary}</p>
                    </div>
                </div>
                <button type="button" onClick={onClose} aria-label={t('pro.portada.thermo.close')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-raised text-ink">
                    <X className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>
            </div>
            {form && (
                <div className="flex flex-col gap-2">
                    <p className="text-[11px] font-extrabold uppercase tracking-[1.4px] text-muted">{t('pro.portada.thermo.last5')}</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span role="img" aria-label={t('pro.portada.thermo.last5Aria', { wins: last.filter((game) => game.isWin).length, losses: last.filter((game) => !game.isWin).length })} className="flex gap-1.5">
                            {last.map((game) => (
                                <span
                                    key={game.gamePk}
                                    className={`flex h-[26px] w-[26px] items-center justify-center rounded-full text-[11px] font-extrabold ${game.isWin ? 'bg-[rgb(var(--pro-up)/0.18)]' : 'bg-[rgb(var(--pro-down)/0.18)]'}`}
                                    style={{ color: toneText(game.isWin ? 'up' : 'down') }}
                                >
                                    {game.isWin ? t('pro.portada.streak.win') : t('pro.portada.streak.loss')}
                                </span>
                            ))}
                            {Array.from({ length: Math.max(0, 5 - last.length) }, (_, index) => (
                                <span key={`e${index}`} className="h-[26px] w-[26px] rounded-full border-[1.5px] border-dashed border-line/20" />
                            ))}
                        </span>
                        {latest && (
                            <span className="ml-1.5 text-xs font-semibold text-muted">
                                {`${latest.isWin ? t('pro.portada.streak.win') : t('pro.portada.streak.loss')} ${latest.runs}-${latest.runsAllowed} ${t(latest.isHome ? 'pro.portada.vs' : 'pro.portada.at', { team: teamOf(latest.opponentId)?.abbrev ?? '' })}`}
                                {last.length < 5 && form.complete && ` · ${t('pro.portada.thermo.played', { count: last.length })}`}
                            </span>
                        )}
                        {!latest && <span className="text-xs font-semibold text-muted">{t('pro.portada.thermo.noGames')}</span>}
                    </div>
                </div>
            )}
            {form && (
                <div className="flex flex-col gap-2">
                    <p className="text-[11px] font-extrabold uppercase tracking-[1.4px] text-muted">{t('pro.portada.thermo.next3')}</p>
                    {next.length ? (
                        <ul className="grid grid-cols-3 gap-2">
                            {next.map((game) => {
                                const home = game.home.id === row.team.id;
                                const rival = teamOf(home ? game.away.id : game.home.id);
                                const day = dayIn(game.date, timeZone);
                                return (
                                    <li key={game.gamePk} className="flex min-w-0 flex-col items-center gap-1 rounded-2xl bg-raised px-1.5 py-2.5">
                                        <span className="text-[11px] font-extrabold uppercase tracking-[0.6px] text-accent-ink">{day === today ? t('games.today') : weekdayShort(day, lang)}</span>
                                        {rival && <TeamLogo team={rival} size={26} />}
                                        <span className="text-[13px] font-extrabold">{t(home ? 'pro.portada.vs' : 'pro.portada.at', { team: rival?.abbrev ?? '' })}</span>
                                        <span className="whitespace-nowrap text-[11px] font-semibold" style={{ color: MUTED_STRONG }}>
                                            {game.startTimeTBD ? t('pro.portada.preview.tbd') : formatTime(game.date, lang, timeZone)}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                    ) : (
                        <p className="text-xs font-semibold text-muted">{t('pro.portada.thermo.noNext')}</p>
                    )}
                </div>
            )}
            {/* Datos parciales: sin el calendario PRO, la forma y los próximos salen de la semana del Lite */}
            {form && !form.complete && <p className="text-xs font-semibold text-muted">{t('pro.portada.thermo.partial')}</p>}
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                {t('pro.portada.thermo.filtered', { team: row.team.abbrev })}
            </p>
        </Enter>
    );
};
