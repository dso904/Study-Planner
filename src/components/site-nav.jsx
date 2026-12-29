'use client';

import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Brand } from './shared';
import { useSession } from '@/lib/auth';

export default function SiteNav() {
    const session = useSession();
    const [open, setOpen] = useState(false);
    const toggle = useRef(null);
    return <header className="dp-wrap dp-nav" onKeyDown={event => {
        if (open && event.key === 'Escape') { setOpen(false); toggle.current?.focus(); }
    }} onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
        <Link href="/" aria-label="Day Planner home"><Brand/></Link>
        <button ref={toggle} type="button" aria-controls="site-menu" aria-expanded={open}
            aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}>
            {open ? <X/> : <Menu/>}
        </button>
        <nav aria-label="Main" id="site-menu" data-open={open} onClick={() => setOpen(false)}>
            <a href="#demo">Try the planner</a><a href="#how">How it works</a>
            <a href="#features">Features</a><a href="#faq">FAQ</a>
        </nav>
        <div>{session ? <Link href="/planner" className="dp-button">Open planner</Link> : <>
            <Link href="/login">Log in</Link><Link href="/register" className="dp-button">Create account</Link>
        </>}</div>
    </header>;
}
