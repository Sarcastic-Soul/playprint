// Last-resort screen if something throws while rendering, so a player never
// sees a blank page.
import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Playprint crashed', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="app" style={{ padding: 24, display: 'grid', gap: 16, alignContent: 'start' }}>
        <span className="kicker">Something broke</span>
        <h1 className="display" style={{ fontSize: 36, textTransform: 'uppercase' }}>Your world tipped over.</h1>
        <p>Sorry, something went wrong on our side. Reloading usually fixes it.</p>
        <button className="btn" onClick={() => window.location.assign(window.location.pathname)}>Start again</button>
      </main>
    );
  }
}
