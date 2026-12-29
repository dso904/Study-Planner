'use client';

import { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export function PasswordField({ name = 'password', label = 'Password', fresh = false, hint = false }) {
    const [show, setShow] = useState(false);
    const id = useId();
    return <div className="dp-field">
        <label htmlFor={id}>{label}</label>
        <div className="dp-pass">
            <input id={id} name={name} type={show ? 'text' : 'password'} required
                aria-describedby={hint ? id + '-hint' : undefined}
                autoComplete={fresh ? 'new-password' : 'current-password'}/>
            <button type="button" aria-label={(show ? 'Hide ' : 'Show ') + label.toLowerCase()}
                aria-pressed={show} onClick={() => setShow(value => !value)}>
                {show ? <EyeOff size={18}/> : <Eye size={18}/>}
            </button>
        </div>
        {hint && <small id={id + '-hint'}>Use 15–256 characters. A phrase of several words works well.</small>}
    </div>;
}

export function NewPasswordFields({ name = 'password' }) {
    return <>
        <PasswordField fresh name={name} label={name === 'password' ? 'Password' : 'New password'} hint/>
        <PasswordField fresh name="confirmation" label="Confirm password"/>
    </>;
}

export function FormError({ message }) {
    return message && <p className="dp-form-error" role="alert">{message}</p>;
}
