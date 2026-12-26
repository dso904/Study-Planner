'use client';

import { Component } from 'react';
import { Brand } from './shared';

export default class ErrorBoundary extends Component {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        if (!this.state.failed) return this.props.children;
        return <main className="splash">
            <Brand/>
            <h1>Couldn’t display your planner</h1>
            <p>Try again or refresh the page to reload your saved data.</p>
            <button className="btn primary" onClick={() => this.setState({ failed: false })}>Try again</button>
        </main>;
    }
}
