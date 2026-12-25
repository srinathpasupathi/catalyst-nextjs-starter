import './globals.css';

export const metadata = {
  title: 'Guestbook',
  description: 'A Next.js guestbook on Catalyst by Zoho',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
