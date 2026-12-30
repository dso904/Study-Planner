import { useId } from 'react';

function Pages() {
    const id = useId();
    return <svg viewBox="0 0 720 720" preserveAspectRatio="none">
        <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#778699" stopOpacity="0"/>
                <stop offset=".52" stopColor="#a0afc5" stopOpacity=".22"/>
                <stop offset=".88" stopColor="#d5e3fc" stopOpacity=".8"/>
                <stop offset="1" stopColor="#fff"/>
            </linearGradient>
        </defs>
        {Array.from({length: 10}, (_, i) => <path key={i} className="dp-leaf"
            d={`M${-80 + i * 24} 0 L${-60 + i * 23} ${603 - i * 24} C${245+i*21} ${594-i*21} 507 ${588-i*13} 720 674`}
            fill="none" stroke={`url(#${id})`} opacity={i===0 || i===9 ? .95 : .11 + i * .036}
            strokeWidth={i === 0 || i === 9 ? 1.6 : .8}
            style={{'--sheet':i}}/>)}
    </svg>;
}

export default function Book() {
    return <div className="dp-book" aria-hidden="true"><Pages/><Pages/></div>;
}
