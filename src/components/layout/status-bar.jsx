'use client';

import { useAtomValue } from 'jotai';
import { Clock3 } from 'lucide-react';
import { dailyAtom } from '@/lib/view';
import { spanLabel } from '@/lib/schedule.mjs';

export default function StatusBar() {
    const { done, total, time } = useAtomValue(dailyAtom);
    const percent = total ? 100 * done / total : 0;
    return <div className="today-stats" aria-label="Today's progress">
        <i style={{ '--progress': percent + '%' }}/><strong>{done}/{total}</strong> today
        <Clock3 size={16}/><strong>{spanLabel(time)}</strong> studied
    </div>;
}
