import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ToastViewport } from '../components/ui/toasts';
import { storefrontCopy } from '../content/fa';
import { QueryProvider } from '../providers/query-provider';
import { inter, vazirmatn } from '../styles/fonts';
import '../styles/globals.css';

export const metadata: Metadata = {
  title: {
    default: storefrontCopy.title,
    template: `%s | ${storefrontCopy.title}`,
  },
  description: storefrontCopy.description,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="fa"
      dir="rtl"
      className={`${vazirmatn.variable} ${inter.variable}`}
    >
      <body>
        <QueryProvider>{children}</QueryProvider>
        <ToastViewport />
      </body>
    </html>
  );
}
