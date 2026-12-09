// Compartir el equipo del Fantasy PRO como imagen de 1080 × 1350 (lo que dibuja el <canvas> de la web en
// pro/fantasy/shareImage.ts): las 6 fotos con la corona del capitán, los puntos de cada uno, el total del día, el
// desglose y el puesto en la tabla, sobre el degradado de la marca con un velo oscuro abajo. Aquí la tarjeta se hace con
// vistas y se captura (react-native-view-shot) para mandarla con la lista de apps del teléfono o guardarla en las fotos.
// En la web de la app no hay archivo: se comparte el enlace.
import React, { useRef, useState } from 'react';
import { PixelRatio, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Crown, Download, Link2, Share2 } from 'lucide-react-native';
import type { LeagueId } from '../../../types';
import { gameStarted, playerScore, rulesOf, type DayEntry, type FantasyDay, type FantasyPlayer } from '../../../lib/fantasy';
import { formatLongDate } from '../../../lib/format';
import { showToast } from '../../../lib/toast';
import { PRO_GRADIENT, PRO_GRADIENT_DIAGONAL, radius, shadow } from '../../../theme/tokens';
import { PlayerPhoto, Sheet, Txt } from '../../ui';
import { shareLink } from '../../share/ShareSheet';
import { ProButton, shortName } from '../kit';
import { LogoMark } from '../mas/LogoMark';
import { fmtPts } from './bits';

export const SHARE_SITE = 'elplay.grullonb.com';

export interface ShareSlot {
    id: number;
    name: string;
    teamId: number;
    teamLogo: string | null;
    teamColor: string;
    /** Puntos en el equipo que cuenta (con la corona) o null si su juego no ha empezado */
    points: number | null;
    captain: boolean;
}

export interface ShareCardData {
    title: string;
    subtitle: string;
    league: string;
    slots: ShareSlot[];
    total: string;
    unit: string;
    split: string;
    rank: string | null;
    site: string;
}

interface ShareDataInput {
    day: FantasyDay;
    entry: DayEntry;
    /** El equipo que cuenta (los mismos puntos de la tabla y del resto de la pantalla) */
    counted: DayEntry;
    totals: { team: number; picks: number; total: number };
    rank: { rank: number; total: number } | null;
    league: LeagueId;
    t: TFunction;
    lang: string;
    now?: number;
}

/** El contenido de la imagen: las fotos del día elegido con sus puntos; null sin peloteros */
export const fantasyShareData = ({ day, entry, counted, totals, rank, league, t, lang, now = Date.now() }: ShareDataInput): ShareCardData | null => {
    const players = entry.lineup.map((id) => day.players.find((player) => player.id === id)).filter((player): player is FantasyPlayer => !!player);
    if (!players.length) return null;
    const captain = rulesOf(day).captain;
    // «Sábado 17 de octubre» (sin la coma del formato largo y con mayúscula), como la web
    const dayText = formatLongDate(day.date, lang).replace(/^([^\s,]+),(?= \d)/, '$1');
    return {
        title: 'El Play Fantasy',
        subtitle: t('pro.fantasy.share.subtitle', { day: dayText.charAt(0).toUpperCase() + dayText.slice(1) }),
        league: t(`leagues.${league}.name`),
        slots: players.map((player) => {
            const team = day.teams[player.teamId];
            const game = day.games.find((item) => item.gamePk === player.gamePk);
            return {
                id: player.id,
                name: player.name,
                teamId: player.teamId,
                teamLogo: team?.logo ?? null,
                teamColor: team?.color ?? '#20232c',
                points: game && gameStarted(game, now) ? (counted.lineup.includes(player.id) ? playerScore(counted, player, captain) : 0) : null,
                captain: entry.captain === player.id
            };
        }),
        total: fmtPts(totals.total),
        unit: t('pro.fantasy.pts'),
        split: t('pro.fantasy.summary.split', { team: fmtPts(totals.team), picks: fmtPts(totals.picks) }),
        rank: rank ? t('pro.fantasy.share.rank', { rank: rank.rank, total: rank.total }) : null,
        site: SHARE_SITE
    };
};

type CardHandle = React.ComponentRef<typeof View>;

const WHITE_85 = 'rgba(255,255,255,0.85)';
const WHITE_90 = 'rgba(255,255,255,0.9)';

/** La tarjeta 4:5 (la vista previa y lo que se captura): se diseña a 300 de ancho y se escala */
const FantasyCard: React.FC<{ ref?: React.Ref<CardHandle>; data: ShareCardData; width: number }> = ({ ref, data, width }) => {
    const s = (value: number) => (value * width) / 300;
    const photo = s(48);
    return (
        <View ref={ref} collapsable={false} style={{ width, height: width * 1.25, overflow: 'hidden', padding: s(14), justifyContent: 'space-between' }}>
            <LinearGradient colors={PRO_GRADIENT} {...PRO_GRADIENT_DIAGONAL} style={StyleSheet.absoluteFill} />
            {/* Velo oscuro abajo para que el total se lea siempre */}
            <LinearGradient colors={['rgba(11,12,16,0)', 'rgba(11,12,16,0.45)']} locations={[0.55, 1]} style={StyleSheet.absoluteFill} />

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: s(8) }}>
                <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: s(8) }}>
                    <LogoMark size={s(26)} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                        <Txt size={s(13)} weight="black" tone="white" numberOfLines={1} style={{ letterSpacing: -0.3 }}>
                            {data.title}
                        </Txt>
                        <Txt size={s(10)} weight="semibold" color={WHITE_85} numberOfLines={1}>
                            {data.subtitle}
                        </Txt>
                    </View>
                </View>
                <View style={{ borderRadius: radius.pill, borderWidth: Math.max(1, s(2)), borderColor: '#fff', paddingHorizontal: s(8), paddingVertical: s(2) }}>
                    <Txt size={s(9)} weight="extrabold" tone="white">
                        {data.league}
                    </Txt>
                </View>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: s(10) }}>
                {data.slots.slice(0, 6).map((slot) => (
                    <View key={slot.id} style={{ width: '33.333%', minWidth: 0, alignItems: 'center', gap: s(2), paddingHorizontal: s(2) }}>
                        <View>
                            <View style={{ borderRadius: photo, backgroundColor: '#fff', padding: s(2) }}>
                                <PlayerPhoto personId={slot.id} name={slot.name} size={photo} team={{ id: slot.teamId, logo: slot.teamLogo, color: slot.teamColor }} background="rgba(255,255,255,0.2)" />
                            </View>
                            {slot.captain && (
                                <View style={{ position: 'absolute', top: -s(12), left: 0, right: 0, alignItems: 'center' }}>
                                    <Crown size={s(14)} color="#f2b84b" fill="#f2b84b" />
                                </View>
                            )}
                        </View>
                        <Txt size={s(9)} weight="extrabold" tone="white" numberOfLines={1}>
                            {shortName(slot.name)}
                        </Txt>
                        <Txt size={s(15)} condensed tone="white" tabular style={{ lineHeight: s(16) }}>
                            {slot.points === null ? '—' : fmtPts(slot.points)}
                        </Txt>
                    </View>
                ))}
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: s(8) }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: s(4) }}>
                        <Txt size={s(52)} condensed tone="white" tabular style={{ lineHeight: s(50) }}>
                            {data.total}
                        </Txt>
                        <Txt size={s(14)} weight="extrabold" tone="white">
                            {data.unit}
                        </Txt>
                    </View>
                    <Txt size={s(9)} weight="semibold" color={WHITE_90} numberOfLines={1}>
                        {data.split}
                    </Txt>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                    {data.rank && (
                        <Txt size={s(10)} weight="extrabold" tone="white">
                            {data.rank}
                        </Txt>
                    )}
                    <Txt size={s(9)} weight="bold" color={WHITE_90}>
                        {data.site}
                    </Txt>
                </View>
            </View>
        </View>
    );
};

interface ShareFantasyProps {
    open: boolean;
    data: ShareCardData;
    /** Nombre del archivo, sin la extensión */
    fileName: string;
    onClose: () => void;
}

// La hoja de compartir: la vista previa es la misma tarjeta en pequeño; «Compartir imagen» abre la lista de apps del
// teléfono con la imagen y «Guardar» la deja en las fotos.
export const ShareFantasy: React.FC<ShareFantasyProps> = ({ open, data, fileName, onClose }) => {
    const { t, i18n } = useTranslation();
    const window = useWindowDimensions();
    const [busy, setBusy] = useState<'share' | 'save' | null>(null);
    const card = useRef<CardHandle>(null);
    const web = Platform.OS === 'web';
    const width = Math.min(window.width - 32, 300);
    const label = t('pro.fantasy.share.preview', { title: data.subtitle, total: data.total, players: data.slots.map((slot) => `${slot.name} ${slot.points === null ? '—' : fmtPts(slot.points)}`).join(', ') });

    /** La imagen a 1080 × 1350 en un archivo temporal */
    const capture = () => {
        const ratio = PixelRatio.get();
        return captureRef(card.current as unknown as Parameters<typeof captureRef>[0], { format: 'png', quality: 1, result: 'tmpfile', width: 1080 / ratio, height: 1350 / ratio, fileName });
    };

    const share = async () => {
        setBusy('share');
        try {
            if (!(await Sharing.isAvailableAsync())) throw new Error('sin compartir archivos');
            await Sharing.shareAsync(await capture(), { mimeType: 'image/png', UTI: 'public.png', dialogTitle: t('pro.fantasy.share.title') });
        } catch {
            showToast(t('pro.fantasy.share.failed'), undefined, 3000);
        } finally {
            setBusy(null);
        }
    };

    /** Guardar la imagen en las fotos del teléfono (el «Guardar» de la web, que la descarga) */
    const save = async () => {
        setBusy('save');
        try {
            const permission = await requestPermissionsAsync(true);
            if (!permission.granted) {
                showToast(t('share.saveDenied'), undefined, 4000);
                return;
            }
            await Asset.create(await capture());
            showToast(t('pro.fantasy.share.saved'), undefined, 3000);
        } catch {
            showToast(t('pro.fantasy.share.failed'), undefined, 3000);
        } finally {
            setBusy(null);
        }
    };

    return (
        <Sheet open={open} onClose={onClose} title={t('pro.fantasy.share.title')}>
            <Txt size={12} weight="semibold" tone="muted" style={{ marginTop: -8 }}>
                {t('pro.fantasy.share.size')}
            </Txt>
            <View style={{ alignItems: 'center', gap: 8 }}>
                <View accessible accessibilityRole="image" accessibilityLabel={label} style={[{ borderRadius: 22, overflow: 'hidden' }, shadow('float')]}>
                    <FantasyCard ref={card} data={data} width={width} />
                </View>
                <Txt size={12} tone="muted" center>
                    {t('pro.fantasy.share.caption')}
                </Txt>
            </View>
            {web ? (
                <View style={{ gap: 8 }}>
                    <ProButton
                        variant="gradient"
                        size="lg"
                        block
                        label={t('pro.fantasy.share.link')}
                        icon={(color) => <Link2 size={16} color={color} />}
                        onPress={() => {
                            onClose();
                            void shareLink(t('pro.fantasy.share.text', { total: data.total }), '/fantasy', i18n.language);
                        }}
                    />
                    <Txt size={12} tone="muted" center>
                        {t('pro.fantasy.share.webNote')}
                    </Txt>
                </View>
            ) : (
                <View style={{ gap: 8 }}>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                        <ProButton
                            variant="gradient"
                            size="lg"
                            block
                            label={busy === 'share' ? t('pro.fantasy.share.making') : t('pro.fantasy.share.share')}
                            icon={(color) => <Share2 size={16} color={color} />}
                            onPress={() => void share()}
                            disabled={busy !== null}
                            style={{ flex: 1 }}
                        />
                        <ProButton size="lg" label={t('pro.fantasy.share.save')} icon={(color) => <Download size={16} color={color} />} onPress={() => void save()} disabled={busy !== null} />
                    </View>
                    <Txt size={12} tone="muted" center accessibilityLiveRegion="polite">
                        {t('pro.fantasy.share.phoneNote')}
                    </Txt>
                </View>
            )}
        </Sheet>
    );
};
