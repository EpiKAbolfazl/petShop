import localFont from 'next/font/local';

export const vazirmatn = localFont({
  src: './fonts/vazirmatn-arabic.woff2',
  weight: '400 800',
  variable: '--font-vazirmatn',
  display: 'optional',
  adjustFontFallback: false,
});

export const inter = localFont({
  src: './fonts/inter-latin.woff2',
  weight: '400 800',
  variable: '--font-inter',
  display: 'optional',
  adjustFontFallback: false,
});
