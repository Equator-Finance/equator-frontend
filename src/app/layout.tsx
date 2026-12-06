import './globals.css';
import type { Metadata } from 'next';
import { Inter } from 'next/font/google';

const inter = Inter({ subsets: ['latin'] });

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
      <body className={inter.className}>{children}</body>
    </html>
  );
}
