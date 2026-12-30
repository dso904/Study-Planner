import './globals.css';
import '@fontsource-variable/inter';
import SessionRoot from '@/components/session-root';

export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#10101b' };
export const metadata = {
    metadataBase: new URL(process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : 'http://localhost:3000'),
    title: 'Study Planner',
    description: 'Your weekly study schedule, subjects, books and progress.',
};

export default function RootLayout({ children }) {
    return <html lang="en">
        <body><SessionRoot>{children}</SessionRoot></body>
    </html>;
}
