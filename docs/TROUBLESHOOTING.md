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

**Regra prática**: CI vermelho no audit sem mudança de dependência é alerta novo, não defeito do
PR. Corrigir numa branch própria, com o diff do tamanho da correção, e atualizar a branch do PR
depois do merge.

---
