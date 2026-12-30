'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useSession } from '@/lib/auth';
import Wordmark from './wordmark';
import Book from './book';

export function StartLink() {
    const session = useSession();
    return <Link href={session ? '/planner' : '/register'} className="dp-button dp-primary">
        {session ? 'Open planner' : 'Start planning'} <ArrowRight/>
    </Link>;
}

let introduced = false;

function Opening({ heading }) {
    const overlay = useRef(null);
    const [finished, finish] = useState(() => introduced);
    useEffect(() => {
        const stage = overlay.current;
        const target = heading.current;
        if (!stage || !target) return;
        const disc = stage.querySelector('.dp-eclipse');
        // Match the last frame to the real heading, including on rotation.
        const align = () => {
            const title = target.getBoundingClientRect();
            if (!title.width) return;
            stage.style.setProperty('--title-width', title.width + 'px');
            stage.style.setProperty('--title-scale', .72 * disc.offsetWidth / title.width);
            stage.style.setProperty('--rise', (title.top + scrollY + title.height / 2 - stage.clientHeight / 2) + 'px');
        };
        align();
        const observer = new ResizeObserver(align);
        observer.observe(stage);
        observer.observe(target);
        return () => observer.disconnect();
    }, [finished, heading]);

    useEffect(() => {
        if (finished) return;
        introduced = true;
        const skip = () => finish(true);
        const navigation = performance.getEntriesByType('navigation')[0];
        const reduced = matchMedia('(prefers-reduced-motion: reduce)');
        if (reduced.matches || location.hash || navigation?.type === 'back_forward' ||
            (navigation && new URL(navigation.name).pathname !== location.pathname)) {
            const timer = setTimeout(skip, 0);
            return () => clearTimeout(timer);
        }

        const key = event => {
            if (['Escape', 'Tab', ' ', 'ArrowDown', 'PageDown', 'End'].includes(event.key)) skip();
        };
        // Dismiss on intent, not scroll events caused by browser restoration.
        reduced.addEventListener('change', skip);
        document.addEventListener('keydown', key);
        window.addEventListener('wheel', skip, { passive: true });
        window.addEventListener('touchmove', skip, { passive: true });
        window.addEventListener('hashchange', skip);
        return () => {
            reduced.removeEventListener('change', skip);
            document.removeEventListener('keydown', key);
            window.removeEventListener('wheel', skip);
            window.removeEventListener('touchmove', skip);
            window.removeEventListener('hashchange', skip);
        };
    }, [finished]);
    if (finished) return null;
    return <button ref={overlay} type="button" className="dp-skip-intro" aria-label="Skip introduction"
        onClick={() => finish(true)}
        onAnimationEnd={event => { if (event.target === event.currentTarget) finish(true); }}>
        <span className="dp-eclipse" aria-hidden="true">
            <span className="dp-corona"/>
            <span className="dp-shadow"/>
            <span className="dp-glint"/>
        </span>
        <Wordmark/>
        <span className="dp-skip-label">Skip intro</span>
    </button>;
}

export default function Hero() {
    const heading = useRef(null);
    return <>
        <Opening heading={heading}/>
        <section className="dp-hero" id="intro" aria-label="Study Planner introduction">
            <Book/>
            <h1 ref={heading}><Wordmark/></h1>
            <div className="dp-intro">
                <h2>Know what to study.<br/><span>Know when to start.</span></h2>
                <p>A chapter to read. A paper due Friday. Three evenings to get it done. <strong>Study Planner</strong> brings your subjects, books and deadlines into one weekly study schedule.</p>
                <div className="dp-actions">
                    <StartLink/>
                    <a href="#demo" className="dp-button">Try the planner</a>
                </div>
            </div>
        </section>
    </>;
}
