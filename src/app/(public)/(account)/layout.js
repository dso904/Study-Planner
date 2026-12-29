import Link from 'next/link';
import { ArrowLeft, CalendarDays, Check } from 'lucide-react';
import { Brand } from '@/components/shared';
import './account.css';

export const metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default function AccountLayout({ children }) {
    return <main className="dp-account">
        <div className="dp-entry">
            <header><Link href="/"><Brand/></Link><Link href="/"><ArrowLeft size={15}/> Home</Link></header>
            <div className="dp-entry-body">{children}</div>
        </div>
        <aside className="dp-scenery" aria-label="Study tip">
            <div>
                <p className="dp-kicker"><CalendarDays/> A little planning</p>
                <h2>Start with one<br/>good hour.</h2>
                <p>Pick one chapter and give it a spot on your calendar. Tomorrow, build on what you finished.</p>
                <div className="dp-sample"><i><Check size={18}/></i>
                    <span><small>Biology · Chapter 4</small>Review cell division</span><time>4 – 5 PM</time>
                </div>
            </div>
        </aside>
    </main>;
}
