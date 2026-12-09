import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { usePreferences } from '../../../state/preferences';
import { useColors, useTheme, type ThemePreference } from '../../../theme/theme';
import { alpha, radius, shadow } from '../../../theme/tokens';
import { Txt } from '../../ui';
import { AppSwitch } from '../../AppSwitch';
import { ModuleHeader } from '../kit';
import { ChoiceGroup } from './ChoiceGroup';

// Apariencia (como la web): tema e idioma con botones de 44 px y la letra más grande. Las animaciones van en
// Preferencias PRO, con el nivel «Cine».

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const Appearance: React.FC = () => {
    const { t, i18n } = useTranslation();
    const colors = useColors();
    const { preference, setPreference } = useTheme();
    const { largeText, setLargeText } = usePreferences();
    const lang = i18n.language.startsWith('en') ? 'en' : 'es';

    return (
        <View>
            <ModuleHeader title={t('more.look')} style={{ marginBottom: 12 }} />
            <View style={[{ gap: 16, borderRadius: radius.card, backgroundColor: colors.surface, padding: 16, borderWidth: 1, borderColor: alpha(colors.line, 0.06) }, shadow('card')]}>
                <View style={{ gap: 10 }}>
                    <Txt weight="extrabold">{t('more.theme')}</Txt>
                    <ChoiceGroup<ThemePreference>
                        label={t('more.theme')}
                        value={preference}
                        onChange={setPreference}
                        options={[
                            { value: 'system', label: capitalize(t('theme.system')) },
                            { value: 'light', label: capitalize(t('theme.light')) },
                            { value: 'dark', label: capitalize(t('theme.dark')) }
                        ]}
                    />
                </View>
                <View style={{ gap: 10 }}>
                    <Txt weight="extrabold">{t('more.language')}</Txt>
                    <ChoiceGroup<'es' | 'en'>
                        label={t('more.language')}
                        value={lang}
                        onChange={(value) => void i18n.changeLanguage(value)}
                        options={[
                            { value: 'es', label: 'Español' },
                            { value: 'en', label: 'English' }
                        ]}
                    />
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                        <Txt weight="extrabold">{t('more.largeText')}</Txt>
                        <Txt size={13} tone="muted">
                            {t('more.largeTextHint')}
                        </Txt>
                    </View>
                    <AppSwitch value={largeText} onValueChange={setLargeText} accessibilityLabel={t('more.largeText')} />
                </View>
            </View>
        </View>
    );
};
