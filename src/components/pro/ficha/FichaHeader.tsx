import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share2 } from 'lucide-react';
import type { LeagueId } from '../../../types';
import type { PlayerDetail } from '../../../lib/stats';
import { numOf } from '../../../lib/advanced';
import { todayKey } from '../../../lib/format';
import { chronological, rollingValues, seasonAge, sumHitting, sumPitching, valueOfGames, windowGames, ipOf } from '../../../lib/pro/estadisticas';
import type { PlayerPro } from '../../../types/pro-liga';
import { DrawPath, linePath, teamInk, useChartBox, useMotion } from '../kit';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { dateRange, era, heightText, placeText, rate } from './format';

interface FichaHeaderProps {
    id: number;
    name: string;
    /** El equipo que pasó la pantalla (para pintar mientras llega la ficha) */
    team?: { id: number | null; logo?: string | null; color?: string | null } | null;
    player?: PlayerDetail;
    pro?: PlayerPro;
    color: string;
    league: LeagueId;
    seasonText: string;
    onShare?: () => void;
    sharing?: boolean;
}

// Cabecera de la ficha PRO en el color del equipo: foto, número, nombre, chips de bio (con el debut en MLB y la edad
// en la temporada vista), premios de la liga y su forma reciente (OPS o EFE de los últimos 7 o 15 días).
export const FichaHeader: React.FC<FichaHeaderProps> = ({ id, name, team, player, pro, color, league, seasonText, onShare, sharing }) => {
    const { t, i18n } = useTranslation();
    const ink = teamInk(color);
    const number = pro?.number || player?.number || null;
    const side = (code: string | null) => (code ? t(`statsPage.side.${code}`, { defaultValue: code }) : null);
    const age = player ? seasonAge(player.birthDate, player.season, league) : null;
    const debut = pro?.bio.mlbDebut || player?.mlbDebut;
    const chips = player
        ? ([
              player.bats && player.throws ? t('statsPage.batsThrows', { bats: side(player.bats), throws: side(player.throws) }) : null,
              age ? t('pro.ficha.header.age', { age, season: seasonText }) : null,
              debut ? t('pro.ficha.header.debut', { year: debut.slice(0, 4) }) : null,
              placeText(player.birthPlace, i18n.language),
              player.height && player.weight ? `${heightText(player.height)} · ${player.weight} lb` : null,
              pro?.bio.draft?.year ? t('pro.ficha.header.draft', { year: pro.bio.draft.year, round: pro.bio.draft.round ?? '—' }) : null
          ].filter(Boolean) as string[])
        : [];
    const awards = (pro?.awards ?? []).filter((award) => award.season);
    const teamName = player?.team?.name || pro?.team?.name || ' ';
    const teamForPhoto = player?.team ? { id: player.team.id, logo: player.team.logo, color: player.team.color } : team;
    const abbrev = player?.team?.abbrev || pro?.team?.abbrev;

    return (
        <section className="relative overflow-hidden rounded-[28px] p-4" style={{ background: `linear-gradient(180deg, rgba(0,0,0,0) 40%, rgba(0,0,0,${ink === '#ffffff' ? 0.28 : 0.06}) 100%), ${color}`, color: ink }} aria-label={t('pro.ficha.header.aria', { name })}>
            {number && (
                <span aria-hidden="true" className="pointer-events-none absolute -right-2 -top-6 select-none font-condensed text-[150px] font-extrabold leading-none opacity-[0.16]">
                    {number}
                </span>
            )}
            {onShare && (
                <button type="button" onClick={onShare} disabled={sharing} className="absolute right-3 top-3 z-[1] flex h-11 w-11 items-center justify-center rounded-full bg-black/15 disabled:opacity-60" aria-label={t('pro.ficha.share.button')}>
                    <Share2 className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>
            )}
            <div className="relative flex items-center gap-4 pr-10">
                <PlayerPhoto personId={id} name={name} size={96} background="rgba(255,255,255,0.25)" team={teamForPhoto} />
                <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold opacity-85">{[number ? `#${number}` : null, player?.pos, abbrev].filter(Boolean).join(' · ') || ' '}</p>
                    <h3 className="text-[26px] font-black leading-[1.05] tracking-[-0.5px] [text-wrap:balance]">{name}</h3>
                    <p className="mt-0.5 truncate text-sm font-semibold opacity-85">{teamName}</p>
                </div>
            </div>
            {(chips.length > 0 || awards.length > 0) && (
                <ul className="relative mt-3 flex flex-wrap gap-1.5" aria-label={t('pro.ficha.header.bio')}>
                    {awards.map((award) => (
                        <li key={`${award.id}-${award.season}`} className="rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-extrabold text-[#14151a]">
                            {t(`pro.ficha.awards.${award.id}`, { defaultValue: award.name, season: award.season })}
                        </li>
                    ))}
                    {chips.map((chip) => (
                        <li key={chip} className="rounded-full bg-black/15 px-2.5 py-1 text-[12px] font-semibold">
                            {chip}
                        </li>
                    ))}
                </ul>
            )}
            {player && <RecentForm player={player} seasonText={seasonText} />}
        </section>
    );
};

const WINDOWS = [7, 15] as const;

/** Forma reciente: OPS (o EFE) de los últimos 7 o 15 días contra su temporada, con el promedio móvil de 5 juegos */
const RecentForm: React.FC<{ player: PlayerDetail; seasonText: string }> = ({ player, seasonText }) => {
    const { t, i18n } = useTranslation();
    const [days, setDays] = useState<(typeof WINDOWS)[number]>(15);
    const pitcher = player.role === 'P';
    const history = useMemo(() => chronological(player.log), [player.log]);
    const ongoing = player.season === player.currentSeason;
    const end = ongoing ? todayKey() : history[history.length - 1]?.date;
    const games = useMemo(() => (end ? windowGames(history, days, end) : []), [history, days, end]);
    const rolling = useMemo(() => rollingValues(history, games, player.role), [history, games, player.role]);
    if (history.length < 3 || !end) return null;

    const value = games.length ? valueOfGames(games, player.role) : null;
    const season = numOf(pitcher ? player.pitching?.era : player.hitting?.ops);
    const write = pitcher ? era : rate;
    const metric = t(pitcher ? 'pro.ficha.form.era' : 'pro.ficha.form.ops');
    let detail = '';
    if (games.length) {
        if (pitcher) {
            const total = sumPitching(games.map((game) => game.pitching));
            detail = t('pro.ficha.form.detailP', { count: games.length, ip: ipOf(total.outs), season: write(season) });
        } else {
            const total = sumHitting(games.map((game) => game.hitting));
            detail = t('pro.ficha.form.detailB', { count: games.length, h: total.h, ab: total.ab, season: write(season) });
        }
    }
    const delta = value !== null && season !== null ? value - season : null;

    return (
        <div className="relative mt-4 rounded-2xl bg-black/45 p-3.5 text-white">
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <p className="text-[11px] font-extrabold uppercase tracking-[1.2px] opacity-80">{ongoing ? t('pro.ficha.form.now', { season: seasonText }) : t('pro.ficha.form.close', { season: seasonText })}</p>
                    <p className="text-[15px] font-extrabold">{t('pro.ficha.form.title', { metric, days })}</p>
                </div>
                <div className="flex shrink-0 rounded-full bg-black/30 p-0.5" role="group" aria-label={t('pro.ficha.form.windowLabel')}>
                    {WINDOWS.map((option) => (
                        <button
                            key={option}
                            type="button"
                            aria-pressed={days === option}
                            onClick={() => setDays(option)}
                            aria-label={t('pro.ficha.form.windowAria', { count: option })}
                            className={`h-11 min-w-11 rounded-full px-3 text-[13px] font-bold ${days === option ? 'bg-white text-[#14151a]' : 'text-white/80'}`}
                        >
                            {t('pro.ficha.form.days', { count: option })}
                        </button>
                    ))}
                </div>
            </div>
            {games.length ? (
                <div className="mt-2 flex items-end gap-3">
                    <div className="min-w-0 shrink-0">
                        <div className="flex items-center gap-2">
                            <span className="font-condensed text-[44px] font-extrabold leading-none tabular-nums">{write(value)}</span>
                            {delta !== null && <FixedDelta value={delta} display={pitcher ? Math.abs(delta).toFixed(2) : rate(Math.abs(delta))} better={pitcher ? 'lower' : 'higher'} />}
                        </div>
                        <p className="mt-1 text-[12px] font-semibold opacity-85">{dateRange(games[0].date, games[games.length - 1].date, i18n.language)}</p>
                        <p className="text-[12px] opacity-85">{detail}</p>
                    </div>
                    <Sparkline values={rolling} season={season} pitcher={pitcher} label={t('pro.ficha.form.sparkAria', { metric, list: rolling.map((item) => write(item)).join(', '), season: write(season) })} />
                </div>
            ) : (
                <p className="mt-2 text-[13px] opacity-85">{t('pro.ficha.form.empty', { count: days })}</p>
            )}
            {games.length > 1 && (
                <p className="mt-1.5 flex items-center justify-end gap-3 text-[11px] font-semibold opacity-85" aria-hidden="true">
                    <span className="flex items-center gap-1">
                        <span className="h-0.5 w-3 rounded bg-white" />
                        {t('pro.ficha.form.rolling')}
                    </span>
                    <span className="flex items-center gap-1">
                        <span className="h-0 w-3 border-t border-dashed border-white" />
                        {write(season)}
                    </span>
                </p>
            )}
        </div>
    );
};

const Sparkline: React.FC<{ values: (number | null)[]; season: number | null; pitcher: boolean; label: string }> = ({ values, season, label }) => {
    const motion = useMotion();
    const [ref, { width, seen }] = useChartBox<HTMLDivElement>(160);
    const height = 64;
    const numbers = values.filter((value): value is number => value !== null && Number.isFinite(value));
    if (values.length < 2 || !numbers.length) return <div className="flex-1" />;
    const all = season !== null ? [...numbers, season] : numbers;
    let low = Math.min(...all);
    let high = Math.max(...all);
    if (high - low < 0.05) {
        low -= 0.05;
        high += 0.05;
    }
    const pad = 6;
    const x = (index: number) => pad + (index / (values.length - 1)) * (width - pad * 2);
    const y = (value: number) => pad + (1 - (value - low) / (high - low)) * (height - pad * 2);
    const points = values.map((value, index) => (value === null || !Number.isFinite(value) ? null : ([x(index), y(value)] as [number, number])));
    const last = [...points].reverse().find(Boolean);
    return (
        <div ref={ref} className="min-w-0 flex-1">
            <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="block overflow-visible">
                {season !== null && <line x1={pad} x2={width - pad} y1={y(season)} y2={y(season)} stroke="currentColor" strokeOpacity={0.7} strokeDasharray="3 3" />}
                <DrawPath d={linePath(points)} seen={seen} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
                {last && <circle cx={last[0]} cy={last[1]} r={4} fill="currentColor" className={motion.animate && seen ? 'pro-anim-pop' : ''} />}
            </svg>
        </div>
    );
};

/**
 * Variación sobre el color del equipo: colores fijos (no del tema) porque el fondo de la cabecera es siempre oscuro;
 * verde si es para bien, rojo si es para mal. El lector oye «sube .057» o «baja .057».
 */
const FixedDelta: React.FC<{ value: number; display: string; better: 'higher' | 'lower' }> = ({ value, display, better }) => {
    const { t } = useTranslation();
    if (!Number.isFinite(value) || value === 0) return null;
    const up = value > 0;
    const good = up === (better === 'higher');
    return (
        <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-extrabold tabular-nums ${good ? 'bg-[#dcfce7] text-[#166534]' : 'bg-[#fee2e2] text-[#b91c1c]'}`}>
            <svg aria-hidden="true" width="8" height="8" viewBox="0 0 10 10">
                <path d={up ? 'M5 1 L9.5 8.5 H0.5 Z' : 'M5 9 L9.5 1.5 H0.5 Z'} fill="currentColor" />
            </svg>
            <span aria-hidden="true">{display}</span>
            <span className="sr-only">{t(up ? 'pro.kit.delta.up' : 'pro.kit.delta.down', { value: display })}</span>
        </span>
    );
};
