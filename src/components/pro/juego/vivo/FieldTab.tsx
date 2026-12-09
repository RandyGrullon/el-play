import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import { slot } from '../../../../lib/links';
import { ChipButton, ChipRow, Enter, ProNote, ProSection, initials, shortName, teamInk } from '../../kit';
import { PlayerLink } from '../../../ui/PlayerLink';
import { TeamLink } from '../../../ui/TeamLink';
import { TeamLogo } from '../../../ui/TeamLogo';
import { withNodes } from '../../../ui/TextLinks';
import { Avatar, halfInning } from './parts';

// Pestaña «En el terreno»: los 9 defensores en su posición con su foto, el bullpen (quién no ha lanzado, con su EFE y
// sus entradas de la temporada; los usados hoy con su línea y quién está en el montículo) y la banca con su OPS.

interface FieldTabProps {
    game: GameDetail;
    pro?: GamePro;
}

type Side = 'away' | 'home';
type Spot = 'pitcher' | 'catcher' | 'first' | 'second' | 'third' | 'shortstop' | 'left' | 'center' | 'right';

// Lugar de cada posición sobre el dibujo del terreno (%), home abajo al centro
const SPOTS: Record<Spot, { x: number; y: number; abbr: string }> = {
    center: { x: 50, y: 10, abbr: 'CF' },
    left: { x: 18, y: 27, abbr: 'LF' },
    right: { x: 82, y: 27, abbr: 'RF' },
    shortstop: { x: 34, y: 48, abbr: 'SS' },
    second: { x: 64, y: 45, abbr: '2B' },
    third: { x: 17, y: 64, abbr: '3B' },
    first: { x: 83, y: 64, abbr: '1B' },
    pitcher: { x: 50, y: 64, abbr: 'P' },
    catcher: { x: 50, y: 89, abbr: 'C' }
};

/** Círculo con las iniciales en el color del equipo (bullpen y banca: listas largas sin fotos) */
const Initials: React.FC<{ name: string; color: string; muted?: boolean }> = ({ name, color, muted }) => (
    <span
        aria-hidden="true"
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${muted ? 'bg-raised text-muted' : ''}`}
        style={muted ? undefined : { backgroundColor: color, color: teamInk(color) }}
    >
        {initials(name)}
    </span>
);

/** Fila del bullpen o la banca: abre la ficha del pelotero */
const Row: React.FC<{ children: React.ReactNode; label: string; id: number; dim?: boolean }> = ({ children, label, id, dim }) => (
    <li className="border-b border-line/[0.08] last:border-b-0">
        <PlayerLink id={id} label={label} className={`flex min-h-12 items-center gap-2.5 py-1.5 hover:no-underline ${dim ? 'opacity-60' : ''}`}>
            {children}
        </PlayerLink>
    </li>
);

const Figure: React.FC<{ value: string; label: string; strong?: boolean }> = ({ value, label, strong }) => (
    <span className="flex min-w-10 shrink-0 flex-col items-end leading-[18px]">
        <span className={`font-condensed font-extrabold tabular-nums ${strong ? 'text-[17px] text-ink' : 'text-[15px] text-muted'}`}>{value}</span>
        <span className="text-[10px] font-bold leading-3 text-muted">{label}</span>
    </span>
);

const Eyebrow: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => <p className={`mb-0.5 text-[11px] font-extrabold uppercase tracking-[1px] ${className}`}>{children}</p>;

export const FieldTab: React.FC<FieldTabProps> = ({ game, pro }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const defense = pro?.defense ?? null;
    const fieldingSide: Side = defense?.teamId === game.home.id ? 'home' : defense?.teamId === game.away.id ? 'away' : game.inning?.isTop ? 'home' : 'away';
    const [chosen, setSide] = useState<Side | null>(null);
    const side = chosen ?? fieldingSide;
    const name = (id: number) => pro?.players?.[String(id)]?.name ?? null;

    if (!pro) return <ProNote tone="pending">{t('pro.vivo.field.loading')}</ProNote>;
    const team = game[side];
    const teamLabel = team.teamName || team.abbrev;
    const box = pro.box[side];
    const used = game.box[side].pitchers;
    const nowPitching = game.state === 'live' ? (game.matchup?.pitcher.id ?? null) : null;
    const sides: Side[] = fieldingSide === 'home' ? ['home', 'away'] : ['away', 'home'];

    return (
        <div className="space-y-4">
            <ChipRow label={t('pro.vivo.field.teamPick')}>
                {sides.map((value) => (
                    <ChipButton key={value} active={side === value} onClick={() => setSide(value)} icon={<TeamLogo team={game[value]} size={20} />} ariaLabel={game[value].name}>
                        {game[value].teamName || game[value].abbrev}
                    </ChipButton>
                ))}
            </ChipRow>

            {defense && side === fieldingSide ? (
                <ProSection title={t('pro.vivo.field.defense')} aside={t('pro.vivo.field.onField')} bodyClassName="p-3">
                    <div className="relative mx-auto aspect-[1/0.92] w-full max-w-[380px]">
                        <svg viewBox="0 0 100 92" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
                            <path d="M50 88 L4 42 Q50 -14 96 42 Z" fill="#3f9b63" fillOpacity={0.16} stroke="#3f9b63" strokeOpacity={0.5} strokeWidth={0.6} />
                            <path d="M50 88 L28 66 Q50 36 72 66 Z" fill="#c08a52" fillOpacity={0.26} />
                            <path d="M50 84 L37 71 L50 58 L63 71 Z" fill="#3f9b63" fillOpacity={0.24} className="stroke-line/30" strokeWidth={0.4} />
                            {[
                                [63, 71],
                                [50, 58],
                                [37, 71]
                            ].map(([x, y]) => (
                                <rect key={`${x}${y}`} x={x - 1.4} y={y - 1.4} width={2.8} height={2.8} transform={`rotate(45 ${x} ${y})`} className="fill-surface" />
                            ))}
                        </svg>
                        <ul aria-label={t('pro.vivo.field.defenseAria', { team: team.name })}>
                            {(Object.keys(SPOTS) as Spot[]).map((spot, index) => {
                                const person = defense[spot];
                                if (!person) return null;
                                const place = SPOTS[spot];
                                return (
                                    <Enter as="li" key={spot} index={index} className="absolute -ml-12 -mt-[26px] flex w-24 flex-col items-center gap-0.5" style={{ left: `${place.x}%`, top: `${place.y}%` }}>
                                        <PlayerLink id={person.id} decorative className="flex shrink-0">
                                            <Avatar person={person} team={team} size={30} />
                                        </PlayerLink>
                                        <span className="flex max-w-24 items-center gap-[3px] rounded-full bg-surface px-1.5 py-px shadow-card">
                                            <span aria-hidden="true" className="shrink-0 text-[10px] font-extrabold text-muted">
                                                {place.abbr}
                                            </span>
                                            <span className="sr-only">{t(`pro.vivo.field.pos.${spot}`)}: </span>
                                            <PlayerLink id={person.id} label={person.name} className="min-w-0 truncate text-[11px] font-extrabold">
                                                {shortName(person.name, true).replace(/^\S+\s/, '')}
                                            </PlayerLink>
                                        </span>
                                    </Enter>
                                );
                            })}
                        </ul>
                    </div>
                    <p className="mt-2.5 text-xs text-muted">
                        {withNodes(t('pro.vivo.field.defenseNote', { team: slot('team'), half: game.inning ? halfInning(game.inning.n, game.inning.isTop, lang) : '' }), {
                            team: <TeamLink id={team.id}>{teamLabel}</TeamLink>
                        })}
                    </p>
                </ProSection>
            ) : (
                <ProNote tone="neutral">{defense ? t('pro.vivo.field.atBatNow', { team: teamLabel }) : t('pro.vivo.field.noDefense')}</ProNote>
            )}

            <ProSection title={t('pro.vivo.field.bullpen')} aside={t('pro.vivo.field.bullpenAside')} bodyClassName="px-4 py-3">
                <Eyebrow className="text-[rgb(var(--pro-up))]">{t('pro.vivo.field.available', { count: box.bullpen.length })}</Eyebrow>
                {box.bullpen.length ? (
                    <ul>
                        {box.bullpen.map((arm) => {
                            const armName = name(arm.id) ?? `#${arm.number ?? '—'}`;
                            const sub = [arm.number ? `#${arm.number}` : null, arm.throws ? t(`pro.vivo.hand.throws.${arm.throws}`, { defaultValue: arm.throws }) : null].filter(Boolean).join(' · ');
                            return (
                                <Row key={arm.id} id={arm.id} label={`${armName}, ${sub}. ${arm.season.era ?? '—'} ${t('pro.vivo.duel.era')}, ${arm.season.ip ?? '—'} IP`}>
                                    <Initials name={armName} color={team.color} />
                                    <span className="min-w-0 flex-1 leading-tight">
                                        <span className="block truncate text-sm font-extrabold">{armName}</span>
                                        <span className="block truncate text-xs text-muted">{sub}</span>
                                    </span>
                                    <Figure value={arm.season.era ?? '—'} label={t('pro.vivo.duel.era')} strong />
                                    <Figure value={arm.season.ip ?? '—'} label="IP" />
                                </Row>
                            );
                        })}
                    </ul>
                ) : (
                    <p className="py-2 text-xs text-muted">{t('pro.vivo.field.noBullpen')}</p>
                )}
                {used.length > 0 && (
                    <>
                        <Eyebrow className="mt-3 text-muted">{t('pro.vivo.field.usedToday', { count: used.length })}</Eyebrow>
                        <ul>
                            {used.map((arm) => {
                                const armName = name(arm.id) ?? arm.name;
                                const now = arm.id === nowPitching;
                                const line = [arm.np !== null ? `${arm.np} P` : null, `${arm.ip} IP`].filter(Boolean).join(' · ');
                                return (
                                    <Row key={arm.id} id={arm.id} label={`${armName}${now ? `, ${t('pro.vivo.field.onMound')}` : ''}: ${line}`} dim={!now}>
                                        <Initials name={armName} color={team.color} muted={!now} />
                                        <span className={`min-w-0 flex-1 truncate text-sm ${now ? 'font-extrabold' : 'font-semibold'}`}>
                                            {armName}
                                            {now ? ` · ${t('pro.vivo.field.onMound')}` : ''}
                                        </span>
                                        <span className={`shrink-0 font-condensed text-[15px] font-extrabold tabular-nums ${now ? 'text-ink' : 'text-muted'}`}>{line}</span>
                                    </Row>
                                );
                            })}
                        </ul>
                    </>
                )}
            </ProSection>

            <ProSection title={t('pro.vivo.field.bench')} aside={t('pro.vivo.field.benchAside')} bodyClassName="px-4 py-3">
                {box.bench.length ? (
                    <ul>
                        {box.bench.map((player) => {
                            const playerName = name(player.id) ?? `#${player.number ?? '—'}`;
                            const sub = [player.number ? `#${player.number}` : null, player.pos, player.bats ? t(`pro.vivo.hand.bats.${player.bats}`, { defaultValue: player.bats }) : null].filter(Boolean).join(' · ');
                            return (
                                <Row key={player.id} id={player.id} label={`${playerName}, ${sub}. ${player.season.ops ?? '—'} OPS`}>
                                    <Initials name={playerName} color={team.color} />
                                    <span className="min-w-0 flex-1 leading-tight">
                                        <span className="block truncate text-sm font-extrabold">{playerName}</span>
                                        <span className="block truncate text-xs text-muted">{sub}</span>
                                    </span>
                                    <Figure value={player.season.ops ?? '—'} label={player.season.ab ? t('pro.vivo.field.opsAb', { count: player.season.ab }) : 'OPS'} strong />
                                </Row>
                            );
                        })}
                    </ul>
                ) : (
                    <p className="py-2 text-xs text-muted">{t('pro.vivo.field.noBench')}</p>
                )}
            </ProSection>
            <p className="text-xs text-muted">{t('pro.vivo.field.note')}</p>
        </div>
    );
};
