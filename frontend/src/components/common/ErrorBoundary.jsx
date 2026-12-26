import { Component } from 'react'
import { Button } from '../ui/Button'
import { IconAlertTriangle, IconRefresh } from '../ui/Icons'

/**
 * Top-level React error boundary preventing blank screens on unexpected UI exceptions.
 */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'An unexpected interface error occurred.',
    }
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' })
    window.location.reload()
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-center">
        <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface p-8 shadow-[var(--shadow-card)]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-status-danger-border bg-status-danger-bg text-status-danger">
            <IconAlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-lg font-bold text-charcoal">
            Something went wrong
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-charcoal-muted">
            {this.state.message}
          </p>
          <Button className="mt-6 w-full" onClick={this.handleReload}>
            <IconRefresh className="h-4 w-4" />
            Reload application
          </Button>
        </div>
      </div>
    )
  }
}
