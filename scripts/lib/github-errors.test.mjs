import { describe, expect, it } from 'vitest'

import { describeError, isNotApplicable } from './github-errors.mjs'

// Mesmo formato do erro do execFileSync quando o `gh api` sai com código diferente de zero.
function ghError(status, message) {
  return {
    stdout: JSON.stringify({ message, status: String(status) }),
    stderr: `gh: ${message} (HTTP ${status})\n`,
  }
}

const RULESET_ON_FREE_PRIVATE =
  'Upgrade to GitHub Pro or make this repository public to enable this feature.'
const CODEQL_OFF =
  'Code scanning is not enabled for this repository. Please enable code scanning in the repository settings.'

describe('describeError', () => {
  it('usa a mensagem do corpo JSON da resposta', () => {
    expect(describeError(ghError(403, RULESET_ON_FREE_PRIVATE))).toBe(
      RULESET_ON_FREE_PRIVATE
    )
  })

  it('cai para a primeira linha do stderr quando não há JSON', () => {
    expect(
      describeError({ stdout: '', stderr: 'gh: Not Found (HTTP 404)\nmais' })
    ).toBe('gh: Not Found (HTTP 404)')
  })

  it('usa error.message quando o processo não deixou saída', () => {
    expect(describeError({ message: 'spawn gh ENOENT' })).toBe(
      'spawn gh ENOENT'
    )
  })
})

describe('isNotApplicable', () => {
  it('aceita o 403 do ruleset em repositório privado no plano gratuito', () => {
    expect(isNotApplicable(ghError(403, RULESET_ON_FREE_PRIVATE))).toBe(true)
  })

  it('aceita o 403 do CodeQL desligado', () => {
    expect(isNotApplicable(ghError(403, CODEQL_OFF))).toBe(true)
  })

  it('aceita o 422 do secret scanning sem Advanced Security', () => {
    expect(
      isNotApplicable(
        ghError(422, 'Secret scanning is not available for this repository.')
      )
    ).toBe(true)
  })

  it('recusa um 403 de token sem permissão: é falha de verdade', () => {
    expect(
      isNotApplicable(ghError(403, 'Resource not accessible by integration'))
    ).toBe(false)
  })

  it('recusa a mensagem conhecida com outro status', () => {
    expect(isNotApplicable(ghError(409, RULESET_ON_FREE_PRIVATE))).toBe(false)
  })

  it('recusa um erro sem status HTTP', () => {
    expect(isNotApplicable({ message: 'spawn gh ENOENT' })).toBe(false)
  })
})
