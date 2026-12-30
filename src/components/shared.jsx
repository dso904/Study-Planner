'use client';

import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Atom, FlaskConical, Calculator, Dna, BookOpen, Shapes, X, Trash2, Globe, Landmark,
    Languages, Music, Palette, Code, Brain, Microscope, GraduationCap, Pencil, Compass,
    Briefcase, Heart, Star, Folder } from 'lucide-react';
import { useSubjects } from '@/lib/atoms';

const icons = {
    atom: Atom, 'flask-conical': FlaskConical, calculator: Calculator, dna: Dna, 'book-open': BookOpen,
    globe: Globe, landmark: Landmark, languages: Languages, music: Music, palette: Palette, code: Code,
    brain: Brain, microscope: Microscope, 'graduation-cap': GraduationCap, pencil: Pencil,
    compass: Compass, briefcase: Briefcase, heart: Heart, star: Star, folder: Folder,
};

export function SubjectIcon({ id, icon, size = 17 }) {
    const { byId } = useSubjects();
    const key = icon ?? byId[id]?.icon;
    const Icon = Object.hasOwn(icons, key) ? icons[key] : Shapes;
    return <Icon size={size} aria-hidden="true" />;
}

export function Brand() {
    const gradient = useId();
    return <span className="brand"><svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
        <defs><linearGradient id={gradient} x2=".8" y2="1"><stop stopColor="#eeadff"/><stop offset=".5" stopColor="#a68aff"/><stop offset="1" stopColor="#7252f4"/></linearGradient></defs>
        <path fill={`url(#${gradient})`} d="M2 8Q13 8 19 14V35Q12 30 2 30ZM38 8Q27 8 21 14V35Q28 30 38 30Z"/>
        <path d="M20 0q1 6 7 7-6 1-7 7-1-6-7-7 6-1 7-7" fill="#fff"/>
    </svg><span>Study Planner</span></span>;
}

// Native top layer handles focus, Escape and modal isolation without a portal
// tree, manual positioning, or a body scrollbar adjustment.
export function Modal({ title, icon, children, onClose, className = '' }) {
    const ref = useRef(null);
    const id = useId();
    useLayoutEffect(() => {
        const el = ref.current;
        el.showModal();
        el.querySelector('[data-focus]')?.focus({ preventScroll: true });
        return () => el.close();
    }, []);
    return <dialog className={'modal ' + className} ref={ref} role="dialog" aria-labelledby={id}
        onCancel={e => { e.preventDefault(); onClose(); }}
        onClick={e => { if (e.target === ref.current) onClose(); }}>
        <div className="modal-inner">
            <header className="modal-head">
                <h2 id={id}>{icon}{title}</h2>
                <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X/></button>
            </header>
            {children}
        </div>
    </dialog>;
}

export function DeleteButton({ onDelete, label = 'Delete' }) {
    const [confirm, setConfirm] = useState(false);
    return <button className="btn danger" type="button" onBlur={() => setConfirm(false)}
        onClick={() => confirm ? onDelete() : setConfirm(true)}>
        <Trash2 size={16}/>{confirm ? 'Confirm delete' : label}
    </button>;
}

export function Progress({ value }) {
    return <div className="track" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label="Completion">
        <div style={{ width: value + '%' }} />
    </div>;
}
