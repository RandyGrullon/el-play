import React from 'react';
import { useTranslation } from 'react-i18next';
import { usePreferences, type ThemePreference } from '../../../store/preferences';
import { setLanguage } from '../../../i18n';
import { Switch } from '../../ui/Switch';
import { ModuleHeader } from '../kit';
import { ChoiceGroup } from './ChoiceGroup';

// Apariencia: tema e idioma con botones de 44 px y la letra más grande (las animaciones van en Preferencias PRO, con el
// nivel «Cine»).

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const Appearance: React.FC = () => {
    const { t, i18n } = useTranslation();
    const { theme, setTheme, largeText, setLargeText } = usePreferences();
    const lang = i18n.language.startsWith('en') ? 'en' : 'es';

    return (
        <section aria-labelledby="pro-look-title">
            <ModuleHeader id="pro-look-title" title={t('more.look')} className="mb-3" />
            <div className="space-y-4 rounded-card bg-surface p-4 shadow-card ring-1 ring-inset ring-line/[0.06]">
                <div className="space-y-2.5">
                    <h3 className="font-extrabold">{t('more.theme')}</h3>
                    <ChoiceGroup<ThemePreference>
                        label={t('more.theme')}
                        value={theme}
                        onChange={setTheme}
                        options={[
                            { value: 'system', label: capitalize(t('theme.system')) },
                            { value: 'light', label: capitalize(t('theme.light')) },
                            { value: 'dark', label: capitalize(t('theme.dark')) }
                        ]}
                    />
                </div>
                <div className="space-y-2.5">
                    <h3 className="font-extrabold">{t('more.language')}</h3>
                    <ChoiceGroup<'es' | 'en'>
                        label={t('more.language')}
                        value={lang}
                        onChange={(value) => void setLanguage(value)}
                        options={[
                            { value: 'es', label: 'Español' },
                            { value: 'en', label: 'English' }
                        ]}
                    />
                </div>
                <label className="flex items-center justify-between gap-3">
                    <span className="min-w-0">
                        <span className="block font-extrabold">{t('more.largeText')}</span>
                        <span className="block text-[13px] text-muted">{t('more.largeTextHint')}</span>
                    </span>
                    <Switch checked={largeText} onChange={setLargeText} />
                </label>
            </div>
        </section>
    );
};
