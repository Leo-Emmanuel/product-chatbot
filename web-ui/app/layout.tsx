import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'chatbot - AI Shopping Assistant',
  description: 'Your intelligent product shopping companion',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
