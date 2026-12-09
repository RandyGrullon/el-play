import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Link2, Share2 } from 'lucide-react';
import type { GameDetail } from '../../../../types';
import type { GamePro, WinProb } from '../../../../lib/pro/juego';
import { formatShortDate } from '../../../../lib/format';
import { showToast } from '../../../../lib/toast';
import { sideOfTeam } from '../../../../lib/pro/previa-final';
import { PlayerPhoto } from '../../../ui/PlayerPhoto';
import { TeamLogo } from '../../../ui/TeamLogo';
import { ProBadge } from '../../ProBadge';
import { GradientCard, ModuleHeader, ProButton, shortName, teamInk, useSvgId, withAlpha } from '../../kit';
import { deepTone } from '../previa/shared';
import { performerOf } from './Figures';
import { canvasToPng, renderSharePro, type SharePro } from './shareImage';

// Compartir: vista previa de la imagen PRO (R-H-E, decisiones, dos figuras, serie y probabilidad) y tres botones:
// compartir la imagen, copiar el enlace y guardarla. Si el teléfono no comparte archivos, se descarga.

interface ShareBlockProps {
    game: GameDetail;
    pro?: GamePro;
    winProb?: WinProb;
    /** «Serie LIC 1-0» (null si no hay) */
    series: string | null;
    /** Compartir de siempre (por si la imagen PRO no se puede crear) */
    onShare: () => void;
}

export const ShareBlock: React.FC<ShareBlockProps> = ({ game, pro, winProb, series, onShare }) => {
    const { t, i18n } = useTranslation();
    const [busy, setBusy] = useState(false);
    const clipTop = useSvgId('share-top');
    const clipBottom = useSvgId('share-bottom');
    const lang = i18n.language;
    const venue = (pro?.game.venue.name ?? game.venue).replace(/^Estadio\s+/i, '').split(' ')[0];
    const meta = [t('pro.final.share.final'), game.date ? formatShortDate(game.date, lang) : null, venue].filter(Boolean).join(' · ').toUpperCase();
    const { winner, loser, save } = game.decisions;
    // Siglas en el idioma activo, las mismas de la franja de Figuras: G / P / SV (W / L / SV)
    const decisions: SharePro['decisions'] = [
        winner ? { kind: 'win' as const, tag: t('summary.win'), text: `${shortName(winner.name).replace(/^\S+\s/, '')} (${winner.wins ?? 0}-${winner.losses ?? 0}${winner.era ? `, ${winner.era}` : ''})` } : null,
        loser ? { kind: 'loss' as const, tag: t('summary.loss'), text: `${shortName(loser.name).replace(/^\S+\s/, '')} (${loser.wins ?? 0}-${loser.losses ?? 0}${loser.era ? `, ${loser.era}` : ''})` } : null,
        save ? { kind: 'save' as const, tag: 'SV', text: shortName(save.name).replace(/^\S+\s/, '') } : null
    ].filter((item): item is SharePro['decisions'][number] => item !== null);
    const figures = (pro?.topPerformers ?? []).slice(0, 2).map((item) => {
        const side = sideOfTeam(game, item.teamId) ?? 'away';
        const performer = performerOf(game, item.id, item.teamId, item.type === 'hitter' ? 'hitter' : 'pitcher');
        const stat = performer ? (performer.kind === 'pitcher' ? `${performer.k} K` : performer.hr ? (performer.hr > 1 ? `${performer.hr} HR` : 'HR') : `${performer.h}-${performer.ab}`) : '';
        return { id: item.id, teamId: game[side].id, name: shortName(item.name), line: [stat, item.gameScore !== null ? `GS ${item.gameScore}` : null].filter(Boolean).join(' · '), color: game[side].color, gs: item.gameScore, stat, side };
    });
    const points = (winProb?.plays ?? []).map((play) => 100 - play.home);
    const url = game.gamePk ? new URL(`/juego/${game.gamePk}`, window.location.origin).toString() : window.location.href;
    const fileName = `el-play-pro-${game.away.abbrev}-${game.home.abbrev}`.toLowerCase();

    const data: SharePro = {
        away: { id: game.away.id, abbrev: game.away.abbrev, name: game.away.name, logo: game.away.logo, color: game.away.color, runs: game.away.runs, hits: game.away.hits, errors: game.away.errors, winner: game.away.isWinner },
        home: { id: game.home.id, abbrev: game.home.abbrev, name: game.home.name, logo: game.home.logo, color: game.home.color, runs: game.home.runs, hits: game.home.hits, errors: game.home.errors, winner: game.home.isWinner },
        meta,
        series,
        decisions,
        figures: figures.map(({ id, teamId, name, line, color }) => ({ id, teamId, name, line, color })),
        winProb: points,
        site: window.location.host || 'el-play.vercel.app',
        labels: { hits: t('lineScore.hits'), errors: t('lineScore.errors') }
    };

    const makeFile = async () => {
        setBusy(true);
        try {
            return await canvasToPng(await renderSharePro(data), `${fileName}.png`);
        } catch {
            return null;
        } finally {
            setBusy(false);
        }
    };
    const save_ = (file: File) => {
        const link = document.createElement('a');
        const href = URL.createObjectURL(file);
        link.href = href;
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(href), 2000);
    };
    const shareImage = async () => {
        const file = await makeFile();
        if (!file) return onShare();
        if (navigator.canShare?.({ files: [file] })) {
            try {
                await navigator.share({ files: [file], title: 'El Play', text: `${game.away.name} ${game.away.runs} - ${game.home.runs} ${game.home.name} · El Play\n${url}` });
                return;
            } catch (error) {
                if ((error as Error).name === 'AbortError') return;
            }
        }
        save_(file);
        showToast(t('pro.final.share.saved'));
    };
    const download = async () => {
        const file = await makeFile();
        if (!file) return onShare();
        save_(file);
        showToast(t('pro.final.share.saved'));
    };
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
            showToast(t('pro.final.share.copied'));
        } catch {
            showToast(t('pro.final.share.copyFailed'));
        }
    };

    const half = (side: 'away' | 'home') => {
        const team = game[side];
        const ink = teamInk(team.color);
        const right = side === 'home';
        return (
            <div className={`flex min-w-0 flex-col gap-1 p-3 ${right ? 'items-end' : 'items-start'}`} style={{ background: team.color, color: ink }}>
                <span className={`flex items-center gap-1.5 ${right ? 'flex-row-reverse' : ''}`}>
                    <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-white">
                        <TeamLogo team={team} size={18} />
                    </span>
                    <span className="text-sm font-extrabold">{team.abbrev}</span>
                </span>
                <span className={`flex items-end gap-2 ${right ? 'flex-row-reverse' : ''}`}>
                    <span className={`font-condensed text-[54px] font-extrabold leading-[0.85] tabular-nums ${team.isWinner ? '' : 'opacity-80'}`}>{team.runs}</span>
                    <span className="pb-0.5 font-condensed text-[15px] font-bold tabular-nums">{`${team.hits} ${t('lineScore.hits')} · ${team.errors} ${t('lineScore.errors')}`}</span>
                </span>
            </div>
        );
    };

    // Mini gráfica de probabilidad para la vista previa (visitante arriba)
    const path = points.length > 1 ? points.map((value, index) => `${index ? 'L' : 'M'}${((index / (points.length - 1)) * 300).toFixed(1)} ${(64 - (value / 100) * 64).toFixed(1)}`).join(' ') : '';

    return (
        <section aria-labelledby="pro-final-share" className="rounded-card bg-surface p-4 shadow-card ring-1 ring-inset ring-line/[0.06]">
            <ModuleHeader id="pro-final-share" title={t('pro.final.share.title')} aside={t('pro.final.share.aside')} className="mb-3.5" />
            <GradientCard surface="bg" innerClassName="overflow-hidden" role="img" aria-label={t('pro.final.share.previewAria', { away: game.away.name, awayRuns: game.away.runs, home: game.home.name, homeRuns: game.home.runs })}>
                <div className="grid grid-cols-2" aria-hidden="true">
                    {half('away')}
                    {half('home')}
                </div>
                <div className="flex flex-col gap-2.5 p-3" aria-hidden="true">
                    <div className="flex justify-between gap-2 text-[11px] font-bold text-muted">
                        <span className="min-w-0 break-words">{meta}</span>
                        {series && <span className="shrink-0">{series}</span>}
                    </div>
                    {decisions.length > 0 && (
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-bold">
                            {decisions.map((decision) => (
                                <span key={decision.kind}>
                                    <span style={{ color: decision.kind === 'win' ? deepTone('pro-up') : decision.kind === 'loss' ? deepTone('pro-down') : undefined }}>{decision.tag}</span> {decision.text}
                                </span>
                            ))}
                        </div>
                    )}
                    {figures.length > 0 && (
                        <div className="grid grid-cols-2 gap-2">
                            {figures.map((figure) => (
                                <div key={figure.id} className="flex min-w-0 items-center gap-2 rounded-[14px] bg-raised p-2">
                                    <PlayerPhoto personId={figure.id} name={figure.name} size={34} background={withAlpha(figure.color, 0.2)} team={game[figure.side]} />
                                    <div className="min-w-0">
                                        <p className="break-words text-xs font-extrabold leading-tight">{figure.name}</p>
                                        <p className="text-[11px] text-muted">
                                            {figure.stat}
                                            {figure.gs !== null && <strong className="text-accent-ink">{` · GS ${figure.gs}`}</strong>}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                    {path && (
                        <svg viewBox="0 0 300 64" preserveAspectRatio="none" className="block h-16 w-full">
                            <defs>
                                <clipPath id={clipTop}>
                                    <rect x={0} y={0} width={300} height={32} />
                                </clipPath>
                                <clipPath id={clipBottom}>
                                    <rect x={0} y={32} width={300} height={32} />
                                </clipPath>
                            </defs>
                            <path d={`${path} L300 32 L0 32 Z`} fill={withAlpha(game.away.color, 0.75)} clipPath={`url(#${clipTop})`} />
                            <path d={`${path} L300 32 L0 32 Z`} fill={withAlpha(game.home.color, 0.75)} clipPath={`url(#${clipBottom})`} />
                            <path d={path} fill="none" className="stroke-ink" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                        </svg>
                    )}
                    <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                            <span className="text-[13px] font-black tracking-[-0.3px]">El Play</span>
                            <ProBadge />
                        </span>
                        <span className="text-[11px] font-semibold text-muted">{window.location.host || 'el-play.vercel.app'}</span>
                    </div>
                </div>
            </GradientCard>
            <ProButton variant="gradient" size="lg" block className="mt-3" icon={<Share2 className="h-4 w-4" aria-hidden="true" />} onClick={shareImage} disabled={busy}>
                {t('pro.final.share.image')}
            </ProButton>
            <div className="mt-2 grid grid-cols-2 gap-2">
                <ProButton block icon={<Link2 className="h-4 w-4" aria-hidden="true" />} onClick={copy}>
                    {t('pro.final.share.copy')}
                </ProButton>
                <ProButton block icon={<Download className="h-4 w-4" aria-hidden="true" />} onClick={download} disabled={busy}>
                    {t('pro.final.share.save')}
                </ProButton>
            </div>
        </section>
    );
};
