import React from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { GameDetail, Pitch, PersonRef } from '../../../../types';
import type { GamePro, ProPitch, ProPlayer } from '../../../../lib/pro/juego';
import { pitchCallName } from '../../../../lib/baseball';
import { zoneFromLocation, zonePlace } from '../../../../lib/pro/vivo';
import { PlayerPhoto } from '../../../ui/PlayerPhoto';
import { MOTION_MS, MOTION_EASE, shortName, useMotion } from '../../kit';

// Piezas compartidas del juego en vivo y la hoja de zona: puntos de bolas/strikes/outs, el diamante con los
// corredores, la foto del pelotero y los textos de cada pitcheo.

type Team = GameDetail['away'];

/** Equipo al bate y equipo en el terreno de un turno */
export const sidesOf = (game: GameDetail, top: boolean) => ({ batting: top ? game.away : game.home, fielding: top ? game.home : game.away });

/** Pelotero del juego (gameData.players + número del box) */
export const playerOf = (pro: GamePro | undefined, id: number | null | undefined): ProPlayer | null => (id && pro?.players?.[String(id)]) || null;

/** Ordinal corto de una entrada o base: «3.ª» en español, «3rd» en inglés */
export const ordinal = (n: number, lang: string) => {
    if (!lang.startsWith('en')) return `${n}.ª`;
    const tens = n % 100;
    const suffix = tens >= 11 && tens <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
    return `${n}${suffix}`;
};

/** «▲ 7.ª» / «▼ 3rd» */
export const halfInning = (n: number, top: boolean, lang: string) => `${top ? '▲' : '▼'} ${ordinal(n, lang)}`;

// ---------------------------------------------------------------- Bolas, strikes y outs

const DotsRow: React.FC<{ label: string; on: number; total: number; color: string }> = ({ label, on, total, color }) => {
    const motion = useMotion();
    return (
        <span className="flex items-center gap-1.5">
            <span className="w-3 text-[11px] font-extrabold text-muted">{label}</span>
            {Array.from({ length: total }, (_, index) => (
                <span
                    key={index}
                    className="h-2.5 w-2.5 rounded-full"
                    style={{
                        backgroundColor: index < on ? color : 'rgb(var(--line) / 0.18)',
                        transform: index < on ? 'scale(1)' : 'scale(0.85)',
                        transition: motion.animate ? `background-color ${MOTION_MS.tab}ms ease, transform ${MOTION_MS.tab}ms ${MOTION_EASE}` : 'none'
                    }}
                />
            ))}
        </span>
    );
};

/** Puntos de bolas (3), strikes (2) y outs (2), con su texto para el lector */
export const CountDots: React.FC<{ balls: number; strikes: number; outs: number; className?: string }> = ({ balls, strikes, outs, className = '' }) => {
    const { t } = useTranslation();
    return (
        <span role="img" aria-label={t('pro.vivo.countAria', { balls, strikes, count: outs })} className={`flex flex-col gap-1 ${className}`}>
            <DotsRow label={t('pro.vivo.b')} on={Math.min(3, balls)} total={3} color="rgb(var(--ball))" />
            <DotsRow label={t('pro.vivo.s')} on={Math.min(2, strikes)} total={2} color="rgb(var(--strike))" />
            <DotsRow label={t('pro.vivo.o')} on={Math.min(2, outs)} total={2} color="rgb(var(--gold))" />
        </span>
    );
};

// ---------------------------------------------------------------- Diamante con corredores

/** Diamante grande: las bases ocupadas en el color del equipo al bate, con la inicial y el apellido (sin «Jr.») */
export const RunnerDiamond: React.FC<{ runners: GameDetail['runners']; color: string; size?: number; names?: boolean }> = ({ runners, color, size = 132, names = true }) => {
    const { t } = useTranslation();
    const motion = useMotion();
    const bases: { key: 'first' | 'second' | 'third'; x: number; y: number }[] = [
        { key: 'second', x: 50, y: 18 },
        { key: 'third', x: 18, y: 50 },
        { key: 'first', x: 82, y: 50 }
    ];
    const occupied = bases.filter((base) => runners[base.key]);
    const aria = occupied.length ? t('pro.vivo.runnersOn', { list: occupied.map((base) => `${t(`pro.vivo.base.${base.key}`)}: ${runners[base.key]!.name}`).join(', ') }) : t('pro.vivo.basesEmpty');
    return (
        <div role="img" aria-label={aria} className="relative shrink-0" style={{ width: size, height: size * 0.78 }}>
            <svg viewBox="0 0 100 78" className="absolute inset-0 h-full w-full" aria-hidden="true">
                <path d="M50 70 L82 50 L50 18 L18 50 Z" fill="none" className="stroke-line/25" strokeWidth={1.2} />
                {bases.map((base) => {
                    const on = !!runners[base.key];
                    return (
                        <rect
                            key={base.key}
                            x={base.x - 8}
                            y={base.y - 8}
                            width={16}
                            height={16}
                            rx={2.5}
                            transform={`rotate(45 ${base.x} ${base.y})`}
                            fill={on ? color : 'rgb(var(--surface))'}
                            stroke={on ? color : 'rgb(var(--faint))'}
                            strokeWidth={1.8}
                            className={on && motion.animate ? 'pro-anim-pop' : undefined}
                        />
                    );
                })}
                <path d="M46 66 L54 66 L54 70 L50 74 L46 70 Z" className="fill-muted" />
            </svg>
            {names &&
                bases.map((base) => {
                    const runner = runners[base.key];
                    if (!runner) return null;
                    return (
                        <span
                            key={base.key}
                            aria-hidden="true"
                            className="absolute max-w-[64px] -translate-x-1/2 truncate whitespace-nowrap rounded-md bg-surface/90 px-1 text-[11px] font-extrabold leading-4 text-ink"
                            style={{ left: `${base.x}%`, top: `${(base.y / 78) * 100 + (base.key === 'second' ? -27 : 13)}%` }}
                        >
                            {shortName(runner.name, true)}
                        </span>
                    );
                })}
        </div>
    );
};

// ---------------------------------------------------------------- Foto

/** Foto del pelotero en círculo con el logo de su equipo (o sus iniciales en el color del equipo) */
export const Avatar: React.FC<{ person: PersonRef | null | undefined; team: Team; size?: number }> = ({ person, team, size = 52 }) =>
    person ? <PlayerPhoto personId={person.id} name={person.name} size={size} background={`${team.color}33`} team={team} /> : null;

// ---------------------------------------------------------------- Textos de un pitcheo

/** «abajo y afuera», «el corazón de la zona», «fuera de la zona, arriba y adentro» */
export const placeText = (t: TFunction, pitch: Pick<Pitch, 'zone' | 'x' | 'z' | 'top' | 'bot'>, batterSide: string | null | undefined) => {
    const zone = pitch.zone ?? zoneFromLocation(pitch.x, pitch.z, pitch.top, pitch.bot);
    const place = zonePlace(zone, batterSide);
    if (!place) return null;
    if (place.heart) return t('pro.vivo.place.heart');
    const where = t(`pro.vivo.place.${place.row}_${place.col}`);
    return place.inZone ? where : t('pro.vivo.place.outside', { where });
};

/** Resultado del pitcheo en palabras cortas (la misma traducción del Lite) */
export const callText = (pitch: Pick<Pitch, 'code' | 'call'>, lang: string) => pitchCallName(pitch, lang);

/** Velocidad con un decimal y coma en español: 95,3 */
export const fmtMph = (value: number | null | undefined, lang: string, digits = 1) =>
    typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString(lang.startsWith('en') ? 'en-US' : 'es-DO', { minimumFractionDigits: digits, maximumFractionDigits: digits }) : null;

/** Pulgadas con signo: «16.2″», «−15.2″» */
export const fmtInches = (value: number | null | undefined, lang: string) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    const text = fmtMph(Math.abs(value), lang);
    return `${value < -0.05 ? '−' : ''}${text}″`;
};

/** ¿Cayó en la zona de strike por la ubicación? (para «Ubicación: …, a 2.4 pies del suelo») */
export const heightText = (t: TFunction, z: number | null, lang: string) => (typeof z === 'number' ? t('pro.vivo.height', { feet: fmtMph(z, lang) }) : null);

/** El reto ABS de un pitcheo: quién lo pidió y cómo terminó */
export const absOf = (pro: ProPitch | null | undefined) => (pro?.rev && pro.rev.type === 'MJ' ? pro.rev : null);
