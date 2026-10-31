import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'Disaster Management & Rescue Coordination Dashboard',
  description: 'Government and rescue authority dashboard for emergency monitoring and response coordination.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link
          rel="stylesheet"
          href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
          integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
          crossOrigin=""
        />
      </head>
      <body
        style={{
          margin: 0,
          padding: 0,
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
          backgroundColor: '#F8FAFC',
          color: '#1E293B',
          minHeight: '100vh',
        }}
      >
        {children}
      </body>
    </html>
  );
}
