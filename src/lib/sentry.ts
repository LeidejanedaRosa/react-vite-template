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

const BROWSER_EXTENSION_SCHEMES = ['chrome-extension://', 'moz-extension://']

const EXTERNAL_SCRIPT_ORIGINS = [
  'google-analytics.com',
  'googletagmanager.com',
  'doubleclick.net',
  'facebook.com',
  'facebook.net',
]

function isExternalOrigin(filename: string): boolean {
  try {
    const { hostname } = new URL(filename)
    const host = hostname.toLowerCase()
    return EXTERNAL_SCRIPT_ORIGINS.some(
      origin => host === origin || host.endsWith('.' + origin)
    )
  } catch {
    return false
  }
}

type SampleRateVariable =
  | 'VITE_SENTRY_TRACES_SAMPLE_RATE'
  | 'VITE_SENTRY_REPLAYS_SESSION_SAMPLE_RATE'
  | 'VITE_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE'

/**
 * Taxa de 0 a 1. O 0 é uma taxa ("não amostrar nada"), não um valor ausente: `Number(x) || padrão`
 * transformava o 0 no padrão. Um valor fora de 0 a 1 mantém o padrão, com aviso, em vez de quebrar
 * o app por causa do próprio monitoramento.
 */
function sampleRate(variable: SampleRateVariable, fallback: number): number {
  const raw = import.meta.env[variable]
  if (raw === undefined || raw.trim() === '') return fallback
  const rate = Number(raw)
  if (Number.isFinite(rate) && rate >= 0 && rate <= 1) return rate
  // eslint-disable-next-line no-console
  console.warn(
    `${variable}="${raw}" não é uma taxa de 0 a 1; usando ${fallback}.`
  )
  return fallback
}

const isOutsideApp = (filename: string) =>
  BROWSER_EXTENSION_SCHEMES.some(scheme => filename.startsWith(scheme)) ||
  isExternalOrigin(filename)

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

    tracesSampleRate: sampleRate('VITE_SENTRY_TRACES_SAMPLE_RATE', 1),
    replaysSessionSampleRate: sampleRate(
      'VITE_SENTRY_REPLAYS_SESSION_SAMPLE_RATE',
      0.1
    ),
    replaysOnErrorSampleRate: sampleRate(
      'VITE_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE',
      1
    ),

    // Descarta o que não é erro do app: extensões do navegador e scripts de terceiros. Decide
    // pelo arquivo do frame que lançou o erro, não por palavras na mensagem, para não descartar
    // um erro do app que só mencione "extension" ou "google". O Sentry ordena da causa para o
    // erro lançado e, na pilha, de quem chamou para quem lançou: vale o último de cada lista.
    // Assim um erro do app chamado por um script externo, ou com causa externa, chega ao Sentry.
    beforeSend(event) {
      const values = event.exception?.values ?? []
      const frames = values[values.length - 1]?.stacktrace?.frames ?? []
      const filenames = frames.flatMap(frame =>
        frame.filename ? [frame.filename] : []
      )
      const origin = filenames[filenames.length - 1]

      if (origin && isOutsideApp(origin)) return null

      return event
    },
  })
}
