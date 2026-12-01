# Troubleshooting

Log de erros, conflitos e comportamentos inesperados encontrados durante o desenvolvimento, com causa raiz e solução. Consultar antes de depurar um problema — é comum que os mesmos erros se repitam em contextos diferentes.

Formato de cada entrada: título com o sintoma, **Data**, **Sintoma**, **Causa raiz**, **Solução** e **Regra prática** (o que evita o erro da próxima vez). Quando a correção também levou a uma decisão de arquitetura, linkar a entrada do [DECISIONS](DECISIONS.md).

---

## CI quebrado no `pnpm audit` sem mudança de código: `cross-spawn` crítico

**Data**: 2026-12-01

**Sintoma**: o job "Dependências e segredos" do PR #37, que só mexia em `scripts/` e na
documentação, falhou em 10 s no `pnpm audit --audit-level high`: `cross-spawn >=7.0.0 <7.1.0`,
severidade crítica (GHSA-ghv9-86vm-4v8m).

**Causa raiz**: o alerta foi publicado depois do último CI verde. O `pnpm audit` consulta a base de
alertas do dia, então o mesmo lockfile que passava ontem reprova hoje, inclusive na `main`. O
`cross-spawn` só entra pelo `eslint` (desenvolvimento), mas o passo barra pela severidade.

**Solução**: entrada do `cross-spawn` no `pnpm-lock.yaml` trocada à mão para a 7.1.2 (as
dependências são as mesmas da 7.0.6). O `pnpm update cross-spawn --depth Infinity` resolvia o
alerta, mas trocava também o `@babel/runtime` do `@testing-library/dom`, sem relação. Validado com
`pnpm install --frozen-lockfile`, `pnpm why cross-spawn`, `pnpm audit` zerado e lint. O mesmo
alerta quebrou o career-tech-agent no mesmo dia, corrigido do mesmo jeito.

**Regra prática**: antes de culpar o PR, rodar o mesmo `pnpm audit` na `main`. Se ela também
reprova com o mesmo advisory (GHSA), é alerta novo: corrigir numa branch própria, com o diff do
tamanho da correção, e atualizar a branch do PR depois do merge. Se só o PR reprova, a causa está
nele (dependência ou nível do audit).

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
