// Pizarra de la jornada: juegos de hoy, en vivo, carreras del día (y las de ayer) y el próximo inicio con su cuenta
// regresiva, en tiles con el borde del degradado PRO. Debajo, la barra fina del avance de la temporada.
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { LeagueId, ScheduleGame } from '../../../types';
import { formatTime } from '../../../lib/format';
import type { DaySummary, SeasonProgress } from '../../../lib/pro/portada';
import { CountUp, MOTION_MS, ModuleHeader, countdownParts, motionStyle, pad2, useMotion, useNow } from '../kit';
import { MUTED_STRONG, shortDate, weekdayShort } from './shared';

// Los 4 tiles miden 104 px como en el diseño y, si un texto necesita más (otro idioma, letra más grande), la fila
// crece entera en vez de que el texto se salga sobre el borde. El número del reloj usa su propia altura (30 px).
const Tile: React.FC<{ label: string; aria: string; children: React.ReactNode; sub?: React.ReactNode; clock?: boolean }> = ({ label, aria, children, sub, clock = false }) => (
    <div role="group" aria-label={aria} className="flex min-w-0 rounded-2xl bg-[image:var(--pro-gradient)] p-px">
        <div aria-hidden="true" className="flex min-h-[104px] w-full min-w-0 flex-col justify-between gap-1 rounded-[15px] bg-raised px-[5px] pb-[9px] pt-2.5 min-[360px]:px-2" style={{ color: MUTED_STRONG }}>
            <span className={`flex items-center font-condensed font-extrabold leading-none tabular-nums text-ink ${clock ? 'text-[30px]' : 'text-[34px]'}`}>{children}</span>
            <span className="flex flex-col gap-px">
                {/* A 320 px las palabras no se parten: la etiqueta baja un punto y sin espaciado */}
                <span className="text-[10px] font-extrabold uppercase leading-[1.2] min-[360px]:text-[11px] min-[360px]:tracking-[0.5px]">{label}</span>
                {sub}
            </span>
        </div>
    </div>
);

// Sin recortar: si no cabe en una línea, baja entera (cada pieza sin partirse)
const Sub: React.FC<{ children: React.ReactNode }> = ({ children }) => <span className="flex flex-wrap gap-x-1 text-xs font-semibold leading-[14px]">{children}</span>;
const Piece: React.FC<{ children: React.ReactNode }> = ({ children }) => <span className="whitespace-nowrap">{children}</span>;

// Próximo inicio: cuenta por segundo (solo este tile se vuelve a pintar cada segundo)
const NextTile: React.FC<{ next: ScheduleGame | null; today: string; timeZone: string }> = ({ next, today, timeZone }) => {
    const { t, i18n } = useTranslation();
    const now = useNow(next ? 1000 : null);
    const label = t('pro.portada.tiles.next');
    if (!next) {
        return (
            <Tile label={label} aria={t('pro.portada.tiles.nextNoneAria')} sub={<Sub>{t('pro.portada.tiles.nextNone')}</Sub>} clock>
                —
            </Tile>
        );
    }
    const ms = Date.parse(next.date) - now;
    const { days, hours, minutes, seconds } = countdownParts(Math.max(0, ms));
    const day = new Date(next.date).toLocaleDateString('en-CA', { timeZone });
    const when = next.startTimeTBD ? t('pro.portada.preview.tbd') : formatTime(next.date, i18n.language, timeZone);
    const matchup = t('pro.portada.tiles.matchup', { away: next.away.abbrev, home: next.home.abbrev });
    const clock =
        ms <= 0 ? (
            <span className="text-[clamp(20px,6.4vw,26px)] text-[rgb(var(--pro-live))]">{t('pro.portada.tiles.now')}</span>
        ) : days > 0 ? (
            <span className="whitespace-nowrap text-[clamp(22px,7.4vw,30px)]">
                {days}
                <span className="text-[clamp(14px,4.4vw,18px)]" style={{ color: MUTED_STRONG }}>{t('pro.portada.tiles.d')} </span>
                {hours}
                <span className="text-[clamp(14px,4.4vw,18px)]" style={{ color: MUTED_STRONG }}>{t('pro.portada.tiles.h')}</span>
            </span>
        ) : (
            <span className="whitespace-nowrap">
                <span className="text-[clamp(22px,7.4vw,30px)]">
                    {hours}:{pad2(minutes)}
                </span>
                <span className="text-[clamp(14px,4.4vw,18px)]" style={{ color: MUTED_STRONG }}>:{pad2(seconds)}</span>
            </span>
        );
    return (
        <Tile
            label={label}
            aria={t('pro.portada.tiles.nextAria', { away: next.away.name, home: next.home.name, time: when })}
            sub={
                <>
                    <Sub>
                        <Piece>{matchup}</Piece>
                    </Sub>
                    <Sub>
                        {day !== today && <Piece>{weekdayShort(day, i18n.language)} ·</Piece>}
                        <Piece>{when}</Piece>
                    </Sub>
                </>
            }
            clock
        >
            {clock}
        </Tile>
    );
};

interface PizarraProps {
    summary: DaySummary;
    progress: SeasonProgress | null;
    league: LeagueId;
    today: string;
    timeZone: string;
}

export const Pizarra: React.FC<PizarraProps> = ({ summary, progress, league, today, timeZone }) => {
    const { t, i18n } = useTranslation();
    const motion = useMotion();
    const lang = i18n.language;
    const phase = league === 'lidom' ? 'regular' : 'tournament';
    let left = '';
    let right = '';
    let aria = '';
    if (progress) {
        const date = progress.nextDate ? shortDate(progress.nextDate, lang) : '';
        if (progress.stage === 'regular') left = t(`pro.portada.season.${phase}Day`, { day: progress.day, total: progress.total });
        else if (progress.stage === 'postseason') left = t('pro.portada.season.postDay', { day: progress.day, total: progress.total });
        else if (progress.stage === 'break') left = t(`pro.portada.season.${phase}Over`);
        else left = t('pro.portada.season.preseason');
        if (progress.nextKind === 'post') right = t(league === 'lidom' ? 'pro.portada.season.roundRobinFrom' : 'pro.portada.season.postFrom', { date });
        else if (progress.nextKind === 'end') right = t('pro.portada.season.endsOn', { date });
        else if (progress.nextKind === 'start') right = t('pro.portada.season.startsOn', { date });
        aria = [left, right].filter(Boolean).join('. ');
    }
    const fraction = progress ? Math.min(1, Math.max(0, progress.fraction)) : 0;

    return (
        <section aria-label={t('pro.portada.tiles.title')} className="flex flex-col gap-3">
            <ModuleHeader title={t('pro.portada.tiles.title')} />
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,1.45fr)] gap-2">
                <Tile label={t('pro.portada.tiles.games')} aria={t('pro.portada.tiles.gamesAria', { count: summary.games })}>
                    <CountUp value={summary.games} />
                </Tile>
                <Tile label={t('pro.portada.tiles.live')} aria={summary.live ? t('pro.portada.tiles.liveAria', { count: summary.live }) : t('pro.portada.tiles.liveNone')}>
                    <span className={summary.live ? 'text-[rgb(var(--pro-live))]' : ''}>
                        <CountUp value={summary.live} />
                    </span>
                </Tile>
                <Tile
                    label={t('pro.portada.tiles.runs')}
                    aria={summary.runsYesterday !== null ? t('pro.portada.tiles.runsAriaYesterday', { count: summary.runs, yesterday: summary.runsYesterday }) : t('pro.portada.tiles.runsAria', { count: summary.runs })}
                    sub={
                        summary.runsYesterday !== null ? (
                            <Sub>
                                <Piece>{t('pro.portada.tiles.yesterday', { count: summary.runsYesterday })}</Piece>
                            </Sub>
                        ) : undefined
                    }
                >
                    <CountUp value={summary.runs} />
                </Tile>
                <NextTile next={summary.next} today={today} timeZone={timeZone} />
            </div>
            {progress && (
                <div className="flex flex-col gap-[7px]">
                    <div role="img" aria-label={aria} className="relative h-1.5 overflow-hidden rounded-full bg-raised">
                        {fraction > 0 && (
                            <span
                                className={`absolute inset-y-0 left-0 rounded-full bg-[image:var(--pro-gradient-line)] ${motion.animate ? 'pro-anim-grow-x' : ''}`}
                                style={{ width: `${fraction * 100}%`, backgroundSize: `${100 / fraction}% 100%`, ...motionStyle(motion, MOTION_MS.count, 0), ['--pro-delay' as string]: motion.animate ? '200ms' : '0ms' }}
                            />
                        )}
                    </div>
                    {/* Sin recortar: si no caben en una línea, la derecha baja a la siguiente */}
                    <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5 text-xs font-semibold text-muted" aria-hidden="true">
                        <span className="min-w-0">{left}</span>
                        <span className="ml-auto min-w-0 text-right">{right}</span>
                    </div>
                </div>
            )}
        </section>
    );
};
