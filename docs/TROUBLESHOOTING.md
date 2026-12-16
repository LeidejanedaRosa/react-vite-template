# Troubleshooting

Log de erros, conflitos e comportamentos inesperados encontrados durante o desenvolvimento, com causa raiz e solução. Consultar antes de depurar um problema — é comum que os mesmos erros se repitam em contextos diferentes.

Formato de cada entrada: título com o sintoma, **Data**, **Sintoma**, **Causa raiz**, **Solução** e **Regra prática** (o que evita o erro da próxima vez). Quando a correção também levou a uma decisão de arquitetura, linkar a entrada do [DECISIONS](DECISIONS.md).

---

## Teste passa mesmo com o defeito que ele deveria pegar (`window.location` trocado por outro teste)

**Data**: 2026-12-15

**Sintoma**: o teste novo do `ErrorBoundary` ("o relatório não leva a busca do endereço") passava
também com o defeito de volta no código (`url: window.location.href` no contexto). A prova inversa
não falhou.

**Causa raiz**: um teste anterior do mesmo arquivo, o do botão "Recarregar página", trocava o
`window.location` por `{ reload }` com `Object.defineProperty` e nunca devolvia o original. Daí em
diante, `window.location.href` era `undefined` e o `history.replaceState` não mudava nada. O
`JSON.stringify` descarta campos `undefined`, então o contexto nunca tinha a busca, com ou sem o
defeito. O resultado dependia da ordem dos testes.

**Solução**: o teste do botão passou a usar `vi.stubGlobal('location', { reload })`, e o arquivo
ganhou `afterEach(() => vi.unstubAllGlobals())`, que devolve o original depois de cada teste.

**Regra prática**: global trocado num teste (como `window.location` ou `matchMedia`) se troca por
uma ferramenta do Vitest que sabe desfazer a troca, nunca com `Object.defineProperty` solto. Cada
uma tem o seu desfazer:

```
vi.stubGlobal('location', ...)      →  vi.unstubAllGlobals()
vi.spyOn(window, 'matchMedia')      →  vi.restoreAllMocks() (ou mockRestore() no espião)
```

O `unstubAllGlobals` não desfaz espião, e o `restoreAllMocks` não desfaz `stubGlobal`. E todo teste
novo passa pela prova inversa: um teste que nunca falhou não provou nada.

---

## Commit levou um arquivo que não estava em stage

**Data**: 2026-12-12

**Sintoma**: `git show --stat` (ou o diff do PR) mostra no commit um arquivo que você não colocou
em stage. O hook passou sem aviso.

**Causa raiz**: o arquivo mudou enquanto o `pre-commit` rodava, quase sempre porque o editor salvou
(salvamento automático ou formatar ao salvar). Desde a 17.6, o `lint-staged` faz `git add` de todo
arquivo rastreado que mudou durante as tarefas, não só dos que estavam em stage. É um risco aceito
de propósito (ver [DECISIONS](DECISIONS.md), 2026-12-12).

**Solução**, antes do push. Duas regras valem para as duas receitas abaixo:

- se um comando falhar (o hook recusar o commit, por exemplo), pare e resolva antes de seguir: os
  passos seguintes contam que o anterior deu certo;
- se o próprio intruso tiver mudança sua em andamento, além da que entrou no commit, termine e
  commite essa mudança antes de começar. Senão o `pop` final recusa, porque a receita já mexeu no
  arquivo. Nada se perde (o stash continua guardado), mas desfazer à mão dá mais trabalho.

Quando o intruso está no **último** commit:

```bash
git stash                                                         # guarda o seu trabalho, em stage e fora dele
git restore --source=HEAD~1 --staged --worktree <arquivo-a-mais>  # volta o intruso à versão anterior
git commit --amend --no-edit                                      # refaz o commit sem ele, com o hook
git diff HEAD~1 HEAD -- <arquivo-a-mais>                          # precisa sair vazio: o intruso saiu
git restore --source=HEAD@{1} --worktree <arquivo-a-mais>         # a mudança dele volta, fora do stage
git stash pop --index                                             # devolve o seu trabalho, com o stage como estava
```

- Por que voltar o intruso também no arquivo (`--worktree`) e não só no stage: com a mudança dele
  fora do stage durante o hook, o `lint-staged` pode falhar com "Failed to restore unstaged
  changes": a 17.7 recusa reaplicar a parte de fora quando ela fica perto do que uma tarefa formatou
  (ver [DECISIONS](DECISIONS.md), 2026-12-12). O `HEAD@{1}` é o commit de antes do `--amend`, pelo
  reflog: é de lá que a mudança volta.
- Se o `git stash` disser `No local changes to save`, pule o último passo: o `pop` traria um stash
  antigo. O `git stash` guarda o stage e o resto em separado, e o `--index` devolve cada um ao seu
  lugar. Tirar os arquivos do stage com `git restore --staged` não serve: se a parte de fora mexe
  nas mesmas linhas, a versão que estava em stage se perde.
- Se o `git diff` mostrar só formatação, o hook formatou a versão anterior do intruso, que ainda não
  seguia o Prettier: o `lint-staged` roda em tudo o que está em stage, e o intruso restaurado está.
  É uma mudança só de formato e pode ficar no commit. A outra saída seria pular o hook, e o projeto
  não pula.
- O `--amend` mantém os pais do commit, então serve também para um commit de merge, desde que o
  outro lado do merge não tenha mexido no arquivo intruso (o `HEAD~1` é o lado da sua branch).
- Se o `stash pop` falhar, o stash continua guardado (`git stash list`) e nada se perdeu. Com
  conflito marcado no arquivo, resolva e só rode `git stash drop` depois de conferir, com
  `git diff --cached` e `git diff`, que o stage e o arquivo voltaram como estavam: o `drop` apaga a
  única cópia.
- Se o `pop` falhar sem marcar conflito ("conflicts in index. Try without --index."), quase sempre
  o intruso tinha mudança sua em andamento (a segunda regra do início). Guarde antes uma cópia do
  arquivo (`cp <arquivo-a-mais> <arquivo-a-mais>.bak`): o que você editou nele depois do
  `git stash` não está no stash nem em commit, e o passo seguinte apaga. Volte o arquivo ao commit
  (`git restore --source=HEAD --worktree <arquivo-a-mais>`) e rode
  `git stash branch recupera-trabalho`: ele cria uma branch no commit em que o stash foi feito e
  devolve o stage e o arquivo exatamente como estavam, soltando o stash só se der certo. Dali,
  trazer o trabalho para a sua branch é decisão sua, linha por linha, porque ele foi feito em cima
  do intruso. A cópia `.bak` fica fora do Git: tire dela o que precisar e apague.
- Se o `--amend` recusar porque o commit ficaria vazio (o intruso era a única mudança dele), o commit
  inteiro sobra. Tire-o e devolva a mudança ao arquivo: `git reset --soft HEAD~1`, depois
  `git restore --source=HEAD@{1} --worktree <arquivo-a-mais>` e `git stash pop --index`.

Se já houver commits depois do afetado, a receita acima não serve (ela mexe só no último). Em vez
de reescrever o histórico, faça um commit novo que desfaz só a mudança do intruso:

```bash
git stash                                                                    # guarda o seu trabalho, em stage e fora dele
git diff --binary <afetado>^1 <afetado> -- <arquivo-a-mais> | git apply -R --3way --index   # desfaz a mudança do afetado no arquivo
git diff --cached                                                            # leia: precisa desfazer só o intruso
git commit -m "revert: drop unintended file change" -m "<arquivo-a-mais>"  # o caminho vai no corpo
git restore --source=HEAD~1 --worktree <arquivo-a-mais>                      # a mudança dele volta, fora do stage
git stash pop --index                                                        # devolve o seu trabalho, com o stage como estava
```

- Por que não `rebase -i`: ele refaz os merges do caminho do zero, e o que existia só no commit de
  merge (um arquivo novo, uma resolução de conflito) some, mesmo com `--rebase-merges`. O commit
  novo não reescreve nada: o intruso continua no histórico da branch, mas sai do resultado.
- Por isso esta receita não serve para segredo. O gitleaks roda depois do `lint-staged` e barra os
  segredos que as regras dele reconhecem, mas um formato que ele não conhece passa. Se o intruso
  pode ter levado um segredo, trate a credencial como vazada: revogue e gere outra. Tirar do
  histórico não basta, porque quem já viu o commit (ou o remoto, depois do push) continua com ela.
- O `--binary` faz o `git diff` gerar um patch que o `git apply` consegue desfazer também num
  arquivo binário; sem ele, a receita falha com "cannot apply binary patch".
- O patch desfaz **tudo** o que o afetado mudou no arquivo, não só o intruso. Por isso o
  `git diff --cached` vem antes do commit. Ele pode mostrar mais do que o intruso em dois casos:
  quando o afetado é um merge (o `<afetado>^1` é o primeiro pai, e a diferença inclui o que veio do
  outro lado) e quando um commit seguinte pôs de novo o mesmo valor que o intruso tinha posto. Se
  aparecer algo além do intruso, devolva essa parte no arquivo e no stage (`git add -p`) antes de
  commitar.
- O `--3way` usa as versões inteiras do arquivo, e não só as linhas vizinhas: o patch encaixa mesmo
  que um commit seguinte tenha mexido perto. Se ele parar em conflito (um commit seguinte mexeu nas
  mesmas linhas), resolva no arquivo, rode `git add <arquivo-a-mais>` e siga do `git commit`.
- O `HEAD~1`, depois do commit novo, é o commit de antes da correção: é de lá que a mudança volta.
- O caminho do arquivo vai no corpo da mensagem (`-m` de novo), não no título: o commitlint limita o
  título a 72 caracteres, e muitos caminhos de um projeto passam de 40.
- As observações da receita de cima valem aqui: o `git stash` vazio, a formatação e o `pop` que
  falha.

**Regra prática**: não salvar arquivos enquanto o commit roda, e conferir `git show --stat` depois
de cada commit. O gitleaks, que roda depois do `lint-staged`, barra no intruso os segredos que as
regras dele reconhecem, não qualquer segredo (ver a Solução).

---

## Passo `run:` em container passa mesmo com o primeiro comando do pipe falhando

**Data**: 2026-12-01

**Sintoma**: na revisão do PR #47, o CodeRabbit apontou que a conferência da imagem do Playwright
passaria se o `playwright install --dry-run` falhasse. Simulado localmente: comando falhando e saída
sem nenhuma pasta saíam os dois com exit 0.

**Causa raiz**: sem `shell:`, um passo `run:` dentro de `container:` roda em `sh -e {0}` (dash), e
não em bash como no runner. O `-e` não enxerga a falha do primeiro comando de um pipe (falta o
`pipefail`), então o `sed` recebia nada, a lista de pastas ficava vazia, e "nenhuma pasta ausente"
virava sucesso.

**Solução**: `shell: bash` no passo, que o GitHub roda com `bash -eo pipefail`. A saída do dry-run
é guardada numa variável antes do `sed`, e uma lista vazia de pastas falha com mensagem própria.
Testados os quatro casos (ok, tag errada, dry-run falhando, saída sem pastas).

**Regra prática**: num job com `container:`, conferir no log a linha `shell:` de cada passo. Passo
com pipe ou sintaxe de bash (`<<<`, `+=`, `[[ ]]`) declara `shell: bash`. E uma checagem que passa
com a lista vazia precisa falhar quando não há nada para conferir.

---

## E2E levando 30 minutos no `playwright install --with-deps`

**Data**: 2026-12-01

**Sintoma**: o job "E2E (chromium, firefox, webkit)" variava de 4 a 35 minutos sem mudança de
código, e às vezes falhava no `apt`, antes de qualquer teste rodar.

**Causa raiz**: o `--with-deps` instala as bibliotecas do sistema pelo `apt`, e o espelho do Ubuntu
usado pelo runner às vezes fica lento. No run mais lento, o `apt` baixou 139 MB a 77 kB/s (30 min),
e os navegadores, de outro servidor, chegaram em 13 s.

**Solução**: o job passou a rodar na imagem oficial do Playwright, que já traz as duas coisas (ver
DECISIONS, "E2E na imagem oficial do Playwright").

**Regra prática**: antes de otimizar um passo lento, abrir o log e ver qual parte dele gasta o
tempo. Aqui, o cache óbvio (navegadores) economizaria 13 s de 30 minutos. Para medir vários runs de
uma vez, `gh run view <id> --json jobs` traz início e fim de cada passo.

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
