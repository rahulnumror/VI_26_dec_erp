import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
    if (typeof this.props.onRetry === 'function') {
      this.props.onRetry();
    }
  };

  handleGoHome = () => {
    this.setState({ hasError: false, error: null });
    if (typeof this.props.onNavigateHome === 'function') {
      this.props.onNavigateHome();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="p-6 border rounded-xl my-4 text-center"
          style={{
            backgroundColor: 'var(--erp-surface)',
            borderColor: 'var(--erp-border)',
            color: 'var(--erp-text)',
          }}
        >
          <h2 className="text-sm font-bold text-rose-600">
            {this.props.fallbackMessage || 'Something went wrong in this module.'}
          </h2>
          <p className="text-xs mt-1" style={{ color: 'var(--erp-text-muted)' }}>
            {this.state.error?.message || 'Unexpected error'}
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={this.handleRetry}
              className="px-3.5 py-1.5 bg-rose-600 text-white rounded-lg text-xs font-semibold hover:bg-rose-700 transition-colors"
            >
              Retry
            </button>
            {typeof this.props.onNavigateHome === 'function' && (
              <button
                type="button"
                onClick={this.handleGoHome}
                className="px-3.5 py-1.5 border rounded-lg text-xs font-semibold hover:opacity-90 transition-opacity"
                style={{
                  borderColor: 'var(--erp-border)',
                  color: 'var(--erp-text)',
                }}
              >
                Back to Home
              </button>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
