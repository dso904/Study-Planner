import { dayjs } from '@/lib/dates';
import styles from './planner-date.module.css';

export default function PlannerDate({ date, today, selected, title, onClick }) {
    const day = date && dayjs(date);
    return <button type="button" className={styles.date} title={title}
        aria-label={day ? day.format('dddd, MMMM D, YYYY') : 'Loading date'}
        aria-current={today ? 'date' : undefined} aria-pressed={selected} onClick={onClick}>
        <span>{day ? day.format('ddd') : '—'}</span>
        <strong>{day ? day.format('D') : '·'}</strong>
    </button>;
}
