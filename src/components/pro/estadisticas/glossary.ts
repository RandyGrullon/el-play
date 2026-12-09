import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { STATS_VIEWS, columnOf, type Role } from '../../../lib/pro/estadisticas';
import type { GlossaryEntry } from '../kit';

/** Glosario de las vistas del rol: cada sigla con su nombre, fórmula y «menos es mejor» (del catálogo de columnas) */
export const useGlossary = (role: Role): GlossaryEntry[] => {
    const { t, i18n } = useTranslation();
    return useMemo(() => {
        const keys = [...new Set(STATS_VIEWS[role].flatMap((view) => view.cols))];
        const entries: GlossaryEntry[] = keys.map((key) => {
            const formula = i18n.exists(`pro.estadisticas.glossary.formula.${key}`) ? t(`pro.estadisticas.glossary.formula.${key}`) : undefined;
            const description = i18n.exists(`pro.estadisticas.glossary.desc.${key}`) ? t(`pro.estadisticas.glossary.desc.${key}`) : undefined;
            return { term: t(`pro.estadisticas.cols.${key}.short`), name: t(`pro.estadisticas.cols.${key}.long`), formula, description, lowerIsBetter: !!columnOf(role, key)?.asc };
        });
        entries.push({ term: t('pro.estadisticas.glossary.percentile.term'), name: t('pro.estadisticas.glossary.percentile.name'), description: t('pro.estadisticas.glossary.percentile.desc') });
        entries.push({ term: t('pro.estadisticas.glossary.qualified.term'), name: t('pro.estadisticas.glossary.qualified.name'), description: t(role === 'B' ? 'pro.estadisticas.glossary.qualified.descB' : 'pro.estadisticas.glossary.qualified.descP') });
        return entries;
    }, [role, t, i18n]);
};
