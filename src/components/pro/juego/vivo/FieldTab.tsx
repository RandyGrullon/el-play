import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import { Enter, ProNote, ProSection, ProSegmented, segmentedPanelProps, shortName, teamInk } from '../../kit';

// Pestaña «En el terreno»: los 9 defensores en su posición, el bullpen (quién no ha lanzado, con su EFE y sus
// entradas de la temporada; los que ya lanzaron en gris con sus pitcheos de hoy) y la banca con su OPS.

interface FieldTabProps {
    game: GameDetail;
    pro?: GamePro;
}

type Side = 'away' | 'home';
type Spot = 'pitcher' | 'catcher' | 'first' | 'second' | 'third' | 'shortstop' | 'left' | 'center' | 'right';

// Lugar de cada posición sobre el dibujo del terreno (%), home abajo al centro
const SPOTS: Record<Spot, { x: number; y: number; n: number }> = {
    left: { x: 18, y: 26, n: 7 },
    center: { x: 50, y: 10, n: 8 },
    right: { x: 82, y: 26, n: 9 },
    shortstop: { x: 34, y: 50, n: 6 },
    second: { x: 64, y: 47, n: 4 },
    third: { x: 18, y: 64, n: 5 },
    first: { x: 82, y: 64, n: 3 },
    pitcher: { x: 50, y: 66, n: 1 },
    catcher: { x: 50, y: 91, n: 2 }
};

export const FieldTab: React.FC<FieldTabProps> = ({ game, pro }) => {
    const { t } = useTranslation();
    const defense = pro?.defense ?? null;
    const fieldingSide: Side = defense?.teamId === game.home.id ? 'home' : defense?.teamId === game.away.id ? 'away' : game.inning?.isTop ? 'home' : 'away';
    const [side, setSide] = useState<Side>(fieldingSide);
    const name = (id: number) => pro?.players?.[String(id)]?.name ?? null;

    if (!pro) return <ProNote tone="pending">{t('pro.vivo.field.loading')}</ProNote>;
    const box = pro.box[side];
    const used = game.box[side].pitchers;
    const team = game[fieldingSide];

    return (
        <div className="space-y-4">
            {defense ? (
                <ProSection title={t('pro.vivo.field.title', { team: team.abbrev })} bodyClassName="p-3">
                    <div className="relative mx-auto aspect-[1/0.92] w-full max-w-[380px]">
                        <svg viewBox="0 0 100 92" className="absolute inset-0 h-full w-full" aria-hidden="true">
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
                                    <Enter
                                        as="li"
                                        key={spot}
                                        index={index}
                                        className="absolute flex max-w-[31%] -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full bg-surface py-0.5 pl-0.5 pr-2 text-[11px] font-extrabold shadow-card ring-1 ring-line/10"
                                        style={{ left: `${place.x}%`, top: `${place.y}%` }}
                                    >
                                        <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px]" style={{ backgroundColor: team.color, color: teamInk(team.color) }}>
                                            {place.n}
                                        </span>
                                        <span className="truncate">
                                            <span className="sr-only">{t(`pro.vivo.field.pos.${spot}`)}: </span>
                                            {shortName(person.name)}
                                        </span>
                                    </Enter>
                                );
                            })}
                        </ul>
                    </div>
                </ProSection>
            ) : (
                <ProNote tone="neutral">{t('pro.vivo.field.noDefense')}</ProNote>
            )}

            <ProSegmented
                value={side}
                onChange={setSide}
                label={t('pro.vivo.field.teamPick')}
                idPrefix="pro-field"
                track="surface"
                options={(['away', 'home'] as const).map((value) => ({ value, label: game[value].abbrev, ariaLabel: game[value].name }))}
            />
            <div {...segmentedPanelProps('pro-field', side)} className="space-y-4">
                <ProSection title={t('pro.vivo.field.bullpen')} aside={t('pro.vivo.field.available', { count: box.bullpen.length })} bodyClassName="p-2">
                    <ul>
                        {box.bullpen.map((arm) => (
                            <li key={arm.id} className="flex min-h-11 items-center gap-3 rounded-xl px-2.5 py-1.5">
                                <span className="min-w-0 flex-1 leading-tight">
                                    <span className="block truncate text-sm font-extrabold">{name(arm.id) ?? `#${arm.number ?? '—'}`}</span>
                                    <span className="block text-xs text-muted">{[arm.number ? `#${arm.number}` : null, arm.throws ? t(`pro.vivo.hand.throws.${arm.throws}`, { defaultValue: arm.throws }) : null].filter(Boolean).join(' · ')}</span>
                                </span>
                                <span className="text-right text-xs leading-tight tabular-nums">
                                    <b className="block font-condensed text-base">{arm.season.era ?? '—'}</b>
                                    <span className="text-muted">{t('pro.vivo.field.eraIp', { ip: arm.season.ip ?? '—' })}</span>
                                </span>
                            </li>
                        ))}
                        {used.map((arm) => (
                            <li key={arm.id} className="flex min-h-11 items-center gap-3 rounded-xl px-2.5 py-1.5 opacity-60">
                                <span className="min-w-0 flex-1 leading-tight">
                                    <span className="block truncate text-sm font-bold">{name(arm.id) ?? arm.name}</span>
                                    <span className="block text-xs text-muted">{t('pro.vivo.field.used')}</span>
                                </span>
                                <span className="text-right text-xs tabular-nums text-muted">{arm.np !== null ? t('pro.vivo.field.pitchesToday', { count: arm.np }) : arm.ip}</span>
                            </li>
                        ))}
                    </ul>
                    {!box.bullpen.length && <p className="px-2.5 py-2 text-xs text-muted">{t('pro.vivo.field.noBullpen')}</p>}
                </ProSection>

                <ProSection title={t('pro.vivo.field.bench')} aside={t('pro.vivo.field.benchCount', { count: box.bench.length })} bodyClassName="p-2">
                    {box.bench.length ? (
                        <ul>
                            {box.bench.map((player) => (
                                <li key={player.id} className="flex min-h-11 items-center gap-3 rounded-xl px-2.5 py-1.5">
                                    <span className="min-w-0 flex-1 leading-tight">
                                        <span className="block truncate text-sm font-extrabold">{name(player.id) ?? `#${player.number ?? '—'}`}</span>
                                        <span className="block text-xs text-muted">
                                            {[player.pos, player.bats ? t(`pro.vivo.hand.bats.${player.bats}`, { defaultValue: player.bats }) : null].filter(Boolean).join(' · ')}
                                        </span>
                                    </span>
                                    <span className="text-right text-xs leading-tight tabular-nums">
                                        <b className="block font-condensed text-base">{player.season.ops ?? '—'}</b>
                                        <span className="text-muted">{player.season.ab ? t('pro.vivo.field.opsAb', { count: player.season.ab }) : 'OPS'}</span>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="px-2.5 py-2 text-xs text-muted">{t('pro.vivo.field.noBench')}</p>
                    )}
                </ProSection>
                <p className="text-xs text-muted">{t('pro.vivo.field.note')}</p>
            </div>
        </div>
    );
};
