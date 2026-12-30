import { ImageResponse } from 'next/og';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Study Planner · Know what to study. Know when to start.';

export default function Image() {
    return new ImageResponse(<div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', height: '100%', paddingTop: 135,
        background: 'linear-gradient(160deg,#121319,#010102)', color: '#f6f8ff',
    }}>
        <div style={{ fontSize: 90, letterSpacing: 12 }}>STUDY PLANNER</div>
        <div style={{ fontSize: 41, marginTop: 33 }}>Know what to study.</div>
        <div style={{ fontSize: 41, color: '#bcc2cf' }}>Know when to start.</div>
        <svg width="1200" height="180" viewBox="0 0 1200 180">
            {Array.from({length: 9}, (_, i) => <path key={i} fill="none" stroke="#ccd6e9" opacity={.85-i*.08}
                d={`M0 ${28+i*12}Q405 ${14+i*11} 600 156Q795 ${14+i*11} 1200 ${28+i*12}`}/>)}
        </svg>
    </div>, size);
}
