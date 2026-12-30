import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import '@fontsource/michroma/latin-400.css';
import './public.css';

export const viewport = { themeColor: '#020203' };

export default function PublicLayout({ children }) {
    return <div className={`dp-public ${GeistSans.variable} ${GeistMono.variable}`}>
        {children}
    </div>;
}
