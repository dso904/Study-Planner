import Link from 'next/link';
import {
    ArrowRight, ArrowDown, ArrowUpRight, BookOpen, CalendarClock, Check, ChevronDown,
    Cloud, FileDown, Flame, GraduationCap, Layers, NotebookPen, RotateCcw, Sparkles,
} from 'lucide-react';
import { Brand } from '@/components/shared';
import SiteNav from '@/components/site-nav';
import PlannerDemo from '@/components/planner-demo';
import './home.css';

export const metadata = {
    title: 'Day Planner · A personal study planner',
    description: 'Try a study schedule, organize subjects and chapters, reschedule missed work and track your progress with Day Planner.',
    openGraph: { title: 'Day Planner · Your study week, in focus', type: 'website',
        description: 'Try the interactive planner before creating an account.' },
};

const features = [
    [Layers, 'Subjects that change with you', 'Choose an icon and color for each subject. Archive last term’s courses without losing the work you finished.'],
    [BookOpen, 'Your reading list, linked', 'Keep books and chapters with their subjects. Link them to a session so you know what to open when it starts.'],
    [NotebookPen, 'Quick notes', 'Catch a question for your tutor or jot down a reminder without leaving your schedule.'],
    [Flame, 'Progress you can see', 'Review your study hours, daily streak and chapter progress. Spot a subject that could use more time next week.'],
    [Cloud, 'One plan across devices', 'Plan on a laptop and check off a session on your phone. Saved changes sync while you’re online.'],
    [FileDown, 'A plan for your desk', 'Print a day or a full week in one of three themes, or save it as a PDF with room for handwritten notes.'],
];

const questions = [
    ['Can I try Day Planner without an account?', 'Yes. Edit the sample week above. Its changes disappear when you leave or refresh. Your new account starts with an empty planner.'],
    ['Who can see my schedule?', 'Each account has a separate workspace. Other users can’t open your planner through their accounts. On shared devices, log out before you leave.'],
    ['What if I forget my password?', 'Keep your username and recovery codes somewhere safe. Use one code to set a new password. There’s no email reset. If you lose both your password and all your codes, you won’t be able to recover access.'],
    ['Can I use it offline?', 'You need an internet connection to load and save your planner. Print or save a PDF before going offline if you need a copy of your schedule.'],
    ['What happens when I miss a session?', 'Unfinished work appears in Backlogs. Move it to a better day, mark it complete or skip it. Your original plan date stays attached when you reschedule.'],
];

export default function Home() {
    return <div className="landing">
        <a className="skip" href="#intro">Skip to introduction</a>
        <SiteNav/>
        <main>
            <section className="dp-intro dp-wrap" id="intro">
                <p className="dp-kicker"><Sparkles size={15}/> Your personal study planner</p>
                <h1>Your study week, <em>in focus.</em></h1>
                <p>Turn chapters and deadlines into a schedule you can follow. Plan study sessions, catch up on missed work and see your progress.</p>
                <div className="dp-actions">
                    <Link href="/register" className="dp-button dp-primary">Create account <ArrowRight/></Link>
                    <a href="#demo" className="dp-button">Try the planner <ArrowDown/></a>
                </div>
            </section>
            <PlannerDemo/>
            <section className="dp-wrap dp-section dp-story" id="how">
                <div>
                    <p className="dp-kicker"><CalendarClock/> How it works</p>
                    <h2>From a syllabus<br/>to a study session.</h2>
                    <ol>
                        <li><strong>Pick a chapter.</strong><p>Add a subject, then choose the book and chapter you want to tackle.</p></li>
                        <li><strong>Give it a time.</strong><p>Find a gap in Week, focus on today in Day, or scan your next few sessions in Agenda.</p></li>
                        <li><strong>Check in with your plan.</strong><p>Mark a session done to update your dashboard. If plans change, move unfinished work to a new day.</p></li>
                    </ol>
                </div>
                <div className="dp-example" aria-label="Example study progress">
                    <div className="dp-example-head"><GraduationCap/> Biology <small>3 of 4 chapters</small></div>
                    <div className="dp-segments"><i/><i/><i/><i/></div>
                    <div className="dp-lesson">
                        <span><BookOpen/> Chapter 4</span><strong>Cell division</strong>
                        <p>Biology workbook · Practice questions</p>
                        <div><CalendarClock/> Thursday <b>4:00 – 5:00 PM</b></div>
                    </div>
                    <div className="dp-example-foot"><Check/> 3 sessions complete <span><RotateCcw/> 1 rescheduled</span></div>
                </div>
            </section>
            <section className="dp-wrap dp-section" id="features">
                <p className="dp-kicker"><Layers/> Features</p>
                <h2>Everything around the timetable.</h2>
                <div className="dp-features">{features.map(([Icon, title, detail]) =>
                    <article key={title}><Icon/><h3>{title}</h3><p>{detail}</p></article>)}</div>
            </section>
            <section className="dp-wrap dp-section dp-faq" id="faq">
                <div><p className="dp-kicker">FAQ</p><h2>Good to know.</h2>
                    <Link href="/forgot-password">Recover your account <ArrowUpRight size={16}/></Link>
                </div>
                <div>{questions.map(([title, answer]) => <details key={title}>
                    <summary>{title}<ChevronDown size={18}/></summary><p>{answer}</p>
                </details>)}</div>
            </section>
            <section className="dp-wrap dp-close">
                <h2>What will you learn next?</h2>
                <div className="dp-actions">
                    <Link href="/register" className="dp-button dp-primary">Create account <ArrowRight/></Link>
                    <Link href="/login" className="dp-button">Log in</Link>
                </div>
            </section>
        </main>
        <footer className="dp-wrap"><a href="#intro"><Brand/></a>
            <a href="#demo">Try the planner</a><a href="#features">Features</a><a href="#faq">FAQ</a>
            <Link href="/forgot-password">Account help</Link>
        </footer>
    </div>;
}
