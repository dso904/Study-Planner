import { ImageResponse } from 'next/og';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Day Planner, a study schedule with sample sessions';

export default function Image() {
    return new ImageResponse(<div style={{
        display: 'flex', flexDirection: 'column', width: '100%', height: '100%', padding: 80,
        background: 'linear-gradient(125deg,#111027,#302459)', color: 'white',
    }}>
        <div style={{ fontSize: 38, color: '#c6b2ff' }}>Day Planner</div>
        <div style={{ fontSize: 84, marginTop: 45, letterSpacing: -4 }}>Your study week, in focus.</div>
        <div style={{ display: 'flex', marginTop: 70 }}>
            {['Cell division','Practice set','Essay outline'].map((title, i) => <div key={title} style={{
                display: 'flex', flexDirection: 'column', width: 325, marginRight: 22,
                borderRadius: 22, background: '#191734', padding: 28,
                color: ['#6be4c7','#ffcb85','#bdaaff'][i], fontSize: 32,
            }}>
                <div style={{ fontSize: 24, marginBottom: 18 }}>{['MON 09:00','TUE 14:00','WED 16:00'][i]}</div>
                {title}
            </div>)}
        </div>
    </div>, size);
}
