import type { Metadata } from 'next';
import { Ubuntu } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '../providers/ThemeProvider';
import { QueryProvider } from '../providers/QueryProvider';
import { AuthProvider } from '../providers/AuthProvider';
import { WebSocketProvider } from '../providers/WebSocketProvider';

const ubuntu = Ubuntu({
  subsets: ['latin'],
  weight: ['300', '400', '500', '700'],
  variable: '--font-ubuntu',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'VendSago | Smart Vending Operations Platform',
  description: 'Enterprise Smart Vending Operations, Telemetry, and Fleet Management Platform',
  icons: {
    icon: '/logo/vendsago-icon.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={ubuntu.variable}>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased dark:bg-[#090d16] dark:text-slate-100 font-ubuntu">
        <ThemeProvider>
          <QueryProvider>
            <AuthProvider>
              <WebSocketProvider>{children}</WebSocketProvider>
            </AuthProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
