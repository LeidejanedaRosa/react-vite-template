// Erros do `gh api`: o corpo JSON da resposta vem no stdout, sem quebra de linha no fim, e o
// resumo "(HTTP 403)" no stderr. Por isso os dois são lidos separados, nunca concatenados.

export function describeError(error) {
  try {
    const message = JSON.parse(`${error.stdout ?? ''}`).message
    if (message) return message
  } catch {
    // Sem corpo JSON: o resumo do stderr descreve o erro.
  }
  return `${error.stderr ?? ''}`.trim().split('\n')[0] || error.message
}

// Recusas que significam "este recurso não existe para este repositório": secret scanning e
// CodeQL sem Advanced Security, ruleset em repositório privado no plano gratuito. Qualquer outro
// erro, inclusive um 403 de token sem permissão, é falha de verdade.
const NOT_APPLICABLE_STATUS = [403, 422]
const NOT_APPLICABLE_MESSAGE =
  /advanced security|not available|not supported|not enabled|no supported languages|upgrade to github pro/i

export function isNotApplicable(error) {
  const status = Number(/\(HTTP (\d{3})\)/.exec(`${error.stderr ?? ''}`)?.[1])

  return (
    NOT_APPLICABLE_STATUS.includes(status) &&
    NOT_APPLICABLE_MESSAGE.test(describeError(error))
  )
}
