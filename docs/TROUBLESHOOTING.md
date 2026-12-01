# Troubleshooting

Log de erros, conflitos e comportamentos inesperados encontrados durante o desenvolvimento, com causa raiz e solução. Consultar antes de depurar um problema — é comum que os mesmos erros se repitam em contextos diferentes.

Formato de cada entrada: título com o sintoma, **Data**, **Sintoma**, **Causa raiz**, **Solução** e **Regra prática** (o que evita o erro da próxima vez). Quando a correção também levou a uma decisão de arquitetura, linkar a entrada do [DECISIONS](DECISIONS.md).

---

## `setup-github.mjs` mostra o JSON cru do GitHub na mensagem de erro

**Data**: 2026-12-01

**Sintoma**: em vez da mensagem, o passo que falhava imprimia
`{"message":"Secret scanning is not available for this repository.",...,"status":"422"}gh: ...`.

**Causa raiz**: o `describeError` juntava stdout e stderr e tentava ler a primeira linha como JSON.
O `gh api` escreve o corpo JSON no stdout sem quebra de linha no fim, então a primeira linha era o
JSON grudado no resumo do stderr, e o `JSON.parse` falhava. O "não se aplica" continuava
funcionando só porque o regex procurava a frase no texto inteiro.

**Solução**: ler o stdout sozinho como JSON e, sem JSON, a primeira linha do stderr
(`scripts/lib/github-errors.mjs`, com testes). Ver o DECISIONS de 2026-12-01.

**Regra prática**: teste de código que lê saída de outro programa usa a saída real, copiada de
uma execução, e não um formato imaginado.

---
