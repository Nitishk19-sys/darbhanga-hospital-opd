import type { Metadata } from 'next';
import './globals.css';
import { LanguageProvider } from '@/components/providers/language-provider';

export const metadata: Metadata = {
  title: 'Darbhanga Multi-Speciality Hospital | Smart OPD Queue & Paperless EMR',
  description:
    'Online OPD Purja booking, live queue tracking, and ABDM-ready paperless EMR for Darbhanga Multi-Speciality Hospital (Darbhanga, Bihar - 846004).',
  icons: {
    icon: '/logo.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background text-foreground">
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
