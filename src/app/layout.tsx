import './globals.css';
import type { Metadata } from 'next';
import localFont from 'next/font/local';

// Self-hosted (OFL, via @fontsource-variable) so builds don't depend on
// fetching Google Fonts, which intermittently failed in CI.
const display = localFont({
  src: '../../node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2',
  weight: '400 900',
  variable: '--font-display',
  display: 'swap',
});

const description =
  'Equator lets businesses in emerging markets lock the exchange rate on future dollar payments. Importers and liquidity desks post USDC collateral, and a Stellar smart contract settles the difference at maturity.';

export const metadata: Metadata = {
  metadataBase: new URL('https://equator-frontend.onrender.com'),
  title: 'Equator Finance | Lock tomorrow’s exchange rate today',
  description,
  openGraph: {
    title: 'Equator Finance',
    description,
    type: 'website',
    siteName: 'Equator Finance',
  },
  twitter: { card: 'summary', title: 'Equator Finance', description },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={`${display.variable} bg-eq-canvas font-display text-eq-ink antialiased`}>
        {children}
      </body>
    </html>
  );
}
