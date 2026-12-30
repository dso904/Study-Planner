import { useId } from 'react';

const glyphs = {
    S: 'M65 18H53Q53 11 44 11H20Q12 11 12 17Q12 24 20 24H46Q66 24 66 42Q66 60 46 60H21Q0 60 0 42H12Q12 49 21 49H46Q54 49 54 42Q54 35 46 35H20Q0 35 0 17Q0 0 20 0H44Q65 0 65 18Z',
    T: 'M0 0H66V11H39V60H27V11H0Z',
    U: 'M0 0H12V35Q12 49 27 49H41Q56 49 56 35V0H68V35Q68 60 41 60H27Q0 60 0 35Z',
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
    return <svg className="dp-wordmark" viewBox="0 0 968 60" role="img" aria-label="Study Planner" fill={`url(#${id})`}>
        <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="#fff"/>
                <stop offset=".5" stopColor="#e7edf9"/>
                <stop offset="1" stopColor="#94a5c0"/>
            </linearGradient>
        </defs>
        {Array.from('STUDYPLANNER', (letter, i) => <path key={i} d={glyphs[letter]} fillRule="evenodd"
            transform={`translate(${[0,75,150,230,304,418,500,568,655,739,823,900][i]} 0)`}/>)}
    </svg>;
}
