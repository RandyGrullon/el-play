// Mini pizarra 1-9 + C H E de las tarjetas PRO (en vivo resalta la entrada actual; terminada pone «x» en la baja
// que no se jugó). Es una tabla de verdad: el lector la recorre por filas y columnas.
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { LineHalf, ScheduleGame } from '../../../types';
import { TeamLogo } from '../../ui/TeamLogo';
import { teamText } from '../../../lib/pro/portada';
import { MUTED_STRONG } from './shared';

interface LinescoreProps {
    game: ScheduleGame;
    variant: 'live' | 'final';
    label: string;
}

// Sin la entrada (no se ha jugado o el juego se acortó): «·». Terminado y con la entrada, la mitad sin carreras
// registradas es la baja que no hizo falta jugar: «x».
const cell = (inning: { away: LineHalf; home: LineHalf } | undefined, side: 'away' | 'home', future: boolean, final: boolean) => {
    const half = inning?.[side];
    if (!inning || future) return '·';
    if (!half || half.r === null || half.r === undefined) return final ? 'x' : '·';
    return String(half.r);
};

export const Linescore: React.FC<LinescoreProps> = ({ game, variant, label }) => {
    const { t } = useTranslation();
    const innings = game.innings ?? [];
    const count = Math.max(game.scheduledInnings || 9, innings.length);
    const current = variant === 'live' ? game.live?.inning ?? null : null;
    const live = variant === 'live';
    const totals = game.totals;
    const columns = Array.from({ length: count }, (_, index) => index + 1);

    const row = (side: 'away' | 'home') => {
        const team = game[side];
        return (
            <tr key={side}>
                <th scope="row" className="py-1 text-left">
                    {live ? (
                        <span className="text-xs font-extrabold" style={{ color: teamText(team.color) }}>
                            {team.abbrev}
                        </span>
                    ) : (
                        <span className="flex items-center gap-1.5">
                            <TeamLogo team={team} size={22} />
                            <span className={`text-xs font-extrabold ${team.isWinner ? 'text-ink' : 'text-muted'}`}>{team.abbrev}</span>
                        </span>
                    )}
                </th>
                {columns.map((n) => {
                    const inning = innings.find((item) => item.n === n);
                    const future = live && (current === null || n > current || (n === current && side === 'home' && !!game.live?.isTop));
                    const text = cell(inning, side, future, !live);
                    const muted = text === '·' || text === '0' || text === 'x';
                    const now = live && n === current;
                    return (
                        <td
                            key={n}
                            className={`py-1 text-center font-condensed text-base font-semibold tabular-nums ${muted ? 'text-muted' : 'text-ink'} ${now ? 'bg-accent/[0.16]' : ''} ${now && side === 'home' ? 'rounded-b-lg' : ''}`}
                            // Sobre el resaltado de la entrada actual el gris se refuerza para pasar 4.5:1
                            style={now && muted ? { color: MUTED_STRONG } : undefined}
                        >
                            {text === '·' ? (
                                <>
                                    <span aria-hidden="true">·</span>
                                    <span className="sr-only">{t('pro.portada.linescore.notPlayed')}</span>
                                </>
                            ) : (
                                text
                            )}
                        </td>
                    );
                })}
                <td className={`py-1 pl-1 text-center font-condensed tabular-nums ${live ? 'text-base font-semibold' : 'text-xl font-extrabold'} ${!live && !team.isWinner ? 'text-muted' : 'text-ink'}`}>{totals?.[side].r ?? team.score ?? 0}</td>
                <td className="py-1 text-center font-condensed text-base font-semibold tabular-nums text-muted">{totals?.[side].h ?? '—'}</td>
                <td className="py-1 text-center font-condensed text-base font-semibold tabular-nums text-muted">{totals?.[side].e ?? '—'}</td>
            </tr>
        );
    };

    return (
        <table aria-label={label} className="w-full table-fixed border-separate border-spacing-0">
            <thead>
                <tr>
                    <th scope="col" className={live ? 'w-[38px]' : 'w-[58px]'}>
                        <span className="sr-only">{t('pro.portada.linescore.team')}</span>
                    </th>
                    {columns.map((n) => (
                        <th key={n} scope="col" className={`py-1 text-center text-[11px] font-bold ${live && n === current ? 'rounded-t-lg bg-accent/[0.16] text-ink' : 'text-muted'}`}>
                            {n}
                        </th>
                    ))}
                    <th scope="col" className="py-1 pl-1 text-center text-[11px] font-bold text-muted">
                        <abbr title={t('pro.portada.linescore.runs')} className="no-underline">{t('pro.portada.linescore.r')}</abbr>
                    </th>
                    <th scope="col" className="py-1 text-center text-[11px] font-bold text-muted">
                        <abbr title={t('pro.portada.linescore.hits')} className="no-underline">{t('pro.portada.linescore.h')}</abbr>
                    </th>
                    <th scope="col" className="py-1 text-center text-[11px] font-bold text-muted">
                        <abbr title={t('pro.portada.linescore.errors')} className="no-underline">{t('pro.portada.linescore.e')}</abbr>
                    </th>
                </tr>
            </thead>
            <tbody>
                {row('away')}
                {row('home')}
            </tbody>
        </table>
    );
};
