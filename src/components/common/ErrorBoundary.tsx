import React from 'react';
import {AlertTriangle, RotateCcw} from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{children: React.ReactNode}, State> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Ocurrió un error inesperado.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('ErrorBoundary caught error:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        className="flex min-h-dvh items-center justify-center p-6"
        style={{backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)'}}
      >
        <div className="surface-card max-w-md rounded-3xl p-6 text-center space-y-4">
          <div
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
            style={{backgroundColor: 'var(--status-danger-soft)', color: 'var(--status-danger)'}}
          >
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-bold">Algo salió mal al cargar la app</h1>
          <p className="text-xs leading-relaxed break-words" style={{color: 'var(--text-secondary)'}}>
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="tap-feedback mx-auto flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold"
            style={{backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)'}}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Recargar aplicación</span>
          </button>
        </div>
      </div>
    );
  }
}
