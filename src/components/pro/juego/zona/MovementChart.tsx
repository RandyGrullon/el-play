import React from 'react';
import { useTranslation } from 'react-i18next';
import { Hand } from 'lucide-react';
import { pitchTypeName } from '../../../../lib/baseball';
import { hbView, typeMix, type PitchItem } from '../../../../lib/pro/vivo';
import { ProNote, ProSection, ScatterChart, useElementWidth, type ScatterPoint } from '../../kit';
import { fmtInches } from '../vivo/parts';
import { pitchColor } from './ZoneField';

// Nube de movimiento: subida inducida (IVB) contra quiebre horizontal (HB) de cada pitcheo, vista del receptor,
// con un círculo en el promedio de cada tipo y su dispersión punteada. Sin rastreo no hay quiebres: nota honesta.

interface MovementChartProps {
    items: PitchItem[];
    title: string;
    subtitle: string;
    /** Mano del lanzador: R o L (cambia de qué lado queda el brazo) */
    hand: string | null;
}

const PAD_X = 56;

export const MovementChart: React.FC<MovementChartProps> = ({ items, title, subtitle, hand }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const [ref, width] = useElementWidth<HTMLDivElement>(320);
    const moved = items.filter((item) => typeof item.pro?.ivb === 'number' && typeof item.pro?.hb === 'number');
    const rows = typeMix(moved).filter((row) => row.ivb !== null && row.hb !== null);
    const limit = Math.max(24, ...moved.map((item) => Math.ceil(Math.max(Math.abs(item.pro!.ivb as number), Math.abs(hbView(item.pro) as number)) / 6) * 6));
    const pxPerInch = Math.max(1, (width - PAD_X) / (limit * 2));
    const points: ScatterPoint[] = [
        ...moved.map((item, index) => ({
            id: `p${index}`,
            x: hbView(item.pro) as number,
            y: item.pro!.ivb as number,
            color: pitchColor(item.pitch, true),
            name: `${pitchTypeName(item.pitch, lang)}: IVB ${fmtInches(item.pro!.ivb, lang)}, HB ${fmtInches(hbView(item.pro), lang)}`,
            r: 2.5,
            muted: true
        })),
        ...rows.map((row) => ({
            id: row.type,
            x: row.hb as number,
            y: row.ivb as number,
            color: pitchColor({ type: row.type, r: 'strike' }, true),
            name: pitchTypeName({ type: row.type, typeDesc: null }, lang),
            label: row.type,
            r: 8,
            halo: row.spread ? Math.max(12, Math.min(48, row.spread * pxPerInch)) : undefined
        }))
    ];
    // Para un derecho el lado del brazo es la izquierda del receptor (hacia tercera); para un zurdo, al revés
    const armLeft = hand !== 'L';
    const ticks = [-limit, -limit / 2, 0, limit / 2, limit];
    const aria = t('pro.zona.move.aria', {
        name: title,
        list: rows.map((row) => `${pitchTypeName({ type: row.type, typeDesc: null }, lang)} IVB ${fmtInches(row.ivb, lang)} HB ${fmtInches(row.hb, lang)}`).join('; ')
    });

    return (
        <ProSection title={t('pro.zona.move.title')} bodyClassName="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 truncate text-[13px] font-semibold text-muted">{subtitle}</p>
                {hand && (
                    <span className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-raised px-3 text-xs font-extrabold">
                        <Hand className="h-3.5 w-3.5" aria-hidden="true" />
                        {t(`pro.vivo.hand.throws.${hand}`, { defaultValue: hand })}
                    </span>
                )}
            </div>
            {rows.length ? (
                <>
                    <div ref={ref}>
                        <ScatterChart
                            points={points}
                            label={aria}
                            xDomain={[-limit, limit]}
                            yDomain={[-limit, limit]}
                            xTicks={ticks}
                            yTicks={ticks}
                            formatX={(value) => (value ? `${value < 0 ? '−' : ''}${Math.abs(value)}″` : '0')}
                            formatY={(value) => (value ? `${value < 0 ? '−' : ''}${Math.abs(value)}″` : '0')}
                            xLabel={t('pro.zona.move.x')}
                            yLabel={t('pro.zona.move.y')}
                            refX={{ value: 0 }}
                            refY={{ value: 0 }}
                            height={Math.min(320, Math.max(240, width))}
                        />
                    </div>
                    <p className="flex justify-between text-[11px] font-bold text-muted" aria-hidden="true">
                        <span>← {t(armLeft ? 'pro.zona.move.arm' : 'pro.zona.move.glove')}</span>
                        <span>{t(armLeft ? 'pro.zona.move.glove' : 'pro.zona.move.arm')} →</span>
                    </p>
                    <ul className="flex flex-wrap gap-1.5 text-xs">
                        {rows.map((row) => (
                            <li key={row.type} className="flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-raised px-2.5 py-1.5">
                                <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: pitchColor({ type: row.type, r: 'strike' }, true) }} />
                                <span className="min-w-0 truncate">
                                    <b>{pitchTypeName({ type: row.type, typeDesc: null }, lang)}</b> <span className="text-muted">{fmtInches(row.ivb, lang)} · {fmtInches(row.hb, lang)}</span>
                                </span>
                            </li>
                        ))}
                    </ul>
                    <p className="text-xs text-muted">{t('pro.zona.move.note')}</p>
                </>
            ) : (
                <ProNote tone="pending">{t('pro.kit.game.noTracking')} {t('pro.zona.move.none')}</ProNote>
            )}
        </ProSection>
    );
};
