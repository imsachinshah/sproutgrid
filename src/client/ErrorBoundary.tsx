import { Component, type ReactNode } from 'react';

/** Last-resort guard: a render error shows a friendly retry instead of a blank Reddit post. */
export class ErrorBoundary extends Component<{ children: ReactNode; className?: string }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  override componentDidCatch(error: Error) { console.error('SproutGrid crashed while rendering', error); }
  override render() {
    if (!this.state.error) return this.props.children;
    return <div className={`loading ${this.props.className ?? ''}`} role="alert">
      <p>Something went wrong in the garden.</p>
      <button onClick={() => { this.setState({ error: null }); }}>Try again</button>
    </div>;
  }
}
