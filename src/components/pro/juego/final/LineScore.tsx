import React from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail, LineHalf } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import { TeamLogo } from '../../../ui/TeamLogo';
import { ProSection, withAlpha } from '../../kit';

// Pizarra completa fuera de la historia: carreras por entrada (en el color del equipo cuando anotó) y debajo
// H, E y LOB de cada entrada. El LOB más intenso = más corredores dejados.

type Side = 'away' | 'home';

export const LineScore: React.FC<{ game: GameDetail; pro?: GamePro }> = ({ game, pro }) => {
    const { t } = useTranslation();
    const rows = pro?.linescore?.length ? pro.linescore : null;
    const innings = Math.max(game.scheduledInnings || 9, game.linescore.length);
    const columns = `50px repeat(${innings}, minmax(0, 1fr)) repeat(${rows ? 4 : 3}, 25px)`;
    const half = (side: Side, n: number): LineHalf | null => rows?.find((inning) => inning.n === n)?.[side] ?? null;
    const runs = (side: Side, n: number) => game.linescore.find((inning) => inning.n === n)?.[side];
    const totals = (side: Side) => pro?.totals?.[side] ?? { r: game[side].runs, h: game[side].hits, e: game[side].errors, lob: game[side].lob };
    const label = (side: Side) => {
        const total = totals(side);
        return t('pro.final.line.aria', { team: game[side].name, r: total.r ?? 0, h: total.h ?? 0, e: total.e ?? 0, lob: total.lob ?? 0 });
    };
    const maxLob = Math.max(1, ...(rows ?? []).flatMap((inning) => [inning.away.lob ?? 0, inning.home.lob ?? 0]));

    const block = (side: Side) => {
        const team = game[side];
        const total = totals(side);
        const winner = team.isWinner;
        const sub = (key: 'h' | 'e' | 'lob') => (
            <div className="grid h-[19px] items-center text-center font-condensed text-xs font-semibold tabular-nums text-muted" style={{ gridTemplateColumns: columns }} aria-hidden="true">
                <span className="pr-1.5 text-right font-sans text-[10px] font-extrabold tracking-[0.6px]">{t(`pro.final.line.${key}`)}</span>
                {Array.from({ length: innings }, (_, index) => {
                    const value = half(side, index + 1)?.[key];
                    if (value === null || value === undefined) return <span key={index} />;
                    if (key === 'lob') {
                        return (
                            <span key={index} className={`mx-0.5 rounded leading-[15px] ${value > 0 ? 'text-ink' : ''}`} style={{ background: value > 0 ? withAlpha(team.color, 0.12 + (value / maxLob) * 0.36) : undefined }}>
                                {value}
                            </span>
                        );
                    }
                    if (key === 'e') return <span key={index} className={value > 0 ? 'font-extrabold text-[rgb(var(--pro-warn))]' : ''}>{value}</span>;
                    return <span key={index} className={value > 0 ? 'font-bold text-ink' : ''}>{value}</span>;
                })}
            </div>
        );
        return (
            <div role="group" aria-label={label(side)}>
                <div className="grid h-9 items-center border-t border-line/10 text-center" style={{ gridTemplateColumns: columns }} aria-hidden="true">
                    <span className="flex items-center gap-1 text-left">
                        <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-white">
                            <TeamLogo team={team} size={14} />
                        </span>
                        <span className="text-[13px] font-extrabold">{team.abbrev}</span>
                    </span>
                    {Array.from({ length: innings }, (_, index) => {
                        const value = runs(side, index + 1);
                        const played = game.linescore.some((inning) => inning.n === index + 1);
                        const text = value ?? (played && side === 'home' && index + 1 === game.linescore.length ? 'x' : '');
                        return (
                            <span
                                key={index}
                                className={`mx-px rounded-md font-condensed text-[19px] font-bold leading-[26px] tabular-nums ${value ? 'text-ink' : 'text-muted'}`}
                                style={value ? { background: withAlpha(team.color, 0.28) } : undefined}
                            >
                                {text}
                            </span>
                        );
                    })}
                    <span className={`font-condensed text-[22px] font-extrabold tabular-nums ${winner ? 'text-ink' : 'text-muted'}`}>{total.r ?? 0}</span>
                    <span className="font-condensed text-[17px] font-bold tabular-nums">{total.h ?? 0}</span>
                    <span className="font-condensed text-[17px] font-bold tabular-nums">{total.e ?? 0}</span>
                    {rows && <span className="font-condensed text-[17px] font-bold tabular-nums">{total.lob ?? 0}</span>}
                </div>
                {rows && (
                    <>
                        {sub('h')}
                        {sub('e')}
                        {sub('lob')}
                    </>
                )}
            </div>
        );
    };

    return (
        <ProSection title={t('pro.final.line.title')} aside={rows ? t('pro.final.line.aside') : undefined}>
            <div className="overflow-x-auto scrollbar-none">
                <div className="min-w-[250px]">
                    <div className="grid h-[22px] items-center text-center text-[10px] font-extrabold tracking-[0.4px] text-muted" style={{ gridTemplateColumns: columns }} aria-hidden="true">
                        <span />
                        {Array.from({ length: innings }, (_, index) => (
                            <span key={index}>{index + 1}</span>
                        ))}
                        <span className="text-ink">{t('lineScore.runs')}</span>
                        <span>{t('lineScore.hits')}</span>
                        <span>{t('lineScore.errors')}</span>
                        {rows && <span>LOB</span>}
                    </div>
                    {block('away')}
                    <div className="h-1.5" />
                    {block('home')}
                </div>
            </div>
            {rows && <p className="mt-2.5 text-[11px] leading-snug text-muted">{t('pro.final.line.note')}</p>}
        </ProSection>
    );
};
