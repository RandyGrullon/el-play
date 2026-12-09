import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import es from './locales/es.json';

// Textos del modo PRO: un archivo por pantalla (src/locales/pro/<nombre>.json con "es" y "en"), bajo pro.<nombre>.
// Son ~250 KB: no van en la primera carga; se bajan al encender el PRO (lib/pro.ts) y se suman a cada idioma ya cargado
const proLoaders = import.meta.glob('./locales/pro/*.json');
/** { nombre: { es, en } } cuando ya llegaron */
let proTexts = null;
let proLoading = null;
const proListeners = new Set();
const withPro = (texts, lang) => {
    if (!proTexts) return texts;
    for (const [name, content] of Object.entries(proTexts)) texts.pro = { ...texts.pro, [name]: content[lang] || {} };
    return texts;
};

/** Ya llegaron los textos del PRO */
export const proTextsReady = () => proTexts !== null;
export const subscribeProTexts = (listener) => {
    proListeners.add(listener);
    return () => proListeners.delete(listener);
};
/** Baja los textos del PRO (una sola vez) y los suma a los idiomas que ya están */
export const loadProTexts = () => {
    if (proTexts) return Promise.resolve();
    if (!proLoading) {
        proLoading = Promise.all(
            Object.entries(proLoaders).map(async ([path, load]) => {
                const file = await load();
                return [path.split('/').pop().replace(/\.json$/, ''), file.default || file];
            })
        )
            .then((entries) => {
                proTexts = Object.fromEntries(entries);
                for (const lng of ['es', 'en']) {
                    if (i18n.hasResourceBundle(lng, 'translation')) i18n.addResourceBundle(lng, 'translation', withPro({}, lng), true, true);
                }
                proListeners.forEach((listener) => listener());
            })
            .catch((error) => {
                proLoading = null;
                throw error;
            });
    }
    return proLoading;
};

const STORAGE_KEY = 'i18n_lng';

function getInitialLanguage() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === 'es' || saved === 'en') return saved;
    } catch (_) {}
    const browser = navigator.language || navigator.languages?.[0] || '';
    if (browser.startsWith('en')) return 'en';
    return 'es';
}

// El inglés se baja solo si se usa (casi todos usan español: ~58 KB menos en la primera carga)
i18n.use(initReactI18next).init({
    resources: { es: { translation: es } },
    lng: 'es',
    fallbackLng: 'es',
    partialBundledLanguages: true,
    interpolation: { escapeValue: false },
});

/** Cambia el idioma (bajando sus textos si hace falta) */
export const setLanguage = async (lng) => {
    if (lng === 'en' && !i18n.hasResourceBundle('en', 'translation')) {
        const module = await import('./locales/en.json');
        i18n.addResourceBundle('en', 'translation', withPro({ ...(module.default || module) }, 'en'));
    }
    return i18n.changeLanguage(lng);
};

/** Listo para pintar: en inglés, cuando ya llegaron sus textos */
export const languageReady = getInitialLanguage() === 'en' ? setLanguage('en').catch(() => undefined) : Promise.resolve();

i18n.on('languageChanged', (lng) => {
    try {
        localStorage.setItem(STORAGE_KEY, lng);
    } catch (_) {}
});

export default i18n;
