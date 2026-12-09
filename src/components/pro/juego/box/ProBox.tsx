import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import { useGamePro } from '../../../../lib/pro/juego';
import { buildHalves, nameBook } from '../../../../lib/pro/jugadas';
import { TeamLogo } from '../../../ui/TeamLogo';
import { BatIcon } from '../../../ui/BatIcon';
import { currentBatter } from '../../../game/BoxScore';
import { GlossaryButton, ModuleHeader, ProNote, ProSegmented, segmentedPanelProps, type GlossaryEntry } from '../../kit';
import { Linescore } from './Linescore';
import { BattingCard } from './BattingCard';
import { PitchingCard } from './PitchingCard';
import { GameNotes } from './GameNotes';
import { GameStrip } from './GameStrip';

export interface ProBoxProps {
    game: GameDetail;
    /** Box ampliado, notas, árbitros y duración (pro.box, pro.notes, pro.game): undefined mientras llegan */
    pro?: GamePro;
    /** tab: pestaña «Box» (en vivo y final); sheet: hoja «Jugadas y box score» */
    place: 'tab' | 'sheet';
}

type Side = 'away' | 'home';
type View = 'basic' | 'expanded';

// Siglas del box con su nombre (el «?» del glosario)
const GLOSSARY = ['ab', 'r', 'h', 'rbi', 'bb', 'k', 'avg', 'd', 't', 'sb', 'hbp', 'sf', 'lob', 'obp', 'ops', 'ip', 'er', 'era', 'ps', 'bf', 'goao', 'ir', 'hold', 'risp'];
const LOWER_BETTER = new Set(['era']);

// Box score PRO: pizarra por entradas (C/H/LOB), bateo Básico · Expandido con la primera columna fija,
// pitcheo ampliado, notas del juego plegables y la franja final (duración, viento, clima, árbitros, retos ABS).
export const ProBox: React.FC<ProBoxProps> = ({ game, pro, place }) => {
    const { t } = useTranslation();
    // En vivo, el equipo al bate; si no, el visitante (como se lee una pizarra)
    const [side, setSide] = useState<Side>(game.state === 'live' && game.inning && !game.inning.isTop ? 'home' : 'away');
    const [view, setView] = useState<View>('basic');
    // Misma consulta que ya hace ProGame (react-query no la repite): solo para saber si carga o falló
    const status = useGamePro(game.gamePk ?? undefined, !pro);
    const names = useMemo(() => nameBook(game, pro), [game, pro]);
    const halves = useMemo(() => (pro?.abs ? buildHalves(game, pro) : []), [game, pro]);
    const glossary: GlossaryEntry[] = GLOSSARY.map((key) => ({
        term: t(`pro.box.glossary.${key}.term`),
        name: t(`pro.box.glossary.${key}.name`),
        description: t(`pro.box.glossary.${key}.text`, { defaultValue: '' }) || undefined,
        formula: t(`pro.box.glossary.${key}.formula`, { defaultValue: '' }) || undefined,
        lowerIsBetter: LOWER_BETTER.has(key) || undefined
    }));
    // En vivo, la pestaña del equipo que batea (o del que abre tras la pausa) lleva el bate
    const atBat = currentBatter(game);
    const atBatLabel = atBat ? t(atBat.leadsOff ? 'box.leadsOff' : 'box.atBat') : '';

    return (
        <div className="min-w-0 space-y-4">
            <div className="flex items-center gap-2">
                <ModuleHeader title={t('pro.box.title')} aside={place === 'sheet' && game.state === 'final' ? t('pro.box.final') : undefined} className="min-w-0 flex-1" />
                <GlossaryButton title={t('pro.box.title')} entries={glossary} />
            </div>

            {!pro && (status.isPending || status.isError) && <ProNote tone={status.isError ? 'warn' : 'pending'}>{t(status.isError ? 'pro.box.proError' : 'pro.box.proLoading')}</ProNote>}

            <Linescore game={game} pro={pro} />

            <div className="flex flex-wrap items-center gap-2">
                <ProSegmented
                    value={side}
                    onChange={setSide}
                    label={t('pro.box.team')}
                    idPrefix="pro-box-team"
                    track="surface"
                    className="min-w-[10.5rem] flex-1"
                    options={(['away', 'home'] as const).map((key) => ({
                        value: key,
                        ariaLabel: atBat?.side === key ? `${game[key].name}, ${atBatLabel}` : game[key].name,
                        label: (
                            <span className="inline-flex items-center gap-1.5">
                                <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-white p-0.5">
                                    <TeamLogo team={game[key]} size={16} />
                                </span>
                                {game[key].abbrev}
                                {atBat?.side === key && <BatIcon className="h-3.5 w-3.5 shrink-0" />}
                            </span>
                        )
                    }))}
                />
                <ProSegmented
                    value={view}
                    onChange={setView}
                    label={t('pro.box.view')}
                    track="surface"
                    className="min-w-[11rem] flex-1"
                    options={[
                        { value: 'basic', label: t('pro.box.basic') },
                        { value: 'expanded', label: t('pro.box.expanded'), disabled: !pro }
                    ]}
                />
            </div>

            <div {...segmentedPanelProps('pro-box-team', side)} className="space-y-4">
                <BattingCard game={game} pro={pro} side={side} expanded={view === 'expanded'} names={names} />
                <PitchingCard game={game} pro={pro} side={side} names={names} />
                {pro && <GameNotes game={game} pro={pro} side={side} names={names} />}
            </div>

            <GameStrip game={game} pro={pro} halves={halves} names={names} />
        </div>
    );
};
