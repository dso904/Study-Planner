'use client';

import Link from 'next/link';
import { Menu, X, ArrowRight } from 'lucide-react';
import { useRef, useState } from 'react';
import { MotionButton } from './public/motion';
import { useSession } from '@/lib/auth';

export default function SiteNav() {
    const session = useSession();
    const [open, setOpen] = useState(false);
    const toggle = useRef(null);
    return <header className="dp-nav" onKeyDown={event => {
        if (open && event.key === 'Escape') { setOpen(false); toggle.current?.focus(); }
    }} onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
        <Link href="/" aria-label="Study Planner home"><span className="dp-brand">Study Planner</span></Link>
        <button ref={toggle} type="button" aria-controls="site-menu" aria-expanded={open}
            aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}>
            {open ? <X/> : <Menu/>}
        </button>
        <nav aria-label="Main" id="site-menu" data-open={open} onClick={event => { if (event.target.closest('a')) setOpen(false); }}>
            <a href="#guide">How it works</a><a href="#demo">Live demo</a>
            <a href="#features">Features</a><a href="#faq">FAQ</a>
            <MotionButton/>
        </nav>
        <div><MotionButton/>{session ? <Link href="/planner" className="dp-button dp-primary">Open planner</Link> : <>
            <Link href="/login">Log in</Link><Link href="/register" className="dp-button dp-primary">Get started <ArrowRight/></Link>
        </>}</div>
    </header>;
}
