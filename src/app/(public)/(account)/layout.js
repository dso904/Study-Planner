import Link from 'next/link';
import { X } from 'lucide-react';
import Wordmark from '@/components/public/wordmark';
import Book from '@/components/public/book';
import { MotionButton } from '@/components/public/motion';
import './account.css';

export const metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default function AccountLayout({ children }) {
    return <main className="dp-account">
        <Book/>
        <div className="dp-entry">
            <header>
                <Link href="/" aria-label="Study Planner home"><Wordmark/></Link>
                <MotionButton/>
                <Link href="/" aria-label="Close and return home"><X size={18}/></Link>
            </header>
            <div className="dp-entry-body">{children}</div>
        </div>
    </main>;
}
