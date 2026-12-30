'use client';

import { useState } from 'react';
import { ArrowRight, Check, RotateCcw } from 'lucide-react';

const modes = [
    { name: 'Day', copy: 'See the next chapter, the time you set aside and the book to open. Mark a session complete when you finish.',
        caption: 'Wednesday · 2 sessions' },
    { name: 'Week', copy: 'See the space between deadlines. Move a missed session to a quieter day and keep the rest of your plan intact.',
        caption: 'This week · 7 days' },
];

function ViewCard({ mode, index }) {
    const [turned, flip] = useState(false);
    return <button className="dp-mode" aria-pressed={turned} aria-label={'Preview '+mode.name+' view'}
        onClick={() => flip(!turned)}>
        <span className="dp-mode-inner">
            <span className="dp-face">
                <small>View 0{index+1}</small>
                <strong>{mode.name}</strong>
                <span>{mode.copy}</span>
                <ArrowRight size={18}/>
            </span>
            <span className="dp-face dp-reverse">
                <small>{mode.caption}</small>
                {index === 0 ? <span className="dp-examples">
                    <span><time>09:00</time> Force diagrams <Check size={16}/></span>
                    <span><time>11:00</time> Practice set</span>
                </span> : <span className="dp-mini-week">{['M','T','W','T','F','S','S'].map((day, i) =>
                    <span key={i}>{day}<i/><i/></span>)}</span>}
                <RotateCcw size={16}/>
            </span>
        </span>
    </button>;
}

export default function Story() {
    return <section className="dp-wrap dp-section dp-story" id="how">
        <h2>One schedule. Two perspectives.</h2>
        <p>Zoom in on today or see the whole week. Select a view to turn it over.</p>
        <div className="dp-modes">
            {modes.map((mode, i) => <ViewCard key={mode.name} mode={mode} index={i}/>)}
        </div>
    </section>;
}
