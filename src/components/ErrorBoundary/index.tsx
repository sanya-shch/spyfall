import { Component, type ErrorInfo, type ReactNode } from "react";

import "./style.css";

interface Props {
  children: ReactNode;
  /** Strings are passed in because a boundary sits above context providers. */
  title: string;
  action: string;
}

interface State {
  failed: boolean;
}

/**
 * Last line of defence: a render error shows a way out instead of a blank page.
 * It sits at the top of the tree, so it cannot use hooks or translations itself.
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Unhandled UI error", error, info.componentStack);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="error-boundary" role="alert">
        <h1>{this.props.title}</h1>
        <button
          type="button"
          onClick={() => window.location.assign(window.location.pathname)}
        >
          {this.props.action}
        </button>
      </section>
    );
  }
}
