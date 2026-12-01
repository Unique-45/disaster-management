import type { ReactNode } from 'react';
import './rescue.css';

export const metadata = { title: 'Rescue Team Dashboard | ResQ-Safe 360' };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
