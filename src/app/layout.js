import './globals.css';
import '@fontsource-variable/inter';
import ClientLayout from '@/components/client-layout';

export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#10101b' };
export const metadata = {
    title: 'Day Planner',
    description: 'Your weekly study schedule, subjects, books and progress.',
};

export default function RootLayout({ children }) {
    return <html lang="en">
        <body><ClientLayout>{children}</ClientLayout></body>
    </html>;
}
