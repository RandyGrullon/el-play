import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Crown, Download, Share2 } from 'lucide-react';
import { BottomSheet } from '../../ui/BottomSheet';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { LogoMark } from '../../brand/Logo';
import { ProButton, shortName } from '../kit';
import { showToast } from '../../../lib/toast';
import { canvasToBlob, renderFantasyCard, type ShareCardData } from './shareImage';

export const SHARE_SITE = 'elplay.grullonb.com';

interface ShareFantasyProps {
    data: ShareCardData;
    /** Equipo de cada foto (logo y color) para la vista previa */
    teams: Record<string, { id: number; logo: string; color: string }>;
    fileName: string;
    onClose: () => void;
}

// Compartir el equipo como imagen de 1080 × 1350: la vista previa es la misma tarjeta en pequeño.
export const ShareFantasy: React.FC<ShareFantasyProps> = ({ data, teams, fileName, onClose }) => {
    const { t } = useTranslation();
    const [busy, setBusy] = useState<'share' | 'save' | null>(null);

    const build = async () => new File([await canvasToBlob(await renderFantasyCard(data))], fileName, { type: 'image/png' });
    const save = async (file?: File) => {
        const blob = file ?? (await build());
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
    };
    const share = async () => {
        setBusy('share');
        try {
            const file = await build();
            const payload = { files: [file], title: 'El Play Fantasy', text: `${data.title} · ${data.total} ${data.unit}` };
            if (navigator.canShare?.(payload)) await navigator.share(payload);
            else {
                await save(file);
                showToast(t('pro.fantasy.share.saved'));
            }
        } catch (error) {
            if ((error as Error)?.name !== 'AbortError') showToast(t('pro.fantasy.share.failed'));
        } finally {
            setBusy(null);
        }
    };
    const download = async () => {
        setBusy('save');
        try {
            await save();
            showToast(t('pro.fantasy.share.saved'));
        } catch {
            showToast(t('pro.fantasy.share.failed'));
        } finally {
            setBusy(null);
        }
    };

    return (
        <BottomSheet open onClose={onClose} title={t('pro.fantasy.share.title')}>
            <div className="flex flex-col gap-4 pb-6">
                <p className="-mt-1 text-xs font-semibold text-muted">{t('pro.fantasy.share.size')}</p>
                <figure className="m-0 mx-auto w-full max-w-[300px]">
                    <div
                        role="img"
                        aria-label={t('pro.fantasy.share.preview', { title: data.subtitle, total: data.total, players: data.slots.map((slot) => `${slot.name} ${slot.points ?? '—'}`).join(', ') })}
                        className="relative flex aspect-[4/5] w-full flex-col justify-between overflow-hidden rounded-[22px] bg-[image:var(--pro-gradient)] p-3.5 text-white shadow-float"
                    >
                        <div className="flex items-center justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-2">
                                <LogoMark size={26} />
                                <span className="flex min-w-0 flex-col">
                                    <span className="truncate text-[13px] font-black tracking-[-0.3px]">{data.title}</span>
                                    <span className="truncate text-[10px] font-semibold opacity-85">{data.subtitle}</span>
                                </span>
                            </span>
                            <span className="shrink-0 rounded-full border-2 border-white px-2 py-0.5 text-[9px] font-extrabold">{data.league}</span>
                        </div>
                        <ul className="grid grid-cols-3 gap-x-1 gap-y-2.5">
                            {data.slots.map((slot) => {
                                const team = teams[slot.teamId];
                                return (
                                    <li key={slot.id} className="flex min-w-0 flex-col items-center gap-0.5">
                                        <span className="relative">
                                            {slot.captain && <Crown className="absolute -top-3 left-1/2 h-3.5 w-3.5 -translate-x-1/2 text-[#f2b84b]" aria-hidden="true" />}
                                            <span className="block rounded-full bg-white p-[2px]">
                                                <PlayerPhoto personId={slot.id} name={slot.name} size={48} team={team ?? null} background="rgba(255,255,255,0.2)" />
                                            </span>
                                        </span>
                                        <span className="max-w-full truncate text-[9px] font-extrabold">{shortName(slot.name)}</span>
                                        <span className="font-condensed text-[15px] font-extrabold leading-none tabular-nums">{slot.points === null ? '—' : String(slot.points).replace('-', '−')}</span>
                                    </li>
                                );
                            })}
                        </ul>
                        <div className="flex items-end justify-between gap-2">
                            <span className="flex min-w-0 flex-col">
                                <span className="flex items-baseline gap-1">
                                    <span className="font-condensed text-[52px] font-extrabold leading-[0.9] tabular-nums">{data.total}</span>
                                    <span className="text-sm font-extrabold">{data.unit}</span>
                                </span>
                                <span className="truncate text-[9px] font-semibold opacity-90">{data.split}</span>
                            </span>
                            <span className="flex shrink-0 flex-col items-end text-right">
                                {data.rank && <span className="text-[10px] font-extrabold">{data.rank}</span>}
                                <span className="text-[9px] font-bold opacity-90">{data.site}</span>
                            </span>
                        </div>
                    </div>
                    <figcaption className="mt-2 text-center text-xs text-muted">{t('pro.fantasy.share.caption')}</figcaption>
                </figure>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <ProButton variant="gradient" size="lg" block icon={<Share2 className="h-4 w-4" aria-hidden="true" />} onClick={share} disabled={busy !== null}>
                        {busy === 'share' ? t('pro.fantasy.share.making') : t('pro.fantasy.share.share')}
                    </ProButton>
                    <ProButton size="lg" icon={<Download className="h-4 w-4" aria-hidden="true" />} onClick={download} disabled={busy !== null}>
                        {t('pro.fantasy.share.save')}
                    </ProButton>
                </div>
            </div>
        </BottomSheet>
    );
};
