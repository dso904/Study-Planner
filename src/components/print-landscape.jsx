import { useId } from 'react';

// Inline vector art stays sharp on paper, including when the browser omits
// CSS backgrounds. The preview and the printable copy need separate IDs.
export default function PrintLandscape() {
    const id = useId();
    return <svg className="plan-landscape" viewBox="-8 0 548 160" preserveAspectRatio="none" aria-hidden="true">
        <defs>
            <linearGradient id={id + 'sky'} x2="0" y2="1">
                <stop stopColor="var(--sky)"/><stop offset=".68" stopColor="var(--horizon)"/>
            </linearGradient>
            <linearGradient id={id + 'veil'}>
                <stop offset=".04" stopColor="var(--paper)"/><stop offset=".46" stopColor="var(--paper)" stopOpacity="0"/>
            </linearGradient>
            <path id={id + 'pine'} d="M0 0l-5 15 3-1-6 12 5-2-8 15 9-3v6h4v-6l9 3-8-15 5 2-6-12 3 1Z"/>
        </defs>
        <path fill={`url(#${id}sky)`} d="M0 0h540v160H0z"/>
        <g className="plan-sun">
            <circle cx="360" cy="74" r="59" fill="#fff9da" opacity=".19"/>
            <circle cx="360" cy="74" r="45" fill="#fff9da" opacity=".28"/>
            <circle cx="360" cy="74" r="33" fill="#fffae3"/>
        </g>
        <path fill="white" opacity=".48" d="M154 56q19-6 28-6 20-18 40-1 14-4 30 7ZM383 32q16-6 26-5 14-13 32-2 14-3 36 7Z"/>
        <path stroke="var(--forest)" fill="none" strokeLinecap="round" d="M266 30q6-1 10 4 2-6 9-8m-39 18q5-1 8 3 2-5 7-6m29 0q4 0 6 3 2-4 6-5"/>
        <path fill="var(--ridge)" opacity=".58" d="M0 92 140 47l54 30 28-15 51 23 27-14 42 19 38-9 24 6 66-42 70 33v82H0Z"/>
        <path fill="var(--ridge)" d="M0 110 110 63l48 15 29-6 80 28 66 10 83-15 38-16 20 4 66-41v118H0Z"/>
        <path fill="var(--horizon)" d="M215 109h325v51H190Z"/>
        <path fill="#fff9e6" d="m278 112 100-1 26 2-112 2zm38 7 61-2-12 3zm-37 5 79-1-16 3zm-8 8 51-2-9 3z"/>
        <path fill="var(--slope)" d="M0 74q105-12 164 18t126 25l-98 12 72 6 44 25H0Zm540-11q-25 16-65 19t-69 18l-58 11 100 4 92-4Z"/>
        <g fill="var(--forest)">
            <path d="M0 106q111-26 205 12l-27 8 79 12-44 5 91 17H0Zm540-31-39 17-32 3-40 22-56 6 53 5-99 12 62 4-87 16h238Z"/>
            {[ [415,91,.72], [440,78,.95], [453,90,.62], [470,65,1.04], [490,45,1.45],
                [512,66,.93], [528,27,1.55], [139,53,1.48], [163,81,.9], [180,91,.75] ].map(([x,y,scale]) =>
                <use key={x} href={'#' + id + 'pine'} transform={`translate(${x} ${y}) scale(${scale})`}/>)}
        </g>
        <path fill={`url(#${id}veil)`} d="M-8 -1h548v162H-8z"/>
    </svg>;
}
