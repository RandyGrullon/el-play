import React from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail } from '../../../../types';
import type { FormGame, SeasonCalendar } from '../../../../types/pro-liga';
import { formatShortDate } from '../../../../lib/format';
import { TeamLogo } from '../../../ui/TeamLogo';
import { MOTION_MS, ProSection, motionStyle, useInView, useMotion } from '../../kit';
import { deepTone } from './shared';

// Forma reciente: los últimos 5 de cada uno con su marcador (del más reciente al más viejo) y el récord de los
// últimos 10. Las casillas punteadas son los juegos que todavía no se han jugado.

const SLOTS = 5;

export const RecentForm: React.FC<{ game: GameDetail; calendar: SeasonCalendar }> = ({ game, calendar }) => {
    const { t, i18n } = useTranslation();
    const motion = useMotion();
    const [ref, seen] = useInView<HTMLDivElement>();
    const pop = (index: number): { className: string; style?: React.CSSProperties } =>
        motion.animate ? { className: seen ? 'pro-anim-pop' : 'opacity-0', style: motionStyle(motion, MOTION_MS.flip, index, 30) } : { className: '' };

    const describe = (item: FormGame) => {
        const rival = calendar.teams[item.opponentId]?.abbrev ?? String(item.opponentId);
        return t(item.isHome ? 'pro.previa.form.vs' : 'pro.previa.form.at', { result: t(item.isWin ? 'pro.previa.form.w' : 'pro.previa.form.l'), team: rival });
    };

    const row = (team: GameDetail['away']) => {
        const games = (calendar.form[team.id] ?? []).slice(0, 10);
        const last5 = games.slice(0, SLOTS);
        const wins = games.filter((item) => item.isWin).length;
        const aria = last5.length
            ? t('pro.previa.form.aria', {
                  team: team.abbrev,
                  list: last5.map((item) => `${describe(item)} ${item.runs}-${item.runsAllowed}, ${formatShortDate(`${item.day}T16:00:00Z`, i18n.language)}`).join('; ')
              })
            : t('pro.previa.form.none', { team: team.abbrev });
        return (
            <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                    <TeamLogo team={team} size={28} />
                    <span className="flex-1 text-[13px] font-extrabold">{team.abbrev}</span>
                    <span className="text-right">
                        <span className="block font-condensed text-xl font-extrabold leading-none tabular-nums">{`${wins}-${games.length - wins}`}</span>
                        {games.length < 10 && <span className="block text-[11px] text-muted">{t('pro.previa.form.toPlay', { count: 10 - games.length })}</span>}
                    </span>
                </div>
                <div role="img" aria-label={aria} className="grid grid-cols-5 gap-1.5">
                    {Array.from({ length: SLOTS }, (_, index) => {
                        const item = last5[index];
                        const anim = pop(index);
                        if (!item) {
                            return (
                                <span
                                    key={index}
                                    aria-hidden="true"
                                    className={`flex h-[60px] items-center justify-center rounded-2xl border-[1.5px] border-dashed border-line/20 ${anim.className}`}
                                    style={anim.style}
                                />
                            );
                        }
                        const tone = item.isWin ? 'pro-up' : 'pro-down';
                        return (
                            <span
                                key={item.gamePk}
                                aria-hidden="true"
                                className={`flex min-h-[60px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl border-t-[3px] px-0.5 py-1.5 text-center ${anim.className}`}
                                style={{ ...anim.style, background: `rgb(var(--${tone}) / 0.12)`, borderTopColor: `rgb(var(--${tone}))` }}
                            >
                                <span className="font-condensed text-xl font-extrabold leading-none tabular-nums">{`${item.runs}-${item.runsAllowed}`}</span>
                                <span className="max-w-full break-words text-[10px] font-extrabold leading-tight" style={{ color: deepTone(tone) }}>
                                    {describe(item)}
                                </span>
                                <span className="max-w-full whitespace-nowrap text-[10px] leading-tight text-muted">{formatShortDate(`${item.day}T16:00:00Z`, i18n.language).replace(/^\S+\s/, '')}</span>
                            </span>
                        );
                    })}
                </div>
            </div>
        );
    };

    return (
        <ProSection title={t('pro.previa.form.title')} aside={t('pro.previa.form.aside')} headerOutside>
            <div ref={ref} className="flex flex-col gap-4">
                {row(game.away)}
                {row(game.home)}
            </div>
            <p className="mt-3 text-xs leading-snug text-muted">{t('pro.previa.form.note')}</p>
        </ProSection>
    );
};
