import React from 'react';
import { useTranslation } from 'react-i18next';
import { TrendingDown, TrendingUp } from 'lucide-react';
import type { HittingLine, PlayerDetail } from '../../../lib/stats';
import { numOf } from '../../../lib/advanced';
import { minusHitting, pairVerdict, slashOf } from '../../../lib/pro/estadisticas';
import type { PlayerPro, SplitLine } from '../../../types/pro-liga';
import { GrowBar, ModuleHeader, useInView } from '../kit';
import { rate } from './format';

interface Side {
    label: string;
    value: number | null;
    /** Apariciones (bateador) o bateadores enfrentados (lanzador): la muestra */
    sample: number;
    sub: string;
}

interface Pair {
    key: string;
    title: string;
    left: Side;
    right: Side;
    /** Frase si la diferencia es grande (.100 de OPS y 20+ de muestra por lado) */
    phrase: string | null;
    /** La frase cuenta que baja (con corredores en posición rinde menos) */
    down?: boolean;
    note?: string;
}

const isHitting = (line: SplitLine): line is SplitLine & HittingLine => 'pa' in line;

// Situaciones en pares: contra zurdos y derechos, casa y visita, con corredores en posición, de día y de noche, y en
// victorias y derrotas de su equipo. Cada par con su OPS (en contra, si es lanzador), la muestra y una barra; si la
// diferencia es grande, la frase («Mata a los zurdos: .896 OPS»).
export const Situations: React.FC<{ player: PlayerDetail; pro: PlayerPro }> = ({ player, pro }) => {
    const { t } = useTranslation();
    const splits = pro.splits;
    const pitcher = player.role === 'P';
    const pairs: Pair[] = [];
    const sampleOf = (line: SplitLine | null | undefined) => (!line ? 0 : isHitting(line) ? line.pa : (line as { bf?: number }).bf ?? 0);
    const sampleText = (line: SplitLine | null | undefined) => (pitcher ? t('pro.ficha.situations.bf', { count: sampleOf(line) }) : t('pro.ficha.situations.pa', { count: sampleOf(line) }));
    const opsOf = (line: SplitLine | null | undefined) => (line ? numOf(line.ops) : null);
    const metric = t(pitcher ? 'pro.ficha.situations.opsAgainst' : 'pro.ficha.situations.ops');
    const say = (key: string, side: 'left' | 'right', value: number | null, diff: number) => t(`pro.ficha.situations.phrase.${pitcher ? 'P' : 'B'}.${key}_${side}`, { ops: rate(value), diff: rate(diff), metric });

    const add = (key: string, left: SplitLine | null | undefined, right: SplitLine | null | undefined, extra?: { leftSub?: string; rightSub?: string; phrase?: boolean }) => {
        if (!left || !right) return;
        const lv = opsOf(left);
        const rv = opsOf(right);
        if (lv === null || rv === null) return;
        const verdict = extra?.phrase === false ? null : pairVerdict(lv, rv, sampleOf(left), sampleOf(right), player.role);
        pairs.push({
            key,
            title: t(`pro.ficha.situations.${key}.${pitcher && key === 'hand' ? 'titleP' : 'title'}`),
            left: { label: t(`pro.ficha.situations.${key}.left`), value: lv, sample: sampleOf(left), sub: extra?.leftSub ?? sampleText(left) },
            right: { label: t(`pro.ficha.situations.${key}.right`), value: rv, sample: sampleOf(right), sub: extra?.rightSub ?? sampleText(right) },
            phrase: verdict ? say(key, verdict.side, verdict.side === 'left' ? lv : rv, verdict.diff) : null
        });
    };

    if (splits) {
        add('hand', splits.vl, splits.vr);
        const homeSub = (line: SplitLine | undefined) => (line && isHitting(line) ? t('pro.ficha.situations.homeSub', { g: line.g, pa: line.pa, avg: line.avg }) : line ? t('pro.ficha.situations.homeSubP', { g: line.g, bf: (line as { bf?: number }).bf ?? 0, avg: line.avg ?? '—' }) : '');
        add('home', splits.h, splits.a, { leftSub: homeSub(splits.h), rightSub: homeSub(splits.a) });
        // Con corredores en posición: MLB no manda el «sin»; en bateo sale de la temporada menos esos turnos
        const risp = splits.risp;
        if (risp && !pitcher && player.hitting && isHitting(risp)) {
            const rest = minusHitting(player.hitting, risp);
            const restOps = slashOf(rest).ops;
            if (restOps !== null) {
                const lv = numOf(risp.ops);
                const verdict = lv !== null ? pairVerdict(lv, restOps, risp.pa, rest.pa, 'B') : null;
                pairs.push({
                    key: 'risp',
                    title: t('pro.ficha.situations.risp.title'),
                    left: { label: t('pro.ficha.situations.risp.left'), value: lv, sample: risp.pa, sub: sampleText(risp) },
                    right: { label: t('pro.ficha.situations.risp.right'), value: restOps, sample: rest.pa, sub: t('pro.ficha.situations.pa', { count: rest.pa }) },
                    phrase: verdict ? say('risp', verdict.side, verdict.side === 'left' ? lv : restOps, verdict.diff) : null,
                    down: verdict?.side === 'right',
                    note: t('pro.ficha.situations.risp.note')
                });
            }
        } else if (risp && pitcher) {
            const season = pro.advanced ? numOf(pro.advanced.ops as string) : null;
            const lv = numOf(risp.ops);
            if (lv !== null && season !== null) {
                const verdict = pairVerdict(lv, season, sampleOf(risp), player.pitching?.bf ?? 0, 'P');
                pairs.push({
                    key: 'risp',
                    title: t('pro.ficha.situations.risp.title'),
                    left: { label: t('pro.ficha.situations.risp.left'), value: lv, sample: sampleOf(risp), sub: sampleText(risp) },
                    right: { label: t('pro.ficha.situations.risp.season'), value: season, sample: player.pitching?.bf ?? 0, sub: t('pro.ficha.situations.bf', { count: player.pitching?.bf ?? 0 }) },
                    phrase: verdict ? say('risp', verdict.side, verdict.side === 'left' ? lv : season, verdict.diff) : null,
                    down: verdict?.side === 'right',
                    note: t('pro.ficha.situations.risp.noteP')
                });
            }
        }
        add('dayNight', splits.d, splits.n);
    }
    if (pro.byResult) add('result', pro.byResult.win, pro.byResult.loss, { phrase: false });
    if (!pairs.length) return null;

    return (
        <section aria-labelledby="pro-ficha-situations" className="space-y-3">
            <ModuleHeader id="pro-ficha-situations" title={t('pro.ficha.situations.title')} aside={metric} />
            {pairs.map((pair) => (
                <PairCard key={pair.key} pair={pair} pitcher={pitcher} />
            ))}
        </section>
    );
};

const PairCard: React.FC<{ pair: Pair; pitcher: boolean }> = ({ pair, pitcher }) => {
    const { t } = useTranslation();
    const [ref, seen] = useInView<HTMLDivElement>();
    const { left, right } = pair;
    const top = Math.max(left.value ?? 0, right.value ?? 0, 0.001);
    const leftBetter = left.value !== null && right.value !== null && (pitcher ? left.value < right.value : left.value > right.value);
    const rightBetter = left.value !== null && right.value !== null && (pitcher ? right.value < left.value : right.value > left.value);
    const Icon = pair.down ? TrendingDown : TrendingUp;
    return (
        <div ref={ref} className="rounded-card bg-surface p-4 shadow-card ring-1 ring-inset ring-line/[0.06]">
            <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">{pair.title}</h3>
            <div className="grid grid-cols-2 gap-3">
                {[left, right].map((side, index) => (
                    <div key={index} className={index ? 'text-right' : ''}>
                        <p className="min-h-[2.25rem] text-[13px] font-semibold leading-[18px] text-muted">{side.label}</p>
                        <p className="font-condensed text-[36px] font-extrabold leading-none tabular-nums">{rate(side.value)}</p>
                        <p className="mt-0.5 text-[11px] text-muted">{side.sub}</p>
                    </div>
                ))}
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-1.5" aria-hidden="true">
                <GrowBar value={(left.value ?? 0) / top} color={leftBetter ? 'rgb(var(--accent))' : 'rgb(var(--muted) / 0.45)'} index={0} seen={seen} className="h-2" />
                <GrowBar value={(right.value ?? 0) / top} color={rightBetter ? 'rgb(var(--accent))' : 'rgb(var(--muted) / 0.45)'} index={1} seen={seen} className="h-2" />
            </div>
            {pair.phrase && (
                <p className="mt-3 flex items-center justify-center gap-1.5 rounded-2xl bg-accent/10 px-3 py-2.5 text-center text-[13px] font-bold text-accent-ink">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {pair.phrase}
                </p>
            )}
            {pair.note && <p className="mt-2 text-[11px] leading-snug text-muted">{pair.note}</p>}
            <span className="sr-only">{t('pro.ficha.situations.sr', { title: pair.title, left: left.label, lv: rate(left.value), right: right.label, rv: rate(right.value) })}</span>
        </div>
    );
};
