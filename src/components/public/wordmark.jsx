import { useId } from 'react';

const glyphs = {
    D: 'M0 0H40Q68 0 68 28V32Q68 60 40 60H0Z M12 11V49H39Q56 49 56 32V28Q56 11 39 11Z',
    A: 'M0 60 29 0H43L73 60H59L36 13 13 60Z',
    Y: 'M0 0H16L36 25 56 0H72L42 36V60H30V36Z',
    P: 'M0 60V0H45Q66 0 66 20T45 40H12V60Z M12 11V29H44Q54 29 54 20T44 11Z',
    L: 'M0 0H12V49H60V60H0Z',
    N: 'M0 60V0H13L56 43V0H68V60H55L12 17V60Z',
    E: 'M0 0H60V11H12V25H53V35H12V49H60V60H0Z',
    R: 'M0 60V0H45Q66 0 66 20Q66 36 49 39L68 60H52L34 39H12V60Z M12 11V28H44Q54 28 54 20T44 11Z',
};

export default function Wordmark() {
    const id = useId();
    return <svg className="dp-wordmark" viewBox="0 0 816 60" role="img" aria-label="Day Planner" fill={`url(#${id})`}>
        <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="#fff"/>
                <stop offset=".5" stopColor="#e7edf9"/>
                <stop offset="1" stopColor="#94a5c0"/>
            </linearGradient>
        </defs>
        {Array.from('DAYPLANNER', (letter, i) => <path key={i} d={glyphs[letter]} fillRule="evenodd"
            transform={`translate(${[0,80,153,266,348,416,503,587,671,748][i]} 0)`}/>)}
    </svg>;
}
