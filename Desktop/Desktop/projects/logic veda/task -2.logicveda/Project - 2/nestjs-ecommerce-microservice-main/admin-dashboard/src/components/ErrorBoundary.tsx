import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="text-center py-16 bg-white dark:bg-[#0c0c0f] border border-rose-200 dark:border-rose-900/30 dark:bg-rose-950/5 rounded-2xl p-8 max-w-lg mx-auto shadow-lg mt-8">
          <AlertTriangle className="mx-auto w-14 h-14 text-rose-500 animate-pulse" />
          <h3 className="mt-4 text-lg font-bold text-zinc-950 dark:text-zinc-50">Something went wrong</h3>
          <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
            An unexpected error occurred in this view. The rest of the dashboard layout remains functional.
          </p>
          <div className="mt-4 p-3 bg-rose-50 dark:bg-rose-950/35 border border-rose-100 dark:border-rose-900/40 rounded-lg text-left">
            <p className="text-xs text-rose-700 dark:text-rose-450 font-mono break-all whitespace-pre-wrap">
              {this.state.error?.toString() || 'Unknown Error'}
            </p>
          </div>
          <button
            onClick={this.handleReset}
            className="mt-6 inline-flex items-center gap-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg px-4 py-2 text-sm font-semibold shadow-md transition-colors"
          >
            <RefreshCw className="w-4 h-4" /> Reset View
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
