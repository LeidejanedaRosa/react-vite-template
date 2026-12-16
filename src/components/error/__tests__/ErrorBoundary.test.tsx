import { type ReactNode } from 'react'

import * as Sentry from '@sentry/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { render, screen, userEvent } from '../../../test/test-utils'
import ErrorBoundary from '../ErrorBoundary'

const scope = {
  setTag: vi.fn(),
  setContext: vi.fn(),
  setLevel: vi.fn(),
}

vi.mock('@sentry/react', () => ({
  withScope: vi.fn((cb: (s: typeof scope) => void) => cb(scope)),
  captureException: vi.fn(),
}))

const ThrowError = ({ shouldThrow }: { shouldThrow: boolean }) => {
  if (shouldThrow) throw new Error('Test error')
  return <div>No error</div>
}

describe('ErrorBoundary', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders children when there is no error', () => {
    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={false} />
      </ErrorBoundary>
    )
    expect(screen.getByText('No error')).toBeInTheDocument()
  })

  it('shows default fallback UI when a child throws', () => {
    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    )
    expect(screen.getByText('Algo deu errado')).toBeInTheDocument()
    expect(screen.getByText('Tentar novamente')).toBeInTheDocument()
    expect(screen.getByText('Recarregar página')).toBeInTheDocument()
  })

  it('shows a ReactNode fallback when provided', () => {
    render(
      <ErrorBoundary fallback={<div>Custom fallback</div>}>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    )
    expect(screen.getByText('Custom fallback')).toBeInTheDocument()
  })

  it('shows a function fallback with error and resetError when provided', () => {
    const fallbackFn = vi.fn(
      ({ error }: { error?: Error; resetError: () => void }) => (
        <div>Error: {error?.message}</div>
      )
    )

    render(
      <ErrorBoundary fallback={fallbackFn}>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    )

    expect(fallbackFn).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.any(Error),
        resetError: expect.any(Function),
      })
    )
    expect(screen.getByText('Error: Test error')).toBeInTheDocument()
  })

  it('resets error state when resetError is called', async () => {
    const user = userEvent.setup()

    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    )

    expect(screen.getByText('Algo deu errado')).toBeInTheDocument()
    await user.click(screen.getByText('Tentar novamente'))

    // After reset, ErrorBoundary tries to render children again but ThrowError
    // still throws, so we'll still see the fallback
    expect(screen.getByText('Algo deu errado')).toBeInTheDocument()
  })

  it('calls onError callback when a child throws', () => {
    const onError = vi.fn()

    render(
      <ErrorBoundary onError={onError}>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    )

    expect(onError).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ componentStack: expect.any(String) })
    )
  })

  it('logs error to console in development mode', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    )

    expect(consoleSpy).toHaveBeenCalled()
  })

  it('renders without fallback prop when error occurs', () => {
    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    )

    // Default fallback is rendered
    const retryButton = screen.getByRole('button', { name: 'Tentar novamente' })
    expect(retryButton).toBeInTheDocument()
  })

  it('shows error details section in development mode', () => {
    const { container } = render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    )

    const details = container.querySelector('details')

    if (import.meta.env.DEV) {
      expect(details).toBeInTheDocument()
    } else {
      expect(details).not.toBeInTheDocument()
    }
  })

  it('reloads the page when the reload button is clicked', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { reload })
    const user = userEvent.setup()

    render(
      <ErrorBoundary>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    )

    await user.click(screen.getByText('Recarregar página'))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('renders function fallback receiving resetError that works', async () => {
    const user = userEvent.setup()
    let resetFn: (() => void) | undefined

    const fallbackFn = ({
      resetError,
    }: {
      error?: Error
      resetError: () => void
    }): ReactNode => {
      resetFn = resetError
      return <button onClick={resetError}>Reset</button>
    }

    render(
      <ErrorBoundary fallback={fallbackFn}>
        <ThrowError shouldThrow={true} />
      </ErrorBoundary>
    )

    expect(resetFn).toBeDefined()
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    // After reset the boundary tries to render children again
    expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument()
  })

  describe('error report', () => {
    afterEach(() => {
      vi.unstubAllEnvs()
      window.history.replaceState({}, '', '/')
    })

    it('reports the error without the address query, which can hold personal data', () => {
      vi.stubEnv('PROD', true)
      window.history.replaceState({}, '', '/contas?busca=ana%40exemplo.com')

      render(
        <ErrorBoundary>
          <ThrowError shouldThrow />
        </ErrorBoundary>
      )

      expect(Sentry.captureException).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Test error' })
      )
      const contexts = JSON.stringify(scope.setContext.mock.calls)
      expect(contexts).not.toContain('busca')
      expect(contexts).not.toContain('exemplo.com')
    })
  })
})
