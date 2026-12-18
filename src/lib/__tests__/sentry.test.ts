import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mockInit = vi.fn()
const mockBrowserTracingIntegration = vi.fn(() => ({ name: 'BrowserTracing' }))
const mockReplayIntegration = vi.fn(() => ({ name: 'Replay' }))

vi.mock('@sentry/react', () => ({
  init: mockInit,
  browserTracingIntegration: mockBrowserTracingIntegration,
  replayIntegration: mockReplayIntegration,
}))

describe('initSentry', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('does not call Sentry.init when VITE_SENTRY_DSN is not set', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', '')
    const { initSentry } = await import('../sentry')
    initSentry()
    expect(mockInit).not.toHaveBeenCalled()
  })

  it('calls Sentry.init with the DSN when VITE_SENTRY_DSN is set', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://test@sentry.io/123')
    const { initSentry } = await import('../sentry')
    initSentry()
    expect(mockInit).toHaveBeenCalledWith(
      expect.objectContaining({ dsn: 'https://test@sentry.io/123' })
    )
  })

  it('uses production as default environment when VITE_SENTRY_ENVIRONMENT is not set', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://test@sentry.io/123')
    vi.stubEnv('VITE_SENTRY_ENVIRONMENT', '')
    const { initSentry } = await import('../sentry')
    initSentry()
    expect(mockInit).toHaveBeenCalledWith(
      expect.objectContaining({ environment: 'production' })
    )
  })

  it('uses the provided VITE_SENTRY_ENVIRONMENT', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://test@sentry.io/123')
    vi.stubEnv('VITE_SENTRY_ENVIRONMENT', 'staging')
    const { initSentry } = await import('../sentry')
    initSentry()
    expect(mockInit).toHaveBeenCalledWith(
      expect.objectContaining({ environment: 'staging' })
    )
  })

  it('sends the restrictive dataCollection to Sentry.init', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://test@sentry.io/123')
    const { initSentry, DATA_COLLECTION } = await import('../sentry')
    initSentry()

    expect(mockInit).toHaveBeenCalledWith(
      expect.objectContaining({ dataCollection: DATA_COLLECTION })
    )
  })

  it('collects no personal data: user, cookies, HTTP bodies, query string and local variables are off', async () => {
    const { DATA_COLLECTION } = await import('../sentry')

    expect(DATA_COLLECTION.userInfo).toBe(false)
    expect(DATA_COLLECTION.cookies).toBe(false)
    expect(DATA_COLLECTION.httpBodies).toEqual([])
    expect(DATA_COLLECTION.urlQueryParams).toBe(false)
    expect(DATA_COLLECTION.stackFrameVariables).toBe(false)
  })

  it('strips identifying keys from HTTP headers', async () => {
    const { DATA_COLLECTION } = await import('../sentry')
    const identifying = ['forwarded', '-ip', 'remote-', 'via', '-user']

    for (const rule of [
      DATA_COLLECTION.httpHeaders.request,
      DATA_COLLECTION.httpHeaders.response,
    ]) {
      expect(rule.deny).toEqual(expect.arrayContaining(identifying))
    }
  })

  it('turns no data category fully on', async () => {
    const { DATA_COLLECTION } = await import('../sentry')
    const fullyOn: string[] = []
    const walk = (value: unknown, path: string) => {
      if (value === true) fullyOn.push(path)
      else if (value && typeof value === 'object' && !Array.isArray(value)) {
        for (const [key, child] of Object.entries(value)) {
          walk(child, path ? `${path}.${key}` : key)
        }
      }
    }
    walk(DATA_COLLECTION, '')

    expect(fullyOn).toEqual([])
  })

  it('registers browserTracing and replay integrations', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://test@sentry.io/123')
    const { initSentry } = await import('../sentry')
    initSentry()

    expect(mockBrowserTracingIntegration).toHaveBeenCalled()
    expect(mockReplayIntegration).toHaveBeenCalledWith({
      maskAllText: true,
      blockAllMedia: true,
    })
  })

  describe('sample rates', () => {
    const RATES = {
      tracesSampleRate: 'VITE_SENTRY_TRACES_SAMPLE_RATE',
      replaysSessionSampleRate: 'VITE_SENTRY_REPLAYS_SESSION_SAMPLE_RATE',
      replaysOnErrorSampleRate: 'VITE_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE',
    } as const

    const initWith = async (
      rates: Partial<Record<keyof typeof RATES, string>>
    ) => {
      vi.stubEnv('VITE_SENTRY_DSN', 'https://test@sentry.io/123')
      for (const option of Object.keys(RATES) as (keyof typeof RATES)[])
        vi.stubEnv(RATES[option], rates[option] ?? '')
      const { initSentry } = await import('../sentry')
      initSentry()
      return mockInit.mock.calls[0][0]
    }

    let warn: ReturnType<typeof vi.spyOn>

    beforeEach(() => {
      warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    })

    afterEach(() => {
      warn.mockRestore()
    })

    it('turns sampling off with 0, which is a rate and not a missing value', async () => {
      expect(
        await initWith({
          tracesSampleRate: '0',
          replaysSessionSampleRate: '0',
          replaysOnErrorSampleRate: '0',
        })
      ).toEqual(
        expect.objectContaining({
          tracesSampleRate: 0,
          replaysSessionSampleRate: 0,
          replaysOnErrorSampleRate: 0,
        })
      )
    })

    it('uses the configured rates', async () => {
      expect(
        await initWith({
          tracesSampleRate: '0.5',
          replaysSessionSampleRate: '0.2',
          replaysOnErrorSampleRate: '0.8',
        })
      ).toEqual(
        expect.objectContaining({
          tracesSampleRate: 0.5,
          replaysSessionSampleRate: 0.2,
          replaysOnErrorSampleRate: 0.8,
        })
      )
    })

    it('uses the defaults, without a warning, when nothing is configured', async () => {
      expect(await initWith({})).toEqual(
        expect.objectContaining({
          tracesSampleRate: 1,
          replaysSessionSampleRate: 0.1,
          replaysOnErrorSampleRate: 1,
        })
      )
      expect(console.warn).not.toHaveBeenCalled()
    })

    it.each(['abc', '5', '-0.1'])(
      'keeps the default and warns when the rate is %s, outside 0 to 1',
      async value => {
        expect(await initWith({ replaysSessionSampleRate: value })).toEqual(
          expect.objectContaining({ replaysSessionSampleRate: 0.1 })
        )
        expect(console.warn).toHaveBeenCalledWith(
          expect.stringContaining('VITE_SENTRY_REPLAYS_SESSION_SAMPLE_RATE')
        )
      }
    )
  })

  describe('beforeSend', () => {
    const getBeforeSend = async () => {
      vi.stubEnv('VITE_SENTRY_DSN', 'https://test@sentry.io/123')
      const { initSentry } = await import('../sentry')
      initSentry()
      return mockInit.mock.calls[0][0].beforeSend
    }

    const exception = (value: string, filenames: string[]) => ({
      value,
      stacktrace: { frames: filenames.map(filename => ({ filename })) },
    })

    const errorEvent = (value: string, filenames: string[]) => ({
      exception: { values: [exception(value, filenames)] },
    })

    const APP = 'https://app.example.com/assets/index.js'
    const GTM = 'https://www.googletagmanager.com/gtm.js'

    it.each([
      'chrome-extension://abc/content.js',
      'moz-extension://abc/content.js',
    ])('drops errors raised by a browser extension (%s)', async filename => {
      const beforeSend = await getBeforeSend()

      expect(beforeSend(errorEvent('TypeError', [filename]))).toBeNull()
    })

    it.each([
      'https://www.googletagmanager.com/gtm.js',
      'https://connect.facebook.net/en_US/fbevents.js',
      'https://www.google-analytics.com/analytics.js',
    ])('drops errors raised by a third-party script (%s)', async filename => {
      const beforeSend = await getBeforeSend()

      expect(beforeSend(errorEvent('TypeError', [filename]))).toBeNull()
    })

    it('keeps app errors whose message mentions "extension"', async () => {
      const beforeSend = await getBeforeSend()
      const event = errorEvent('File extension not allowed', [
        'https://app.example.com/assets/index.js',
      ])

      expect(beforeSend(event)).toBe(event)
    })

    it('keeps app errors from code named after a third party', async () => {
      const beforeSend = await getBeforeSend()
      const event = errorEvent('Map failed to load', [
        'https://app.example.com/assets/loadGoogleMaps.js',
      ])

      expect(beforeSend(event)).toBe(event)
    })

    it('keeps errors from a host that only contains a third-party name', async () => {
      const beforeSend = await getBeforeSend()
      const event = errorEvent('TypeError', [
        'https://notfacebook.com/assets/index.js',
      ])

      expect(beforeSend(event)).toBe(event)
    })

    it('keeps app errors called by a third-party script', async () => {
      const beforeSend = await getBeforeSend()
      const event = errorEvent('TypeError', [GTM, APP])

      expect(beforeSend(event)).toBe(event)
    })

    it('drops third-party errors called by app code', async () => {
      const beforeSend = await getBeforeSend()

      expect(beforeSend(errorEvent('TypeError', [APP, GTM]))).toBeNull()
    })

    it('judges a chained error by the thrown one, not by its cause', async () => {
      const beforeSend = await getBeforeSend()
      const appWithExternalCause = {
        exception: {
          values: [exception('cause', [GTM]), exception('thrown', [APP])],
        },
      }
      const externalWithAppCause = {
        exception: {
          values: [exception('cause', [APP]), exception('thrown', [GTM])],
        },
      }

      expect(beforeSend(appWithExternalCause)).toBe(appWithExternalCause)
      expect(beforeSend(externalWithAppCause)).toBeNull()
    })

    it('keeps events without a stack trace', async () => {
      const beforeSend = await getBeforeSend()
      const event = { message: 'Some message' }

      expect(beforeSend(event)).toBe(event)
    })
  })
})
