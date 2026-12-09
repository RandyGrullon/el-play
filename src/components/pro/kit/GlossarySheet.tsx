import React, { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HelpCircle, Search } from 'lucide-react';
import { BottomSheet } from '../../ui/BottomSheet';

// Sin tildes ni mayúsculas para buscar «babip» o «efectividad»
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export interface GlossaryEntry {
    /** La sigla tal como sale en la tabla: «OPS», «DIF», «LOB» */
    term: string;
    /** Qué es: «Embase más slugging» */
    name: string;
    /** Una o dos frases; cómo leerla */
    description?: React.ReactNode;
    /** Fórmula en monoespaciado: «OPS = OBP + SLG» */
    formula?: string;
    /** En las de «menos es mejor» (EFE, WHIP, K% del bateador) sale el aviso */
    lowerIsBetter?: boolean;
}

interface GlossarySheetProps {
    open: boolean;
    onClose: () => void;
    /** Título de la hoja: «Qué mide cada cifra» o el de la tabla */
    title: string;
    entries: GlossaryEntry[];
    /** Texto antes de la lista (de dónde salen los datos, quién califica) */
    intro?: React.ReactNode;
}

// Glosario táctil (adiós a los title): hoja con cada sigla, su nombre, la fórmula y si menos es mejor.
// Con más de 6 métricas lleva buscador.
export const GlossarySheet: React.FC<GlossarySheetProps> = ({ open, onClose, title, entries, intro }) => {
    const { t } = useTranslation();
    const [query, setQuery] = useState('');
    const searchId = useId();
    const visible = useMemo(() => {
        const q = normalize(query.trim());
        if (!q) return entries;
        return entries.filter((entry) => normalize(`${entry.term} ${entry.name}`).includes(q));
    }, [entries, query]);

    return (
        <BottomSheet open={open} onClose={onClose} title={title}>
            <div className="space-y-3 pb-2">
                {intro && <div className="text-sm text-muted">{intro}</div>}
                {entries.length > 6 && (
                    <div className="relative">
                        <label htmlFor={searchId} className="sr-only">
                            {t('pro.kit.glossary.search')}
                        </label>
                        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                        <input
                            id={searchId}
                            type="search"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder={t('pro.kit.glossary.search')}
                            className="h-11 w-full rounded-full bg-raised pl-10 pr-4 text-sm text-ink placeholder:text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        />
                    </div>
                )}
                {visible.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted">{t('pro.kit.glossary.empty')}</p>
                ) : (
                    <dl className="divide-y divide-line/10 overflow-hidden rounded-card bg-surface">
                        {visible.map((entry) => (
                            <div key={entry.term} className="space-y-1.5 px-4 py-3">
                                <dt className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                                    <span className="font-condensed text-xl font-extrabold leading-none">{entry.term}</span>
                                    <span className="text-sm font-semibold text-muted">{entry.name}</span>
                                    {entry.lowerIsBetter && (
                                        <span className="ml-auto rounded-full bg-raised px-2 py-0.5 text-[11px] font-bold text-muted">{t('pro.kit.glossary.lowerBetter')}</span>
                                    )}
                                </dt>
                                {entry.formula && (
                                    <dd className="rounded-xl bg-raised px-3 py-2 font-mono text-xs text-ink">
                                        <code>{entry.formula}</code>
                                    </dd>
                                )}
                                {entry.description && <dd className="text-sm leading-snug text-ink/80">{entry.description}</dd>}
                            </div>
                        ))}
                    </dl>
                )}
            </div>
        </BottomSheet>
    );
};

interface GlossaryButtonProps {
    /** Título de la hoja (y del botón para lectores de pantalla) */
    title: string;
    entries: GlossaryEntry[];
    intro?: React.ReactNode;
    className?: string;
}

// Botón «?» de 44 px que abre el glosario de una tabla o un módulo.
export const GlossaryButton: React.FC<GlossaryButtonProps> = ({ title, entries, intro, className = '' }) => {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                aria-haspopup="dialog"
                aria-label={t('pro.kit.glossary.open', { title })}
                className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-raised hover:text-ink ${className}`}
            >
                <HelpCircle className="h-5 w-5" aria-hidden="true" />
            </button>
            <GlossarySheet open={open} onClose={() => setOpen(false)} title={title} entries={entries} intro={intro} />
        </>
    );
};
