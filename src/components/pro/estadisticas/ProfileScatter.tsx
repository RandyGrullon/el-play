import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import type { StatsTeam } from '../../../lib/stats';
import { numOf } from '../../../lib/advanced';
import type { Role } from '../../../lib/pro/estadisticas';
import type { ProPlayerRow } from '../../../types/pro-liga';
import { ChipButton, ProSection, ScatterChart, niceDomain, niceTicks, type ScatterPoint } from '../kit';
import { PlayerPhoto } from '../../ui/PlayerPhoto';

interface ProfileScatterProps {
    role: Role;
    pool: ProPlayerRow[];
    teams: Record<string, StatsTeam>;
    names: Map<number, string>;
    /** Equipo filtrado: los demás quedan tenues */
    teamId: number | null;
    /** El de la búsqueda: queda elegido y late */
    match: ProPlayerRow | null;
    season: string;
    averages: { obp: string | null; slg: string | null; pitchingKPct: number | null; pitchingBbPct: number | null } | null;
    onOpen: (row: ProPlayerRow) => void;
}

// Perfil de los calificados en dos ejes: OBP contra SLG (bateo) o BB% contra K% (pitcheo). Las líneas son el promedio
// de la liga y forman los cuadrantes («Élite», «Solo poder»). Tocar un punto lo elige; la lista «Cerca» y el buscador
// sirven de vía con teclado.
export const ProfileScatter: React.FC<ProfileScatterProps> = ({ role, pool, teams, names, teamId, match, season, averages, onOpen }) => {
    const { t } = useTranslation();
    const [selected, setSelected] = useState<number | null>(match?.id ?? null);
    useEffect(() => {
        if (match) setSelected(match.id);
    }, [match]);
    useEffect(() => setSelected((now) => (match ? match.id : pool.some((row) => row.id === now) ? now : null)), [role]); // eslint-disable-line react-hooks/exhaustive-deps

    const batting = role === 'B';
    const pointOf = (row: ProPlayerRow) => {
        if (batting) {
            const x = numOf(row.hitting?.obp);
            const y = numOf(row.hitting?.slg);
            return x === null || y === null ? null : { x, y };
        }
        const p = row.pitching;
        if (!p?.bf) return null;
        return { x: (100 * p.bb) / p.bf, y: (100 * p.k) / p.bf };
    };

    const items = useMemo(
        () =>
            pool.flatMap((row) => {
                const point = pointOf(row);
                return point ? [{ row, ...point }] : [];
            }),
        [pool, role] // eslint-disable-line react-hooks/exhaustive-deps
    );
    if (items.length < 3) return null;

    const refX = batting ? numOf(averages?.obp) : averages?.pitchingBbPct ?? null;
    const refY = batting ? numOf(averages?.slg) : averages?.pitchingKPct ?? null;
    const xs = items.map((item) => item.x).concat(refX !== null ? [refX] : []);
    const ys = items.map((item) => item.y).concat(refY !== null ? [refY] : []);
    const xDomain = niceDomain(Math.min(...xs), Math.max(...xs), 3);
    const yDomain = niceDomain(Math.min(...ys), Math.max(...ys), 4);
    const formatAxis = (value: number) => (batting ? value.toFixed(3).replace(/^0(?=\.)/, '') : `${Math.round(value)}%`);
    const formatValue = (value: number) => (batting ? value.toFixed(3).replace(/^0(?=\.)/, '') : `${value.toFixed(1)}%`);
    const xKey = batting ? 'obp' : 'bbPct';
    const yKey = batting ? 'slg' : 'kPct';

    const chosen = items.find((item) => item.row.id === selected) ?? null;
    const points: ScatterPoint[] = items.map((item) => {
        const team = item.row.teamId ? teams[item.row.teamId] : undefined;
        return {
            id: String(item.row.id),
            x: item.x,
            y: item.y,
            color: team?.color || '#64748b',
            name: `${item.row.name}, ${team?.abbrev ?? ''}: ${t(`pro.estadisticas.cols.${xKey}.short`)} ${formatValue(item.x)}, ${t(`pro.estadisticas.cols.${yKey}.short`)} ${formatValue(item.y)}`,
            label: item.row.id === selected ? names.get(item.row.id) : undefined,
            r: item.row.id === selected ? 6 : 5,
            muted: teamId !== null && item.row.teamId !== teamId
        };
    });
    // Vecinos del elegido (a menos del 3,5 % del ancho de la gráfica): se ofrecen como botones «Cerca»
    const near = chosen
        ? items
              .filter((item) => item !== chosen && (teamId === null || item.row.teamId === teamId))
              .map((item) => ({ item, d: Math.hypot((item.x - chosen.x) / (xDomain[1] - xDomain[0]), (item.y - chosen.y) / (yDomain[1] - yDomain[0])) }))
              .filter(({ d }) => d < 0.045)
              .sort((a, b) => a.d - b.d)
              .slice(0, 4)
              .map(({ item }) => item.row)
        : [];
    const chosenTeam = chosen?.row.teamId ? teams[chosen.row.teamId] : undefined;
    const legendTeams = Object.values(teams).sort((a, b) => a.abbrev.localeCompare(b.abbrev));
    const countText = t(batting ? 'pro.estadisticas.scatter.countB' : 'pro.estadisticas.scatter.countP', { count: items.length });
    const teamText = teamId !== null && teams[teamId] ? t('pro.estadisticas.scatter.teamHighlight', { team: teams[teamId].abbrev }) : null;

    return (
        <ProSection className="px-4" title={t(batting ? 'pro.estadisticas.scatter.eyebrowB' : 'pro.estadisticas.scatter.eyebrowP', { season })}>
            <h3 className="text-[17px] font-extrabold leading-tight">{t(batting ? 'pro.estadisticas.scatter.titleB' : 'pro.estadisticas.scatter.titleP')}</h3>
            <p className="mt-0.5 text-[12px] text-muted">{[countText, teamText, t('pro.estadisticas.scatter.lines')].filter(Boolean).join(' · ')}</p>
            <p className="mt-3 text-[11px] font-bold text-muted">{t(batting ? 'pro.estadisticas.scatter.yB' : 'pro.estadisticas.scatter.yP')}</p>
            <ScatterChart
                className="mt-1"
                points={points}
                label={t('pro.estadisticas.scatter.aria', { x: t(batting ? 'pro.estadisticas.scatter.xB' : 'pro.estadisticas.scatter.xP'), y: t(batting ? 'pro.estadisticas.scatter.yB' : 'pro.estadisticas.scatter.yP') })}
                xDomain={xDomain}
                yDomain={yDomain}
                xTicks={niceTicks(xDomain[0], xDomain[1], 3)}
                yTicks={niceTicks(yDomain[0], yDomain[1], 4)}
                formatX={formatAxis}
                formatY={formatAxis}
                // El rótulo de la línea vertical va arriba: si cae a la derecha taparía el del cuadrante y se lee abajo
                refX={refX !== null ? { value: refX, label: (refX - xDomain[0]) / (xDomain[1] - xDomain[0]) < 0.6 ? t('pro.estadisticas.scatter.league', { value: formatValue(refX) }) : undefined } : undefined}
                refY={refY !== null ? { value: refY, label: t('pro.estadisticas.scatter.league', { value: formatValue(refY) }) } : undefined}
                // Sin los promedios de la liga no hay cuadrantes (quedarían en un centro inventado)
                quadrants={
                    refX === null || refY === null
                        ? undefined
                        : batting
                          ? { tl: t('pro.estadisticas.scatter.q.power'), tr: t('pro.estadisticas.scatter.q.elite'), bl: t('pro.estadisticas.scatter.q.below'), br: t('pro.estadisticas.scatter.q.onBase') }
                          : { tl: t('pro.estadisticas.scatter.q.elite'), tr: t('pro.estadisticas.scatter.q.strikeouts'), bl: t('pro.estadisticas.scatter.q.control'), br: t('pro.estadisticas.scatter.q.trouble') }
                }
                highlightQuadrant={refX === null || refY === null ? undefined : batting ? 'tr' : 'tl'}
                selectedId={selected !== null ? String(selected) : null}
                onSelect={(id) => setSelected(Number(id))}
            />
            <p className="mt-1 text-right text-[11px] font-bold text-muted">{t(batting ? 'pro.estadisticas.scatter.xB' : 'pro.estadisticas.scatter.xP')} →</p>
            {refX !== null && refY !== null && (
                <p className="mt-1 text-[11px] text-muted">
                    {t('pro.estadisticas.scatter.averages', { x: t(`pro.estadisticas.cols.${xKey}.short`), xv: formatValue(refX), y: t(`pro.estadisticas.cols.${yKey}.short`), yv: formatValue(refY) })}
                </p>
            )}

            <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1" aria-label={t('pro.estadisticas.scatter.legend')}>
                {legendTeams.map((team) => (
                    <li key={team.id} className={`flex items-center gap-1.5 text-[11px] font-bold ${teamId !== null && team.id !== teamId ? 'opacity-40' : ''}`}>
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: team.color }} aria-hidden="true" />
                        {team.abbrev}
                    </li>
                ))}
            </ul>

            {chosen ? (
                <button type="button" onClick={() => onOpen(chosen.row)} className="mt-3 flex w-full items-center gap-3 rounded-2xl bg-raised px-3 py-2.5 text-left" aria-label={t('statsPage.viewPlayer', { name: chosen.row.name })}>
                    <PlayerPhoto personId={chosen.row.id} name={chosen.row.name} size={44} team={chosenTeam ? { id: chosenTeam.id, logo: chosenTeam.logo, color: chosenTeam.color } : null} />
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-extrabold">{chosen.row.name}</span>
                        <span className="block truncate text-[12px] text-muted">{[chosenTeam?.abbrev, chosen.row.pos].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className="shrink-0 text-right text-[12px] font-extrabold leading-4 tabular-nums">
                        <span className="block">
                            {t(`pro.estadisticas.cols.${xKey}.short`)} {formatValue(chosen.x)}
                        </span>
                        <span className="block">
                            {t(`pro.estadisticas.cols.${yKey}.short`)} {formatValue(chosen.y)}
                        </span>
                    </span>
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[image:var(--pro-gradient)] text-white" aria-hidden="true">
                        <ChevronRight className="h-5 w-5" />
                    </span>
                </button>
            ) : null}

            {near.length > 0 && (
                <div className="mt-3">
                    <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-[1px] text-muted">{t('pro.estadisticas.scatter.near')}</p>
                    <div className="flex flex-wrap gap-2">
                        {near.map((row) => (
                            <ChipButton key={row.id} active={false} onClick={() => setSelected(row.id)} ariaLabel={t('pro.estadisticas.scatter.nearAria', { name: row.name })}>
                                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: (row.teamId && teams[row.teamId]?.color) || '#64748b' }} aria-hidden="true" />
                                {names.get(row.id) ?? row.name}
                            </ChipButton>
                        ))}
                    </div>
                </div>
            )}
            <p className="mt-3 text-[12px] text-muted">{chosen ? (match && chosen.row.id === match.id ? `${t('pro.estadisticas.scatter.bySearch')} ` : '') + t('pro.estadisticas.scatter.hintChosen') : t('pro.estadisticas.scatter.hint')}</p>
        </ProSection>
    );
};
