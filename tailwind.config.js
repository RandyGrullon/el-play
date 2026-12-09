/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
    content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
    theme: {
        extend: {
            colors: {
                bg: token('bg'),
                surface: token('surface'),
                raised: token('raised'),
                ink: token('ink'),
                muted: token('muted'),
                faint: token('faint'),
                line: token('line'),
                accent: token('accent'),
                'accent-ink': token('accent-ink'),
                live: token('live'),
                ball: token('ball'),
                strike: token('strike'),
                inplay: token('inplay'),
                hbp: token('hbp'),
                gold: token('gold'),
                rain: token('rain'),
                nav: token('nav'),
                'nav-ink': token('nav-ink'),
                // Modo PRO (styles.css): paradas del degradado y texto de variaciones/chips que pasa 4.5:1 en los dos temas
                'pro-1': token('pro-grad-1'),
                'pro-2': token('pro-grad-2'),
                'pro-3': token('pro-grad-3'),
                'pro-up': token('pro-up'),
                'pro-down': token('pro-down'),
                'pro-warn': token('pro-warn'),
                'pro-live': token('pro-live'),
                'pro-fantasy': token('pro-fantasy')
            },
            backgroundImage: {
                'pro-gradient': 'var(--pro-gradient)',
                'pro-line': 'var(--pro-gradient-line)'
            },
            fontFamily: {
                sans: ['Outfit', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
                display: ['Outfit', 'system-ui', 'sans-serif'],
                condensed: ['"Barlow Condensed"', 'Outfit', 'sans-serif']
            },
            borderRadius: {
                card: '24px',
                tile: '16px'
            },
            boxShadow: {
                card: '0 1px 3px rgb(20 21 26 / 0.08)',
                float: '0 8px 24px rgb(20 21 26 / 0.14)'
            },
            keyframes: {
                'fade-up': { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'none' } },
                'pitch-in': { from: { opacity: '0', transform: 'scale(1.8)' }, to: { opacity: '1', transform: 'scale(1)' } },
                shimmer: { from: { backgroundPosition: '-200% 0' }, to: { backgroundPosition: '200% 0' } }
            },
            animation: {
                'fade-up': 'fade-up .25s ease-out both',
                'pitch-in': 'pitch-in .35s cubic-bezier(.2,.8,.2,1) both',
                shimmer: 'shimmer 1.6s linear infinite',
                // Keyframes pro-* en styles.css
                'pro-pulse': 'pro-pulse 1.6s ease-in-out infinite',
                'pro-ping': 'pro-ping 1.6s cubic-bezier(0, 0, .2, 1) infinite',
                'pro-enter': 'pro-fade-up .3s cubic-bezier(.2,.8,.2,1) both',
                'pro-fade': 'pro-fade .15s ease-out both',
                'pro-pop': 'pro-pop .3s cubic-bezier(.2,.8,.2,1) both'
            }
        }
    },
    plugins: []
};
