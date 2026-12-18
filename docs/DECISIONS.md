# Decisões de Projeto

Registro de decisões de tooling, configuração e arquitetura com contexto, alternativas rejeitadas e raciocínio. Atualizar sempre que uma decisão relevante for tomada.

---

## 2026-12-18 — Sentry: taxa 0 vale, e o filtro do `beforeSend` olha o frame que lançou o erro

**Contexto**: o faladoria-web corrigiu dois defeitos no `sentry.ts` dele (DECISIONS de lá,
2026-12-11), e a regra é que melhoria achada num projeto volta para o template. No template, os
dois continuavam:

```
trecho                              o que acontecia
Number(env) || 1.0                  taxa 0 ("não amostrar") virava 1.0: tracing em 100%
value.includes('extension')         "File extension not allowed" era descartado
stack.includes('google')            erro do app em loadGoogleMaps.js era descartado
```

**Decisão**:

- `sampleRate(variável, padrão)`: vazio usa o padrão; um número de 0 a 1 é usado como veio,
  inclusive o 0; qualquer outra coisa mantém o padrão e avisa no console com o nome da variável.
  Monitoramento mal configurado não derruba o app.
- `beforeSend` decide pelo `filename` do frame que lançou o erro: esquema de extensão
  (`chrome-extension://`, `moz-extension://`) ou domínio de terceiro conhecido, comparado por
  igualdade ou subdomínio (`connect.facebook.net` casa com `facebook.net`, `notfacebook.com` não).
  A mensagem do erro não entra na decisão.
- Qual frame: o Sentry ordena `exception.values` da causa para o erro lançado, e os `frames` de
  quem chamou para quem lançou ([Chained Exceptions e Stack Trace Interface](https://develop.sentry.dev/sdk/telemetry/errors/)).
  Vale o último frame com arquivo do último valor:

  ```
  values  [causa (GTM)]  [lançado: frames  gtm.js → index.js]
                                                    ^ origem: app, o erro chega ao Sentry
  ```

  Olhar qualquer frame descartaria o erro do app chamado por um script externo (um callback do
  GTM); olhar o primeiro valor julgaria a causa no lugar do erro (achados do CodeRabbit no PR #65).

- Testes de regra para cada defeito acima, mais o domínio que só contém o nome de um terceiro.
  Prova inversa com cinco mutações (voltar ao `||`, filtrar por palavra na mensagem, tirar a checagem
  de extensão, comparar domínio por "contém", aceitar só domínio exato): todas pegas. Depois, mais
  três para a origem (primeiro valor, qualquer frame, primeiro frame): todas pegas.

**Alternativas rejeitadas**:

- Lista de terceiros maior (`analytics`, `ads`...): cada entrada genérica descarta erro legítimo de
  quem tem esse nome no domínio. A lista cobre os scripts que um site comum carrega; um filho
  acrescenta os dele.
- Lançar erro com taxa inválida: o app quebraria por causa do próprio monitoramento.

---

## 2026-12-15 — Endereço da página fora do Sentry: `ErrorBoundary` e `urlQueryParams: false`

**Contexto**: no faladoria-web, o CodeRabbit apontou que o `DATA_COLLECTION` (entrada de
2026-12-14) não cobre o que o nosso código põe no evento à mão. O `ErrorBoundary` gravava
`window.location.href` no contexto `errorInfo`, com a query string inteira. O template tinha a mesma
linha. Ao trazer a correção, o CodeRabbit apontou um segundo caminho, desta vez do próprio SDK.
Conferido com o SDK 11.27.0 real, sem mock, no endereço `/contas?busca=ana%40exemplo.com&client-ip=…`:

```
config                             request.url e breadcrumbs        contexto errorInfo.url
urlQueryParams: { deny: [...] }    ?busca=ana%40exemplo.com          a URL inteira
(o template até aqui)              &client-ip=[Filtered]
urlQueryParams: false              /contas, sem query                a URL inteira
(o faladoria-web)
```

A lista de bloqueio troca só o valor das chaves que casam com um termo (`-ip`, `forwarded`...). A
`busca` não casa com nenhum, e o nome ou e-mail digitado chegava ao Sentry por dois caminhos.

**Decisão**:

- `urlQueryParams: false`: nenhum parâmetro da URL vai ao Sentry. Origem e caminho continuam. Os
  cabeçalhos seguem com a lista de chaves que identificam (`IDENTIFYING_HEADERS`).
- O campo `url` saiu do contexto do `ErrorBoundary`, em vez de ter a query limpa: ele repetia o
  `request.url`, que agora o SDK manda sem a query.
- O caminho do Sentry no `ErrorBoundary` perdeu o `/* v8 ignore */` e ganhou um teste: em produção,
  com `?busca=` no endereço, o erro é reportado e o contexto não leva a busca. Conferido nos dois
  sentidos: com o campo de volta o teste falha, e fora de produção (nada reportado) também. O teste
  do `DATA_COLLECTION` exige `urlQueryParams: false` e falha com a lista de bloqueio de volta.

Regra para os filhos: dado posto à mão no Sentry (`setContext`, `setExtra`, `setTag`, `setUser`) não
passa pelo `DATA_COLLECTION`. Quem acrescentar um desses decide ali mesmo o que pode ir.

**Alternativas rejeitadas**:

- Limpar a query e manter o campo: um campo duplicado é uma segunda porta para cuidar.
- Filtrar os contextos no `beforeSend`: pegaria só os nomes de campo que alguém lembrasse de listar.
- Pôr `busca` na lista de bloqueio da query: cada filtro novo com dado pessoal teria de ser lembrado,
  e o esquecimento vazaria em silêncio. Uma lista de permissão (`allow`) teria o mesmo custo de
  manutenção, para um ganho pequeno: ver os parâmetros do filtro no relatório de erro.

---

## 2026-12-14 — Sentry 8 → 11, com a coleta de dados declarada

**Contexto**: o Dependabot abriu o PR #56 (`@sentry/react` 8.55 → 11). Lint, tipos, testes e build
passavam, mas o guia de migração do Sentry 11 traz uma mudança de comportamento que o CI não vê: o
`sendDefaultPii` deu lugar ao `dataCollection`, e o padrão inverteu. Na v10, o que não era
configurado não era coletado; na v11, é.

| Categoria                  | Sentry 8–10, padrão         | Sentry 11, sem configurar |
| -------------------------- | --------------------------- | ------------------------- |
| Dados do usuário (IP)      | não                         | sim                       |
| Cookies                    | não                         | sim                       |
| Corpo das requisições HTTP | não (só o tamanho)          | todos                     |
| Cabeçalhos HTTP            | sim, sem os que identificam | sim, todos                |

Para o template, seria coletar sem decidir. Para um filho como o faladoria-web, com relatos de
saúde de usuários do SUS (dado sensível na LGPD), seria mandar esses relatos ao Sentry no corpo das
requisições. O PR #56 foi recusado e a atualização feita aqui.

**Decisão**:

- `@sentry/react` 11, em `dependencies`: estava em `devDependencies`, mas roda em produção.
- `DATA_COLLECTION` em `src/lib/sentry.ts`, com **todas** as categorias restritivas, inclusive as de
  servidor (`genAI`, `mcp`, `databaseQueryData`, `queues`) que o navegador não usa hoje: se um filho
  ligar uma integração dessas, ela já nasce sem coletar. Os cabeçalhos e a query string seguem a
  lista de chaves que identificam (`forwarded`, `-ip`, `remote-`, `via`, `-user`) que o guia indica
  para manter o comportamento da v10. `stackFrameVariables` desligado: variável local pode conter
  dado do usuário.
- `satisfies ExhaustiveDataCollection`: o tipo do próprio Sentry exige todas as chaves. Uma versão
  nova que traga uma categoria quebra o `type-check` até alguém decidir sobre ela, em vez de ela
  nascer coletando. Conferido: sem a chave `mcp`, o `type-check` falha; com uma chave inventada,
  também.
- Testes de regra: o `init` recebe o `DATA_COLLECTION`; usuário, cookies, corpos e variáveis
  locais desligados; as chaves que identificam fora de cabeçalhos e query string; e nenhuma
  categoria ligada por inteiro (`true`), percorrendo a configuração toda. Cada um foi conferido
  ligando a categoria correspondente e vendo o teste falhar.

O resto da migração não afeta o template: as APIs usadas (`init`, `browserTracingIntegration`,
`replayIntegration`, `withScope`, `captureException`) continuam, e o mínimo de React subiu para o 17
(o template usa o 19). O tamanho baixado ficou igual (81,90 → 81,94 kB gzip): o Sentry 11 dividiu o
código entre os chunks de outro jeito. O `SETUP-GUIDE.md` deixou de repetir a configuração (estava
na API do Sentry 7, com `new Sentry.Replay()`) e passou a apontar para o `src/lib/sentry.ts`.

**Alternativas rejeitadas**:

- Mergear o #56 como veio: o CI verde não mostra a mudança de coleta.
- Configurar só as categorias do navegador: uma integração nova num filho cairia no padrão
  permissivo sem ninguém notar.
- Ficar no Sentry 8: adia a decisão e acumula três majors para a próxima vez.

---

## 2026-12-14 — Exemplos de import nos docs fora do Prettier

**Contexto**: o PR do Dependabot que leva o `@trivago/prettier-plugin-sort-imports` de 6.0.3 para
6.1.2 (#52, depois #60) reprovou no `format:check`. A versão 6.1 passou a ordenar os imports
também dentro dos blocos de código dos `.md`. Três docs têm um exemplo "❌ ruim / ✅ bom" num bloco
só, e o `prettier --write` move o import ruim para baixo dos bons, invertendo o que o texto ensina:

```
antes                                      depois do --write (6.1.2)
// ❌ Evite imports relativos profundos     // ❌ Evite imports relativos profundos
import { Button } from '../../../...'      // ✅ Use aliases configurados
// ✅ Use aliases configurados              import { Button } from '@/components/ui'
import { Button } from '@/components/ui'                ...
                                           import { Button } from '../../../...'
```

**Decisão**: `<!-- prettier-ignore -->` antes de cada um dos três blocos (`CONTRIBUTING.md`,
`FOLDER-STRUCTURE.md`, `SETUP-GUIDE.md`). A marcação diz o que o bloco é: um exemplo que mostra o
código errado de propósito. Ela vale com as duas versões do plugin, por isso entra na `main` antes
da atualização, e o PR do Dependabot fica só com a dependência. Conferido com o plugin 6.1.2: sem a
marcação, 3 avisos; com ela, o `format:check` do repositório inteiro passa.

Um exemplo novo de "import errado" nos docs precisa da mesma marcação, e nada a exige: o
`pre-commit` roda o `prettier --write` nos `.md` em stage (`.lintstagedrc.json`), então um exemplo
sem marcação é reordenado e entra no commit já "formatado", e o `format:check` do CI não tem o que
apontar. Quem escreve o exemplo põe a marcação, e quem revisa confere no diff se o bloco ❌ ficou
onde estava.

**Alternativas rejeitadas**:

- Rodar o `prettier --write` nos três arquivos: passa no CI, mas os docs passam a ensinar o
  contrário.
- Tirar o plugin dos `.md` com `overrides`: valeria para todos os blocos de todos os docs,
  inclusive os que devem seguir a ordem de imports do projeto. A marcação atinge só os exemplos
  que mostram o errado.
- Separar "❌" e "✅" em dois blocos: os exemplos perdem o contraste lado a lado, e um bloco ❌ com
  imports fora de ordem continuaria precisando da marcação.

---

## 2026-12-12 — lint-staged 17.7, sem a trava da 17.6

**Contexto**: a trava em `~17.5.1` (entrada de 2026-12-01) evitava um risco da 17.6: pôr no commit
qualquer arquivo rastreado que mude durante o hook. Ao subir o faladoria-web para a 17.7.0, o
CodeRabbit pediu para conferir se o stage era preservado, e o teste achou um risco do lado oposto,
na própria 17.5.1: a [issue #1878](https://github.com/lint-staged/lint-staged/issues/1878). Num
arquivo com parte em stage e parte fora, o patch da parte de fora era salvo sem contexto
(`--unified=0`). Quando o Prettier mudava a contagem de linhas acima dela, a parte de fora voltava
no lugar errado, e o hook saía com 0. A 17.7.0 corrigiu ancorando o patch com 3 linhas de contexto.

Os dois riscos, reproduzidos com o mesmo `.lintstagedrc.json`:

| Cenário                                                                  | 17.5.1                                     | 17.7.0                               |
| ------------------------------------------------------------------------ | ------------------------------------------ | ------------------------------------ |
| Arquivo rastreado muda durante o hook (o editor salva)                   | fica fora do commit                        | **entra no commit**                  |
| Parte em stage e parte fora; o Prettier quebra uma linha longa em várias | **linha de fora no meio do array**, exit 0 | o hook falha, avisa e não perde nada |

O `--hide-unstaged` da 17.7.0 não evita o primeiro: o arquivo salvo durante o hook entrou do mesmo
jeito.

**Decisão**: `lint-staged` `^17.7.0`, e sai o `ignore >=17.6.0` do `dependabot.yml`.

**Raciocínio**: os dois riscos são raros e nenhum perde trabalho. A diferença é onde o erro vai
parar:

```
17.7  arquivo a mais no commit   →  aparece no git show --stat, no diff do PR e no CodeRabbit;
                                    desfaz antes do push (ver abaixo)
17.5  código fora do lugar na    →  só aparece se alguém rodar o type-check ou reparar no editor
      cópia local
```

O primeiro passa por três revisões antes da `main`, e o segundo por nenhuma. Desfazer não é só um
`--amend`, que refaria o commit com o mesmo stage. Primeiro volta-se o intruso à versão do commit
anterior (`git restore --source=HEAD~1 --staged --worktree <arquivo>`), depois `git commit --amend
--no-edit`, e por fim a mudança dele volta ao arquivo, fora do stage, a partir do commit de antes do
`--amend` (`git restore --source=HEAD@{1} --worktree <arquivo>`). A receita completa (trabalho em
andamento, formatação, commit de merge, commit que não é o último) está no
[TROUBLESHOOTING](TROUBLESHOOTING.md), "Commit levou um arquivo que não estava em stage". Sem o
`ignore`, os PRs de segurança do `lint-staged` voltam a ser abertos (era o custo registrado na
entrada de 2026-12-10).

**O caminho do segredo (achado pelo CodeRabbit no faladoria-web#114)**: as três revisões vêm
depois do push. O `pre-commit` rodava o gitleaks **antes** do `lint-staged`, então um arquivo que
entrava no stage pelo efeito da 17.6+ escapava da varredura local; o `pre-push` não varre nada, e
o gitleaks do CI só roda com o segredo já no GitHub. Reproduzido com um token falso no formato
`ghp_…`, escrito no `README.md` durante o hook: na ordem antiga, o gitleaks saiu com 0; com ele
depois do `lint-staged`, achou o token e barrou o commit. O `pre-commit` passa a rodar
`lint-staged` → gitleaks → type-check. O type-check não põe nada no stage, então fica por último.

**Alternativas rejeitadas**:

- **Ficar na 17.5.1**: troca um erro visível no histórico por um erro silencioso na cópia local, e
  mantém o Dependabot sem PR de segurança para o pacote.
- **Cada repositório numa versão**: o template existe para os projetos nascerem com a decisão já
  tomada; divergir dele no primeiro projeto que sobe a versão esvazia isso.

---

## 2026-12-10 — Título do PR não é validado nos PRs do Dependabot

**Contexto**: o PR #42, aberto pelo Dependabot em 2026-12-01 com a primeira rodada agrupada, ficou
bloqueado: o check "Título do PR (Conventional Commits)" reprovou.

```
chore(deps-dev): bump the minor-and-patch group across 1 directory with 7 updates (#42)
└──────────────────────── 87 caracteres; o limite é 72 ───────────────────────────┘
```

O texto vem do Dependabot e só o prefixo é configurável. Renomear o grupo não resolve: o trecho
fixo ("bump the … group across 1 directory with N updates") já passa do limite sozinho. Achado
pelo CodeRabbit no PR #89 do portfolio, ao levar o `dependabot.yml` para os outros repositórios.

**Decisão**: o job do `pr-title.yml` roda só quando o autor do PR não é o `dependabot[bot]`. O
GitHub conta job pulado como verde, então o check obrigatório do ruleset continua satisfeito.

- O que o job deixa de conferir é o que nós mesmos configuramos: o tipo e o escopo do título do
  Dependabot vêm de `commit-message` no `dependabot.yml`.
- Os merge commits do Dependabot na `main` passam dos 72 caracteres. É o custo aceito.
- O filtro olha quem abriu o PR, e não o texto do título: um PR de pessoa com "bump" no título
  continua sendo validado.

Junto, uma limitação do `ignore` do `lint-staged` (`>=17.6.0`), também apontada pelo CodeRabbit:
ele vale para os PRs de segurança, além dos de versão. Uma falha corrigida só na 17.6 ou depois
não ganha PR automático. O alerta do Dependabot continua aparecendo, qualquer que seja a
gravidade; o `pnpm audit --audit-level high` do CI barra o merge só quando ela é alta ou crítica.
Registrado no próprio `dependabot.yml`.

**Alternativas rejeitadas**:

- Validar o Dependabot com uma segunda config do commitlint, sem limite de tamanho: continuaria
  conferindo tipo e escopo, mas são duas configs para manter, e o tipo e o escopo já saem da
  nossa config.
- Editar o título à mão antes de cada merge: depende de lembrar, em todos os repositórios.

---

## 2026-12-01 — lint-staged 17

**Contexto**: o template estava no lint-staged ^15, e todo projeto novo nasce dele. O
career-tech-agent já tinha passado para a 17 no mesmo dia (DECISIONS de lá, "lint-staged 17"). O
que segurava a troca era o Node: a 17 exige 22.22.1, e o mínimo do template passou a 24 ("Node
mínimo 24").

**Decisão**: `lint-staged` ~17.5.1, só com patches. A config (`.lintstagedrc.json`) não muda.

- **Por que 17.5 e não a 17.6.3, a mais nova (2026-12-04):** na revisão do PR #48, o CodeRabbit
  apontou que a 17.6 mudou o que volta ao commit depois das tarefas. Conferido no código instalado
  (`lib/gitWorkflow.js`): a 17.5.1 faz `git add` só dos arquivos que casaram com a config; a 17.6.3
  compara o diff não staged de todos os arquivos rastreados, antes e depois das tarefas, e faz
  `git add` de qualquer um que mudou. Reproduzido numa worktree: com uma tarefa editando o
  `README.md` enquanto o commit tinha só `src/probe.ts`, a 17.6.3 pôs os dois no commit, e a 17.5.1
  só o `src/probe.ts`. Na prática, basta o editor salvar outro arquivo durante o hook.
- **O Dependabot ignora `>=17.6.0`** (`.github/dependabot.yml`). Reavaliar quando sair uma versão
  que volte a limitar o `git add` aos arquivos da config.

- **Mudanças incompatíveis da 16 e da 17, conferidas:** a 16 tirou o `--shell` e trocou o `execa`
  por outro executor; a config daqui é só lista de comandos, sem shell nem funções. A 17 pede Node
  22.22.1 (mínimo 24) e Git 2.32 (local 2.43) e deixa o `yaml` opcional (a config é JSON). O que as
  tarefas corrigem volta ao commit por `git add` (a 17.0 chegou a usar `git update-index --again`,
  e a 17.0.6 voltou atrás).
- **Lockfile (36 pacotes a menos):** saem as árvores do `listr2`, do `execa` e do `micromatch`,
  mais `commander`, `chalk`, `lilconfig` e `pidtree`; entra o `tinyexec`. O `yaml` continua, marcado
  como opcional. `pnpm install --frozen-lockfile` e
  `pnpm audit` limpos.
- **Conferido numa worktree descartável, com commits reais pelo Husky:** um arquivo mal formatado
  entra no commit já formatado, sem sobra fora do stage; uma variável não usada barra o commit, e o
  arquivo volta ao estado de antes.

**Alternativas rejeitadas**:

- Esperar o PR mensal do Dependabot: a major chegaria só no próximo ciclo, e até lá todo projeto
  novo nasceria na 15.
- Ficar na 17.6.3 e aceitar o risco: é raro e se desfaz com `--amend`, mas o template passaria o
  risco para todo projeto que nasce dele.

**Raciocínio**: melhoria descoberta num projeto volta para o template, para o próximo projeto já
nascer com ela.

---

## 2026-12-01 — E2E na imagem oficial do Playwright

**Contexto**: em 4 dos 12 últimos runs do CI, o passo `playwright install --with-deps` levou de
10 a 31 minutos; nos outros 8, de 34 a 58 s. O log do run mais lento mostra onde está o tempo: o
`apt` baixou 139 MB a 77 kB/s em 30 minutos, e os navegadores, do CDN do Playwright, em 13 s. Os
testes em si levam de 3 a 4 minutos em todos os runs. No mesmo dia, o `apt` falhou de vez duas
vezes (aqui no #37 e no career-tech-agent #98). Ver TROUBLESHOOTING, "E2E levando 30 minutos".

**Decisão**: o job de E2E roda dentro de `mcr.microsoft.com/playwright:v1.65.1-noble`, que já traz
os navegadores e as bibliotecas do sistema. O `playwright install` sai do job. Um passo novo
confere se a imagem tem as pastas de navegador que o `@playwright/test` do lockfile espera e, se
não tiver, falha dizendo para trocar a tag.

**Alternativas rejeitadas**:

- `actions/cache` dos navegadores (`~/.cache/ms-playwright`): economiza os 13 s do CDN e deixa os
  30 minutos do `apt` onde estão.
- `timeout-minutes` com nova tentativa: o run lento continua lento, só falha mais cedo.

**Raciocínio**: a medição apontou o `apt` como causa, e a imagem é o único caminho que o tira do
job. O custo é manter duas versões iguais: quando o Dependabot subir o `@playwright/test`, a tag da
imagem precisa subir no mesmo PR. O passo de conferência transforma esse esquecimento em uma
mensagem clara, no lugar do "Executable doesn't exist" do Playwright.

---

## 2026-12-01 — Node mínimo 24: prometer só o que o CI testa

**Contexto**: o `engines` dizia `>=22.12.0`, mas todos os jobs do CI leem o `.nvmrc`, que fixa
o Node 24. Ninguém testava o 22, e o suporte dele acaba em 30/04/2027 (calendário oficial,
`nodejs/Release`). O career-tech-agent tinha a mesma diferença e decidiu primeiro (DECISIONS de lá,
"Node mínimo 24").

**Decisão**: `engines.node` passa a `>=24`, igual ao `.nvmrc`. README e CONTRIBUTING acompanham.
O `@types/node` continua no 22: ele só define quais APIs o TypeScript enxerga, e subir para o 24
é uma atualização de dependência, com PR próprio quando houver motivo.

**Alternativas rejeitadas**:

- Manter `>=22.12.0`, que é o mínimo real das dependências (`vite`, `@axe-core/playwright`): é uma
  promessa que nenhum teste verifica.
- Uma matriz no CI com 22 e 24: dobra o tempo dos jobs para dar suporte a uma versão que nenhum
  projeto daqui usa.

**Raciocínio**: o `engines` é uma promessa para quem instala o projeto. Promessa sem teste é
palpite. Quando o `.nvmrc` subir para o 26, o `engines` sobe junto.

---

## 2026-12-01 — Ruleset indisponível no plano gratuito: "–" com aviso, não falha

**Contexto**: no career-tech-agent, repositório privado no plano gratuito, o passo do ruleset
recebeu `403 Upgrade to GitHub Pro or make this repository public to enable this feature.` O passo
era `required: true`, então qualquer erro virava falha, e o script terminava com exit 1 toda vez,
sem nada que ele pudesse corrigir. O CodeQL no mesmo repositório já saía como "–".

**Decisão**: o passo do ruleset deixa de ser `required`, e a mensagem do plano gratuito entra na
lista de "não se aplica". Quando isso acontece, o script imprime no fim um aviso explícito: a branch
padrão ficou sem proteção nenhuma. Qualquer outro 403, como o de token sem permissão, continua
falha. As funções de erro saíram para `scripts/lib/github-errors.mjs`, com testes.

**Alternativas rejeitadas**:

- Manter a falha: o script nunca terminaria "verde" num repositório privado gratuito, e falha que
  sempre aparece deixa de ser lida.
- "–" sem aviso: o ruleset é a proteção principal do script, não um extra como o CodeQL. Uma linha
  com "–" no meio da saída esconderia que push direto e merge sem CI continuam liberados.

**Raciocínio**: falha serve para o que dá para corrigir rodando de novo; limite do plano não é isso.
Mas a ausência de proteção precisa ser vista, por isso o aviso fica no fim da saída, junto dos
outros avisos.

**Achado junto**: o `describeError` juntava stdout e stderr antes de ler o JSON. O `gh api` não põe
quebra de linha depois do corpo JSON, então a primeira linha virava `{json}gh: ... (HTTP 403)`, o
`JSON.parse` falhava e o script mostrava o JSON cru. O teste com o formato real do `gh` pegou o
defeito; agora os dois são lidos separados.

---

## 2026-11-30 — Limite de tempo próprio para os testes do commitlint

**Contexto**: `scripts/commitlint-config.test.mjs` roda o commitlint pela linha de comando, como o
`pr-title.yml` e o hook `commit-msg` rodam, e cada chamada abre um processo Node. No alinhamento dos
hooks do portfolio, com a máquina carregada (load average 11–13 em 4 núcleos), o teste de 72/73
caracteres, que chama o commitlint duas vezes, falhou por tempo: 6,3 s com o limite padrão de 5 s
e, depois de alinhado ao `testTimeout` de 10 s deste template, 11,7 s numa rodada em que as quatro
anteriores tinham ficado abaixo de 1 s.

**Decisão**: `vi.setConfig({ testTimeout: 30_000 })` só nesse arquivo. Os testes de
`gitleaks-version-ok` e `push-only-deletes` abrem `/bin/sh`, que leva milissegundos, e continuam
com os 10 s gerais.

**Alternativas rejeitadas**:

- Subir o `testTimeout` geral: daria a mesma folga aos testes de componente, que rodam dentro do
  processo do Vitest e não sofrem com isso, e esconderia um travamento de verdade neles.
- Testar pela API (`@commitlint/lint` e `@commitlint/load`): mais rápido, mas exige duas dependências
  diretas (o pnpm não deixa importar dependência transitiva) e deixa de testar a linha de comando
  com `--config` que o workflow usa.
- Manter os 10 s: o pre-push falharia de vez em quando sem defeito, e o push teria que ser repetido.

**Raciocínio**: o custo desses testes é abrir um processo Node, e é isso que mais sofre com a CPU
disputada. O limite continua só dizendo quando desistir: com a CPU livre, o arquivo segue levando
pouco mais de 1 s. A sonda com `testTimeout: 1` confirmou que o `vi.setConfig` vale só para o
arquivo que o chama: os 7 testes do commitlint falharam e os outros 27 testes de scripts passaram.

---

## 2026-11-29 — Título do PR sem os ignorados padrão do commitlint

**Contexto**: o commitlint traz uma lista de mensagens ignoradas por padrão, as que o próprio git
escreve (`Merge ...`, `Revert ...`, `fixup! ...`, `Automatic merge ...`), e as aprova sem aplicar
regra nenhuma. No hook `commit-msg` isso é útil. No `pr-title.yml`, um título como
`Revert texto livre` passava e virava a mensagem do merge commit na `main`. Achado pelo CodeRabbit
na landing-espaco-saude-bemestar e confirmado rodando o commitlint 21.3.

**Decisão**: o workflow usa `commitlint.pr-title.config.js`, que estende `commitlint.config.js` e
só muda `defaultIgnores: false`. O hook local continua com a config base.

**Alternativas rejeitadas**:

- `defaultIgnores: false` na config base: `git merge` e `git revert` no terminal escrevem a
  mensagem sozinhos, e o hook passaria a barrar o próprio git.
- Regex no workflow antes do commitlint: duplicaria a regra fora da ferramenta que já a tem.

**Raciocínio**: o título do PR é sempre digitado por uma pessoa, então nunca é mensagem gerada pelo
git. Estender a base mantém uma fonte só para as regras (tipos, 72 caracteres), e o teste
`scripts/commitlint-config.test.mjs` cobre os dois lados: a config do PR recusa os ignorados, e a do
hook ainda aceita o merge do git.

---

## 2026-11-26 — Limites de tempo dos testes unitários

**Contexto**: no faladoria-web, dois testes de formulário falharam por tempo com a máquina ocupada
(recém-ligada, VS Code iniciando, atualização do flatpak), sem defeito na aplicação (faladoria-web,
`docs/TROUBLESHOOTING.md`, 2026-11-26). Medidos, os testes levavam de 290 a 670 ms; o primeiro de
cada arquivo, que paga o aquecimento, ficava a ~1,5× do limite de 1 s do `waitFor`.

**Decisão**: `asyncUtilTimeout: 3000` (`src/test/setup.ts`), `testTimeout: 10_000` e
`slowTestThreshold: 1000` (`vitest.config.ts`), para todo projeto já nascer com a folga.

**Alternativas rejeitadas**:

- Aumentar o tempo de teste a teste (`it(..., 10_000)`): remendo que se repete a cada teste instável.
- Manter os padrões: falha falsa no pre-push e uma nova rodada inteira do CI.

**Raciocínio**: os limites dizem quando desistir, não quanto o teste deve demorar; o `waitFor`
termina assim que a condição vale. Desempenho é medido pelo Lighthouse CI e pelo web-vitals, no
navegador real. O `slowTestThreshold` mantém a lentidão visível no relatório sem virar falha.

---

## 2026-11-24 — ESLint 10 adiado

**Contexto**: o ESLint 9 deixou de ter suporte (sem correções novas) e o ESLint 10 está
disponível. Na tentativa de atualizar (`eslint` 10.15 e `@eslint/js` 10), o lint parou no primeiro
arquivo:

```
TypeError: Error while loading rule 'react/display-name': contextOrFilename.getFilename is not a function
```

O ESLint 10 removeu as APIs antigas do `context` (`getFilename`, `getScope`...), e o
`eslint-plugin-react` 7.37.5 ainda as usa. Nem a versão `next` dele declara suporte ao 10. O
`eslint-plugin-jsx-a11y` 6.10.2 também não declara, mas funciona: com o `eslint-plugin-react`
desligado, ele acusou um `<img>` sem `alt` e um `onClick` numa `div` (prova inversa), e o projeto
inteiro passou no lint.

**Decisão**: continuar no ESLint 9 até o `eslint-plugin-react` suportar o 10.

**Alternativas rejeitadas**:

- **Trocar pelo `@eslint-react/eslint-plugin`**, que suporta o ESLint 10. É uma migração de verdade
  (mapear regras, tratar achados novos no código), não uma atualização de versão. Fica como
  caminho, caso o `eslint-plugin-react` continue parado.
- **ESLint 10 sem as regras `react/`**: perde regras como `jsx-key` e `no-unescaped-entities` sem
  substituto. Troca uma lacuna por outra.

**Raciocínio**: o ESLint é ferramenta de desenvolvimento: lê só o próprio código, não recebe dado
de usuário e não vai para produção. Sem suporte quer dizer sem correção nova, mas o risco prático
é baixo, ao contrário de uma dependência que vai para o navegador.

**Quando rever**: quando o `eslint-plugin-react` publicar versão com `eslint ^10` no
`peerDependencies` (`npm view eslint-plugin-react peerDependencies.eslint`). O PR mensal do
Dependabot para o ESLint 10 e a revisão trimestral (`/revisar-padroes`) são os lembretes.
