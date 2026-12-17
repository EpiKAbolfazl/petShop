'use client';

import {
  ErrorRecovery,
  type ErrorRecoveryProps,
} from '../components/layout/error-recovery';
import { feedbackCopy } from '../content/fa';
import { inter, vazirmatn } from '../styles/fonts';
import '../styles/globals.css';

export default function GlobalError(props: ErrorRecoveryProps) {
  return (
    <html
      lang="fa"
      dir="rtl"
      className={`${vazirmatn.variable} ${inter.variable}`}
    >
      <body>
        <title>{feedbackCopy.error.title}</title>
        <ErrorRecovery {...props} />
      </body>
    </html>
  );
}
