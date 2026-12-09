import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImageDown } from 'lucide-react';
import { numOf } from '../../../lib/advanced';
import { showToast } from '../../../lib/toast';
import type { PlayerDetail, PlayerRow, StatContext } from '../../../lib/stats';
import type { LeagueAverages, PlayerPro } from '../../../types/pro-liga';
import { GradientCard, ProButton, initials, teamInk } from '../kit';
import { ProBadge } from '../ProBadge';
import { percentileRowsOf } from './model';
import { rate } from './format';
import { shareFichaImage } from './shareFichaImage';

interface ShareArgs {
    player?: PlayerDetail;
    pro?: PlayerPro;
    pool: PlayerRow[];
    ctx: StatContext | null;
    averages: LeagueAverages | null;
    seasonText: string;
    color: string;
    league: string;
}

/** Arma y comparte la imagen de la ficha PRO (la usan el botón de la cabecera y la tarjeta del final) */
export const useFichaShare = ({ player, pro, pool, ctx, averages, seasonText, color, league }: ShareArgs) => {
    const { t } = useTranslation();
    const [busy, setBusy] = useState(false);
    const share = async () => {
        if (!player || busy) return;
        setBusy(true);
        try {
            const pitcher = player.role === 'P';
            const { rows } = percentileRowsOf(player, pool, ctx, averages);
            const splits = pro?.splits;
            const pair = (key: string, left?: { ops?: string | null } | null, right?: { ops?: string | null } | null) =>
                left && right && numOf(left.ops) !== null && numOf(right.ops) !== null
                    ? { label: t(`pro.ficha.situations.${key}.${pitcher && key === 'hand' ? 'titleP' : 'title'}`), left: `${t(`pro.ficha.share.${key}Left`)} ${rate(numOf(left.ops))}`, right: `${t(`pro.ficha.share.${key}Right`)} ${rate(numOf(right.ops))}` }
                    : null;
            const situations = [pair('hand', splits?.vl, splits?.vr), pair('home', splits?.h, splits?.a), pair('dayNight', splits?.d, splits?.n)].filter((item): item is NonNullable<typeof item> => item !== null);
            const main = pitcher ? { value: player.pitching?.era ?? '—', label: t('pro.estadisticas.cols.era.short') } : { value: player.hitting?.ops ?? '—', label: 'OPS' };
            const result = await shareFichaImage({
                id: player.id,
                name: player.name,
                teamId: player.team?.id ?? null,
                color,
                line: [player.number ? `#${player.number}` : null, player.pos, player.team?.name].filter(Boolean).join(' · '),
                season: `${league} · ${seasonText}`,
                main,
                percentilesTitle: t('pro.ficha.percentiles.title'),
                percentiles: rows.map((row) => ({ label: t(`pro.estadisticas.cols.${row.key}.short`), value: row.value, pct: row.standing.pct })),
                situationsTitle: t(pitcher ? 'pro.ficha.share.situationsP' : 'pro.ficha.share.situationsB'),
                situations,
                fantasy: player.g ? { label: t('pro.ficha.fantasy.title', { season: seasonText }), value: String(player.pts), sub: t('pro.ficha.share.ppg', { ppg: player.ppg }) } : null,
                footer: t('pro.ficha.share.footer'),
                text: t('pro.ficha.share.text', { name: player.name, season: seasonText, value: `${main.value} ${main.label}` })
            });
            if (result === 'downloaded') showToast(t('pro.estadisticas.compare.downloaded'));
        } catch {
            showToast(t('pro.estadisticas.compare.shareError'));
        } finally {
            setBusy(false);
        }
    };
    return { share, busy };
};

// Tarjeta del final de la ficha: «Comparte su ficha» con la imagen PRO (percentiles, situaciones y fantasy)
export const ShareFicha: React.FC<{ player: PlayerDetail; color: string; onShare: () => void; busy: boolean }> = ({ player, color, onShare, busy }) => {
    const { t } = useTranslation();
    return (
        <GradientCard aria-label={t('pro.ficha.share.title')} innerClassName="p-4">
            <div className="flex items-center gap-3">
                <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl text-[15px] font-black" style={{ background: color, color: teamInk(color) }} aria-hidden="true">
                    {initials(player.name)}
                </span>
                <div className="min-w-0">
                    <p className="flex items-center gap-2 text-[17px] font-extrabold">
                        {t('pro.ficha.share.title')} <ProBadge />
                    </p>
                    <p className="text-[13px] text-muted">{t('pro.ficha.share.sub')}</p>
                </div>
            </div>
            <ProButton className="mt-3" variant="solid" size="lg" block onClick={onShare} disabled={busy} icon={<ImageDown className="h-4 w-4" />}>
                {t('pro.ficha.share.button')}
            </ProButton>
        </GradientCard>
    );
};
