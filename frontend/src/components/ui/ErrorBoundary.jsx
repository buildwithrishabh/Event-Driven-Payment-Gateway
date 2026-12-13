import { Component } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import Button from "./Button.jsx";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="grid min-h-screen place-items-center bg-fin-canvas p-6 text-fin-secondary">
          <div className="w-full max-w-md rounded-xl border border-fin-border bg-fin-card p-6 text-center shadow-fin-card">
            <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h1 className="text-base font-semibold text-fin-primary">Something went wrong</h1>
            <p className="mt-1.5 text-xs leading-relaxed text-fin-muted">
              {this.state.error?.message || "An unexpected UI error occurred while rendering this view."}
            </p>
            <div className="mt-5 flex items-center justify-center gap-2.5">
              <Button variant="primary" size="sm" onClick={() => window.location.reload()}>
                <RefreshCw className="h-3.5 w-3.5" /> Reload page
              </Button>
              <Button variant="secondary" size="sm" onClick={this.handleReset}>
                Try again
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
