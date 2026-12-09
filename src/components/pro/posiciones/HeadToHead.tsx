import React from 'react';
import { useTranslation } from 'react-i18next';
import type { HeadToHeadCell } from '../../../lib/pro/posiciones';
import { formatDayNumber, formatWeekday } from '../../../lib/format';
import { TeamLogo } from '../../ui/TeamLogo';
import { MOTION_MS, motionStyle, useInView, useMotion } from '../kit';
import type { RaceTeam } from './RaceChart';

interface HeadToHeadProps {
    teams: RaceTeam[];
    matrix: (HeadToHeadCell | null)[][];
}

const HATCH = 'repeating-linear-gradient(135deg, rgb(var(--line) / 0.10) 0 4px, transparent 4px 8px)';

// Enfrentamientos directos: récord de la fila contra la columna; si no se han visto, el día del próximo duelo.
// Las celdas aparecen en cascada en diagonal.
export const HeadToHead: React.FC<HeadToHeadProps> = ({ teams, matrix }) => {
    const { t, i18n } = useTranslation();
    const motion = useMotion();
    const [ref, seen] = useInView<HTMLTableElement>();
    const day = (key: string) => `${formatWeekday(key, i18n.language)} ${formatDayNumber(key)}`;

    return (
        <table ref={ref} className="w-full table-fixed border-separate border-spacing-1 text-center">
            <caption className="sr-only">{t('pro.posiciones.h2h.caption')}</caption>
            <thead>
                <tr>
                    <th scope="col" className="w-[30px] min-[360px]:w-9">
                        <span className="sr-only">{t('pro.posiciones.h2h.teamColumn')}</span>
                    </th>
                    {teams.map((team) => (
                        <th key={team.id} scope="col" className="pb-1">
                            <span className="flex justify-center">
                                <TeamLogo team={team} size={22} />
                            </span>
                            <span className="sr-only">{team.name}</span>
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {teams.map((team, row) => (
                    <tr key={team.id}>
                        <th scope="row" className="pr-0.5">
                            <span className="flex justify-center">
                                <TeamLogo team={team} size={22} />
                            </span>
                            <span className="sr-only">{team.name}</span>
                        </th>
                        {teams.map((rival, column) => {
                            const cell = matrix[row]?.[column] ?? null;
                            const anim = motion.animate ? (seen ? 'pro-anim-pop' : 'opacity-0') : '';
                            const style = motion.animate ? motionStyle(motion, MOTION_MS.flip, row + column, 30) : undefined;
                            if (!cell) {
                                return (
                                    <td key={rival.id} className={`h-11 rounded-lg ${anim}`} style={{ ...style, backgroundImage: HATCH }}>
                                        <span className="sr-only">{t('pro.posiciones.h2h.self')}</span>
                                    </td>
                                );
                            }
                            const tone =
                                cell.played === 0
                                    ? 'bg-raised text-ink/75'
                                    : cell.wins > cell.losses
                                      ? 'bg-[rgb(var(--pro-up)/0.22)] text-ink'
                                      : cell.wins < cell.losses
                                        ? 'bg-[rgb(var(--pro-down)/0.22)] text-ink'
                                        : 'bg-raised text-ink';
                            const label =
                                cell.played > 0
                                    ? t('pro.posiciones.h2h.cellPlayed', { team: team.name, rival: rival.name, record: `${cell.wins}-${cell.losses}`, next: cell.next ? t('pro.posiciones.h2h.nextAria', { day: day(cell.next) }) : '' })
                                    : cell.next
                                      ? t('pro.posiciones.h2h.cellPending', { team: team.name, rival: rival.name, day: day(cell.next) })
                                      : t('pro.posiciones.h2h.cellNone', { team: team.name, rival: rival.name });
                            return (
                                <td key={rival.id} className={`h-11 rounded-lg px-0.5 leading-none ${tone} ${anim}`} style={style}>
                                    <span className="sr-only">{label}</span>
                                    <span aria-hidden="true" className="flex flex-col items-center justify-center gap-0.5">
                                        {cell.played > 0 ? (
                                            <>
                                                <span className="font-condensed text-[17px] font-extrabold tabular-nums">{`${cell.wins}-${cell.losses}`}</span>
                                                {cell.next && <span className="text-[9px] font-semibold text-ink/70 min-[360px]:text-[10px]">{day(cell.next)}</span>}
                                            </>
                                        ) : (
                                            <span className="text-[10px] font-bold leading-tight min-[360px]:text-[11px]">{cell.next ? day(cell.next) : '—'}</span>
                                        )}
                                    </span>
                                </td>
                            );
                        })}
                    </tr>
                ))}
            </tbody>
        </table>
    );
};
