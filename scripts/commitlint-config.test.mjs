import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const COMMITLINT = path.resolve('node_modules/.bin/commitlint')

const passes = (config, message) =>
  spawnSync(COMMITLINT, ['--config', config], { input: `${message}\n` })
    .status === 0

describe('commitlint do título do PR (commitlint.pr-title.config.js)', () => {
  const prTitle = message => passes('commitlint.pr-title.config.js', message)

  it('aceita um título no padrão, já com o (#N) do merge', () => {
    expect(prTitle('feat: add login form (#42)')).toBe(true)
  })

  it.each([
    'Revert arbitrary text (#42)',
    'Merge branch main (#42)',
    'fixup! qualquer coisa (#42)',
    'Automatic merge went well (#42)',
  ])('recusa %j, que os ignorados padrão deixariam passar', message => {
    expect(prTitle(message)).toBe(false)
  })

  it('mantém o limite de 72 caracteres da config base: 72 passa, 73 não', () => {
    const titleWithLength = length =>
      `feat: ${'x'.repeat(length - 'feat:  (#42)'.length)} (#42)`

    expect(titleWithLength(72)).toHaveLength(72)
    expect(prTitle(titleWithLength(72))).toBe(true)
    expect(prTitle(titleWithLength(73))).toBe(false)
  })
})

describe('commitlint do hook commit-msg (commitlint.config.js)', () => {
  it('deixa passar a mensagem que o próprio git escreve num merge', () => {
    expect(
      passes('commitlint.config.js', "Merge branch 'main' into feat/x")
    ).toBe(true)
  })
})
