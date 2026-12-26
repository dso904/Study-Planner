import './globals.css';
import { Inter } from 'next/font/google';
import ClientLayout from '@/components/client-layout';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#10101b' };
export const metadata = {
    title: 'Day Planner',
    description: 'Your weekly study schedule, subjects, books and progress.',
};

export default function RootLayout({ children }) {
    return <html lang="en" className={'dark ' + inter.variable}>
        <body><ClientLayout>{children}</ClientLayout></body>
    </html>;
}
