import * as Sentry from '@sentry/react'
import type { ExhaustiveDataCollection } from '@sentry/react'

const IDENTIFYING_HEADERS = {
  deny: ['forwarded', '-ip', 'remote-', 'via', '-user'],
}

// Desde o Sentry 11, o que não for configurado aqui é coletado (IP, cookies, corpos HTTP).
// A query string fica toda de fora: uma lista de chaves bloqueadas deixaria passar o parâmetro
// novo que ninguém lembrou de listar (uma busca por nome ou e-mail, por exemplo).
// O `satisfies` faz o type-check falhar quando uma versão nova trouxer uma categoria, para
// ela ser decidida antes de começar a ser coletada.
export const DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: IDENTIFYING_HEADERS, response: IDENTIFYING_HEADERS },
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  frameContextLines: 5,
} satisfies ExhaustiveDataCollection

export function initSentry() {
  const dsn = import.meta.env.VITE_SENTRY_DSN
  const environment = import.meta.env.VITE_SENTRY_ENVIRONMENT || 'production'

  if (!dsn) {
    /* v8 ignore start */
    if (import.meta.env.DEV) {
      // eslint-disable-next-line no-console
      console.warn('Sentry DSN não configurado')
    }
    /* v8 ignore stop */
    return
  }

  Sentry.init({
    dsn,
    environment,
    dataCollection: DATA_COLLECTION,
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration({
        maskAllText: true,
        blockAllMedia: true,
      }),
    ],

    // Performance Monitoring
    /* v8 ignore next 2 */
    tracesSampleRate:
      Number(import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE) || 1.0,

    // Session Replay
    /* v8 ignore start */
    replaysSessionSampleRate:
      Number(import.meta.env.VITE_SENTRY_REPLAYS_SESSION_SAMPLE_RATE) || 0.1,
    replaysOnErrorSampleRate:
      Number(import.meta.env.VITE_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE) || 1.0,
    /* v8 ignore stop */

    // Filtrar erros irrelevantes
    // eslint-disable-next-line complexity
    beforeSend(event, hint) {
      // Ignorar erros de extensões do browser
      if (
        event.exception?.values?.[0]?.value?.includes('extension') ||
        /* v8 ignore next */
        event.exception?.values?.[0]?.value?.includes('chrome-extension')
      ) {
        return null
      }

      // Ignorar erros de scripts externos (ads, analytics, etc)
      const error = hint.originalException
      if (error instanceof Error && error.stack) {
        if (
          error.stack.includes('google') ||
          error.stack.includes('facebook') ||
          error.stack.includes('analytics')
        ) {
          return null
        }
      }

      return event
    },
  })
}
