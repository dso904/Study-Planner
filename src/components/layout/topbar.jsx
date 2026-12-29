'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { useAtomValue, useSetAtom } from 'jotai';
import { notesPanelOpenAtom, notesAtom } from '@/lib/atoms';
import { StickyNote, Printer, Settings } from 'lucide-react';
import { Logout } from './sidebar';
import StatusBar from './status-bar';
import PrintModal from '../print-modal';

const titles = {
    '/planner': 'Weekly planner', '/dashboard': 'Dashboard', '/subjects': 'Subjects', '/settings': 'Settings',
    '/library': 'Library', '/backlogs': 'Backlogs',
};

export default function Topbar() {
    const path = usePathname();
    const [print, setPrint] = useState(false);
    const showNotes = useSetAtom(notesPanelOpenAtom);
    const notes = useAtomValue(notesAtom).filter(n => !n.done).length;
    return <>
        <header className="topbar">
            <h1>{titles[path]}</h1>
            <StatusBar />
            <button className="icon-btn" title="Quick notes" aria-label="Quick notes" onClick={() => showNotes(true)}>
                <StickyNote/>{notes > 0 && <b>{notes > 9 ? '9+' : notes}</b>}
            </button>
            <button className="icon-btn" title="Print or save schedule as PDF" aria-label="Print schedule" onClick={() => setPrint(true)}><Printer/></button>
            <Link className="icon-btn" href="/settings" title="Account settings" aria-label="Account settings"
                aria-current={path === '/settings' ? 'page' : undefined}><Settings/></Link>
            <Logout/>
        </header>
        {print && <PrintModal onClose={() => setPrint(false)}/>}
    </>;
}
