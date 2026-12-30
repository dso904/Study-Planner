import Link from 'next/link';
import { ArrowUpRight, ArrowUp, Plus } from 'lucide-react';
import SiteNav from '@/components/site-nav';
import PlannerDemo from '@/components/planner-demo';

import Hero, { StartLink } from '@/components/public/hero';
import Story from '@/components/public/story';
import Book from '@/components/public/book';
import './home.css';
import './demo.css';

export const metadata = {
    title: 'Day Planner · A personal study planner',
    description: 'Plan your study week, organize chapters and books, reschedule missed work and track your progress. Try a sample week before signing up.',
    openGraph: { title: 'Day Planner · A personal study planner', type: 'website',
        description: 'A personal study planner. Try the interactive demo before creating an account.' },
};

const features = [
    ['Catch a question', 'Keep a running list of questions for class. Check off each quick note as you find the answer.'],
    ['Pick up on your phone', 'Plan on your laptop. Finish a chapter on the train and check it off on your phone. Changes sync while you’re online.'],
    ['Take a copy to class', 'Print a day or week in one of three themes. Include your reading list and leave space for handwritten notes.'],
];

const questions = [
    ['Can I try it without an account?', 'Yes. Edit the sample week above. Your changes disappear when you leave or refresh. A new account starts with an empty planner.'],
    ['Who can see my schedule?', 'Each account has a separate workspace. Other users can’t open your planner through their accounts. Log out before leaving a shared device.'],
    ['What happens when I miss a session?', 'Unfinished work appears in Backlogs. Move it to a better day, mark it complete or skip it. You can still see the original date after rescheduling.'],
    ['Can I study offline?', 'You need an internet connection to load and save your plan. Print it or save a PDF before going offline.'],
    ['What if I forget my password?', 'Use your username and one saved recovery code to reset it. There’s no email reset. If you lose both your password and all your codes, you won’t be able to recover access.'],
];


// Run as the document is parsed, before the browser can restore a section or
// scroll offset. Keep normal link and back/forward navigation intact.
const resetOnReload = `
    if (performance.getEntriesByType('navigation')[0]?.type === 'reload' ||
        performance.navigation?.type === 1) {
        const restoration = history.scrollRestoration;
        history.scrollRestoration = 'manual';
        if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
        window.addEventListener('pageshow', () => {
            // Firefox may already be at the old anchor when the intro is skipped.
            if (!location.hash) window.scrollTo(0, 0);
            // Other engines apply the saved offset in the first frame after pageshow.
            requestAnimationFrame(() => requestAnimationFrame(() => {
                if (!location.hash && window.scrollY) window.scrollTo(0, 0);
                history.scrollRestoration = restoration;
            }));
        }, { once: true });
    }
`;

export default function Home() {
    return <div className="landing">
        <script id="home-reload" dangerouslySetInnerHTML={{ __html: resetOnReload }}/>
        <a className="skip" href="#intro">Skip to introduction</a>
        <SiteNav/>
        <main>
            <Hero/>
            <section className="dp-wrap dp-section dp-process" id="guide">
                <h2>What does “study biology” mean?</h2>
                <p>A subject on a to-do list leaves a few decisions for later. Make them once, while you’re planning.</p>
                <div className="dp-columns">
                    <article><small>i</small><h3>Choose the chapter.</h3>
                        <p>Add your textbook to Biology. Link the chapter on cell division to a new study session.</p>
                        <b>Chapter 04 · Cell division</b></article>
                    <article><small>ii</small><h3>Give it a time.</h3>
                        <p>There’s an hour between class and dinner on Thursday. Set it aside for the practice questions.</p>
                        <b>Thursday · 4–5 PM</b></article>
                    <article><small>iii</small><h3>Follow through.</h3>
                        <p>Check it off to update your dashboard. If Thursday fills up, reschedule from Backlogs.</p>
                        <b>Study time · 1 hour</b></article>
                </div>
            </section>
            <Story/>
            <PlannerDemo/>
            <section className="dp-wrap dp-section dp-features" id="features">
                <h2>Beyond the timetable.</h2>
                <div className="dp-timeline">{features.map(([title, detail], i) => <article key={title}>
                    <small>0{i+1}</small><div><h3>{title}</h3><p>{detail}</p></div>
                </article>)}</div>
            </section>
            <section className="dp-wrap dp-section dp-faq" id="faq">
                <h2>Good to know.</h2>
                <div>{questions.map(([title, answer]) => <details key={title}>
                    <summary>{title}<Plus size={18}/></summary><p>{answer}</p>
                </details>)}</div>
                <Link href="/forgot-password">Recover your account <ArrowUpRight size={16}/></Link>
            </section>
            <section className="dp-close">
                <Book/>
                <h2>What will you learn next?</h2>
                <StartLink/>
            </section>
        </main>
        <footer className="dp-wrap"><a href="#intro" className="dp-brand">Day Planner</a>
            <a href="#demo">Live demo</a><a href="#features">Features</a><a href="#faq">FAQ</a>
            <Link href="/forgot-password">Account help</Link>
            <a className="dp-round" aria-label="Back to top" href="#intro"><ArrowUp size={18}/></a>
        </footer>
    </div>;
}
