# Changelog

Todas as mudanças notáveis neste template serão documentadas neste arquivo.

O formato é baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/),
e este projeto adere ao [Semantic Versioning](https://semver.org/lang/pt-BR/).

## [Unreleased]

### ✨ Adicionado

- `engines.node` passa a `>=24`, no lugar de `>=22.12.0`: o mínimo declarado agora é a versão que o CI testa, o Node 24 do `.nvmrc`. Versões mais novas continuam aceitas (ver DECISIONS, 2026-12-01)
- Limites de tempo dos testes: `asyncUtilTimeout` 3 s (`waitFor`/`findBy`), `testTimeout` 10 s e `slowTestThreshold` 1 s, que destaca teste lento no relatório sem falhar. Os padrões (1 s e 5 s) derrubavam testes corretos com a máquina ocupada (ver DECISIONS, 2026-11-26)
- `.coderabbit.yaml`: instrução para `package.json` e `pnpm-lock.yaml` — o CI já roda `pnpm install --frozen-lockfile`, então o CodeRabbit não precisa perguntar se o lockfile está sincronizado (falso positivo nos PRs #25 e #27). `.gitignore` ignora os backups `.coderabbit-recovery-*/` da CLI
- `.github/pull_request_template.md`: o template de PR padrão de todos os repositórios (fonte: `~/.claude/CLAUDE.md`), com os tipos `test` e `chore / build / ci` e as linhas de segredos e de `DECISIONS`/`TROUBLESHOOTING` no checklist de qualidade
- `docs/TROUBLESHOOTING.md`, vazio, com o formato das entradas (sintoma, causa raiz, solução, regra prática); README passa a listar ele e o `DECISIONS.md`
- Workflow `pr-title.yml`: o commitlint valida o título do PR (que vira o merge commit), também ao editar o PR, já com o ` (#N)` do merge. O título entra por variável de ambiente, contra script injection. Novo check exigido: `Título do PR (Conventional Commits)`
- commitlint no hook `commit-msg` (`@commitlint/cli` 21 + `config-conventional`), com a primeira linha limitada a 72 caracteres: o título do PR vira a mensagem do merge commit. Antes, o padrão de commit dependia só de lembrar
- `setup-github.mjs` padroniza o merge commit: título = título do PR (`chore: x (#14)`, no padrão conventional commit, em vez de "Merge pull request #14 from ..."), corpo vazio — os commits da branch já ficam no histórico e o número leva ao PR
- Lembrete trimestral (`.github/workflows/maintenance-reminder.yml`): abre a issue "revisão trimestral de padrões", com label `manutencao`, nos dias 1 de jan/abr/jul/out, e não abre outra enquanto a anterior estiver aberta. O roteiro é a skill `/revisar-padroes` do Claude Code
- Dependabot version updates (`.github/dependabot.yml`), mensal: um PR agrupado de minor/patch para npm e outro para as actions; majors chegam separados, para leitura do changelog. Exceção à regra "só em projeto estável": o template é a base de todo projeto novo
- `.vscode/extensions.json` recomenda CodeRabbit e SonarLint, para a revisão começar no editor
- `.coderabbit.yaml`: revisão no perfil `chill` e em PRs para qualquer branch, inclusive as de integração (antes ficavam em "skipping")
- pre-push pula os testes quando o push só apaga branches (`scripts/push-only-deletes.sh`, com testes); branch nova, push misto ou entrada estranha continuam rodando
- Secret scan com `gitleaks git --staged` no pre-commit, antes do lint; sem o binário o commit falha com o link de instalação. O CI já varre o histórico inteiro
- CI no GitHub Actions (`.github/workflows/ci.yml`), quatro jobs em paralelo: qualidade (Prettier, ESLint, tipos, cobertura, SonarCloud opcional, build), dependências e segredos (`pnpm audit` e gitleaks com binário de sha256 fixo), E2E contra o build de produção e Lighthouse CI
- `lighthouserc.json`: 90 em cada categoria; acessibilidade, boas práticas e SEO quebram o build, performance avisa
- `sonar-project.properties`, com organização e chave derivadas do nome do repositório no CI
- Firefox no Playwright; `.nvmrc` (Node 24); relatório de cobertura `lcov` para o SonarCloud
- `pnpm format` e `pnpm format:check` cobrem o repositório inteiro, não só `src/`
- `setup-github.mjs` liga o CodeQL só com as linguagens que existem no repositório (lista explícita) e avisa quando ele ficou ligado para uma linguagem que saiu — caso real: o repositório do perfil perdeu o único workflow e a análise de `actions` passou a falhar em todo PR

### 🔄 Dependências

- `@sentry/react` 8 → 11, movido de `devDependencies` para `dependencies` (roda em produção). O PR #56 do Dependabot foi recusado: o CI passava, mas não mostra a mudança de coleta de dados (ver Segurança)
- Primeira rodada do Dependabot (PRs #15–#23), testada em conjunto numa branch só: cada PR passou no CI sozinho, mas a combinação nunca tinha sido testada
- Actions: `checkout`, `setup-node` e `upload-artifact` → v7, `pnpm/action-setup` → v6 (runtime Node 24)
- Ferramentas: TypeScript 5.9 → 6.0, `@vitejs/plugin-react` 4 → 5, `eslint-plugin-security` 3 → 4, `eslint-plugin-react-refresh` 0.4 → 0.5, `prettier-plugin-tailwindcss` 0.6 → 0.8
- `web-vitals` 4 → 6: as funções usadas (`onCLS`, `onFCP`, `onINP`, `onLCP`, `onTTFB`) continuam; o teste unitário usa mock, quem confirma o pacote real é o e2e
- Ainda na fila: TypeScript 7, `@vitejs/plugin-react` 6
- ESLint 10 adiado: quebra o `eslint-plugin-react` (ver [DECISIONS](DECISIONS.md), 2026-11-24)
- `lint-staged` 15 → 17.5 (`~17.5.1`): sai a árvore do `listr2`, do `execa` e do `micromatch` (36 pacotes a menos no lockfile); exige Node 22.22.1, coberto pelo mínimo 24. A 17.6 fica de fora, também no Dependabot: ela põe no commit qualquer arquivo rastreado que mude durante o hook (ver [DECISIONS](DECISIONS.md), 2026-12-01)
- `lint-staged` 17.5 → 17.7 (`^17.7.0`) e fim do `ignore >=17.6.0` no Dependabot: a 17.5 devolvia a parte fora do stage no lugar errado quando o Prettier mudava a contagem de linhas (lint-staged#1878); a 17.7 corrige. Fica o risco da 17.6, o de um arquivo salvo durante o hook entrar no commit, que é visível na revisão (ver [DECISIONS](DECISIONS.md), 2026-12-12)
- `pre-commit` roda o gitleaks depois do `lint-staged`, não antes: um arquivo que o `lint-staged` põe no stage durante o hook passava sem varredura e podia levar um segredo ao GitHub no push (ver [DECISIONS](DECISIONS.md), 2026-12-12)

### 🔒 Segurança

- Endereço da página fora do Sentry, em dois caminhos: `urlQueryParams` passa de lista de bloqueio para `false`, porque a lista só filtrava chaves como `-ip` e deixava passar uma `?busca=` com nome ou e-mail no `request.url` e nos breadcrumbs; e o `ErrorBoundary` deixa de pôr `window.location.href` no contexto, que não passa pelo `DATA_COLLECTION` (ver [DECISIONS](DECISIONS.md), 2026-12-15)
- Sentry 11 com a coleta de dados declarada (`DATA_COLLECTION` em `src/lib/sentry.ts`): sem IP, cookies, corpos HTTP nem variáveis locais, e com `satisfies ExhaustiveDataCollection`, que quebra o type-check quando o SDK trouxer uma categoria nova. Sem isso, o Sentry 11 coleta tudo por padrão (ver [DECISIONS](DECISIONS.md), 2026-12-14)
- `cross-spawn` 7.0.6 → 7.1.2 (GHSA-ghv9-86vm-4v8m, crítico: injeção de comando no Windows ao executar `.bat`), só como dependência do `eslint`. Lockfile editado à mão: o `pnpm update` também trocava o `@babel/runtime`, sem relação com o alerta
- `pnpm audit` de 82 alertas (1 crítico, 47 altos) para zero, todos em ferramentas de dev — `pnpm audit --prod` já estava limpo, nada chegava ao navegador
- Dependências atualizadas dentro da versão principal (`pnpm update`, piso novo no `package.json`) e `@lhci/cli` 0.15 → 0.16, que trocou o `express` vulnerável (crítico, `proxy-addr`) e o `lighthouse` 12 → 13
- `pnpm.overrides` com faixa, só onde o pacote ainda não tem versão corrigida: `minimatch` 7–11.0.0 → `^11.0.5` (deixa a 3.x do `@eslint/eslintrc`, de API diferente, intocada) e `glob` 13 → `^14.0.2` (só o `@sentry/vite-plugin`, que usa `glob(padrões, { absolute, nodir })`, igual na 14). Remover cada um quando o pacote que o puxa pedir a versão corrigida
- Prettier 3.8 → 3.10 passou a escrever tipo união curto numa linha só; `Accessibility.tsx` reformatado

### 🐛 Corrigido

- Sentry: taxa de amostragem `0` deixa de virar `1.0` (`Number(x) || padrão`), e valor fora de 0 a 1 mantém o padrão com aviso. O `beforeSend` passa a decidir pelo arquivo do frame que lançou o erro, e não por palavras: antes, um erro do app com "extension" na mensagem ou "google" na pilha era descartado (ver [DECISIONS](DECISIONS.md), 2026-12-18)
- Teste do botão "Recarregar página" do `ErrorBoundary` trocava o `window.location` sem devolver o original, e os testes seguintes viam `href` `undefined`. Agora usa `vi.stubGlobal`, desfeito no `afterEach` (ver [TROUBLESHOOTING](TROUBLESHOOTING.md))
- Exemplos "❌ ruim / ✅ bom" de imports em `CONTRIBUTING.md`, `FOLDER-STRUCTURE.md` e `SETUP-GUIDE.md` ficam fora do Prettier (`<!-- prettier-ignore -->`): o `@trivago/prettier-plugin-sort-imports` 6.1 passou a ordenar imports dentro dos blocos de código dos `.md` e invertia os exemplos (ver [DECISIONS](DECISIONS.md), 2026-12-14)
- `TROUBLESHOOTING`, "Commit levou um arquivo que não estava em stage": o commit de correção levava o caminho do arquivo no título e passava do limite de 72 com caminhos longos (agora o caminho vai no corpo); a receita passa a cobrir o `--amend` recusado por deixar o commit vazio e o `stash pop` que falha, com o `drop` só depois de conferir stage e arquivo. O `git diff` ganha `--binary`, para a receita desfazer também arquivo binário, e o texto deixa de dizer que o gitleaks barra qualquer segredo: ele barra os que as regras dele reconhecem, e um segredo que pode ter vazado pede revogar a credencial. Quando o `stash pop --index` falha sem marcar conflito, a receita aponta o `git stash branch`, que devolve o trabalho intacto numa branch nova
- `pr-title.yml` pula os PRs do Dependabot: o título do PR agrupado ("chore(deps-dev): bump the minor-and-patch group across 1 directory with 7 updates (#42)", 87 caracteres) reprovava no limite de 72 e travava o merge. O título vem do `dependabot.yml`; job pulado conta como verde no check obrigatório (ver DECISIONS, 2026-12-10)
- CI: o job de E2E roda na imagem oficial do Playwright (`mcr.microsoft.com/playwright`), sem o `apt` do `playwright install --with-deps`, que chegou a levar 30 minutos e a falhar. Um passo confere se a tag da imagem acompanha o `@playwright/test` do lockfile (ver DECISIONS, 2026-12-01)
- `setup-github.mjs`: o 403 do ruleset em repositório privado no plano gratuito sai como "–", com um aviso de que a branch padrão ficou sem proteção, em vez de falhar o script toda vez (ver DECISIONS, 2026-12-01). As mensagens de erro do GitHub saem limpas, sem o JSON cru grudado no stderr
- Testes do commitlint com limite de 30 s só no seu arquivo (`vi.setConfig` em `scripts/commitlint-config.test.mjs`): cada chamada abre um processo Node, e o teste de 72/73 chegou a 11,7 s numa máquina carregada, passando dos 10 s gerais. Os outros testes continuam com 10 s. Achado no alinhamento dos hooks do portfolio
- Título do PR validado com `defaultIgnores: false` (`commitlint.pr-title.config.js`, estende a config base). Os ignorados padrão do commitlint aprovavam sem checar nada títulos como `Revert texto livre`, `Merge ...` e `fixup! ...`, que viravam a mensagem do merge commit. O hook `commit-msg` continua com os ignorados, para aceitar as mensagens de merge e revert que o próprio git escreve. Testes em `scripts/commitlint-config.test.mjs`. Achado pelo CodeRabbit no alinhamento dos hooks da landing-espaco-saude-bemestar
- pre-commit exige gitleaks 8.20 ou mais novo: até a 8.19, `gitleaks git --staged` ignora o `--staged` e varre só o histórico, e um segredo recém-adicionado passava como "tudo limpo". A checagem fica em `scripts/gitleaks-version-ok.sh`, com testes: compara com `sort -V` e só aceita um `x.y.z` inteiro (build sem versão responde "version is set by build process"). Achado pelo CodeRabbit no alinhamento dos hooks do faladoria-web e na revisão desta correção
- Job "Dependências e segredos": o `pnpm audit` rodava antes do gitleaks, e um alerta de dependência fazia a busca por segredos ser pulada. Agora o gitleaks vai primeiro e o audit (com a instalação do pnpm) tem `if: !cancelled()`: os dois rodam sempre, e o job falha se qualquer um falhar. Achado pelo CodeRabbit no PR #91 do faladoria-web
- `engines.node` de `>=20.0.0` para `>=22.12.0`: o commitlint 21 exige Node 22.12, então Node 20 passava no `engines` e falhava no primeiro commit. README e CONTRIBUTING acompanham
- Mensagem "❌ Testes falharam" do pre-push nunca aparecia: com `sh -e` (Husky 9), o teste que falha encerra o hook antes do `if [ $? -ne 0 ]`. A falha agora é tratada no `if !`. O SETUP-GUIDE ainda mostrava os dois hooks no formato do Husky 8
- `tsc -b` deixava `src/lib/sentryBuild.d.ts` dentro de `src/` (o lint quebrava se rodasse depois do build): as declarações do `tsconfig.node.json` vão para `node_modules/.tmp`, e a regra `*.config.d.ts` saiu do `.gitignore`
- Página inicial com os landmarks que faltavam (`header`, `nav`, `main`, `footer`): o link "Pular para o conteúdo principal" do `index.html` apontava para `#main-content`, que não existia (WCAG 2.4.1). `SiteHeader` e `SiteFooter` novos em `components/layout`; o `main` é o `MainContent` que já existia
- Uma só `meta description`: o `App` também renderizava `<title>` e `<meta>` pelo React 19, duplicando o `index.html`. O `index.html` (que o buscador lê sem executar JavaScript) é a fonte, agora com título e descrição reais do template
- Botões do hero quebram linha a 320px em vez de estourar a largura (WCAG 1.4.10 — Reflow); título do hero `text-4xl` no celular
- E2E: de 36 falhas (de 83, no chromium) para 0 nos quatro projetos. Testes com erro corrigidos — `header[role="banner"]` exigia ARIA redundante (agora `getByRole('banner')`); o de formatos de imagem exigia que houvesse imagem (agora pula quando não há); o de zoom 200% rodava no celular, onde equivale a ~195px, abaixo dos 320px da WCAG (agora só desktop). Removidas as asserções de números sem fonte oficial (≥ 3 `section`, > 5 links internos, ≥ 3 seções com mais de 100 palavras): obrigariam a página de demonstração a ter conteúdo de enchimento
- Threshold de cobertura de 80% passa a ser cobrado de verdade: estava em `thresholds.global`, formato do Jest que o Vitest lê como glob de arquivos e ignora
- Removido `coverage.all`, que não existe mais no Vitest 4 (com `coverage.include`, arquivos sem teste já entram no relatório)

- Release do Sentry usa o commit do deploy (`VERCEL_GIT_COMMIT_SHA`) quando `VITE_APP_VERSION` não existe — a Vercel não expande `$VAR` dentro de outra variável, e o texto literal virava o nome da release
- `VITE_APP_VERSION` com referência `$VAR`/`${VAR}` não expandida é ignorada, e a release cai para o commit
- Builds de preview da Vercel não criam release nem enviam source maps (um por PR, inclusive Dependabot)
- Source maps só são gerados quando vão ser enviados ao Sentry, para um build sem Sentry não publicar os `.map`

### 🎯 Planejado

- Adicionar integração com Storybook
- Adicionar testes de integração com MSW
- Adicionar exemplo de autenticação com OAuth
- Adicionar suporte a i18n (internacionalização)

---

## [1.0.0] - 2025-01-16

### 🎉 Lançamento Inicial

Template base completo e pronto para uso em produção.

### ✨ Adicionado

#### Core Stack

- React 19 com suporte nativo a meta tags
- Vite 5 como build tool
- TypeScript 5 com strict mode
- Tailwind CSS 4
- TanStack Router para roteamento type-safe

#### Qualidade de Código

- ESLint configurado com regras para React, TypeScript e acessibilidade
- Prettier para formatação automática
- Husky com git hooks (pre-commit e pre-push)
- lint-staged para verificação de arquivos modificados
- Path aliases configurados (`@/`, `@components/`, etc)

#### Testes

- Vitest configurado para testes unitários e de integração
- Playwright configurado para testes E2E
- Testing Library para testes de componentes React
- Exemplo de testes de acessibilidade com @axe-core/playwright

#### Monitoramento e Performance

- Sentry configurado para error tracking e performance monitoring
- Core Web Vitals tracking (LCP, INP, CLS)
- Lighthouse CI setup
- rollup-plugin-visualizer para análise de bundle

#### Infraestrutura

- Headers de segurança configurados (Vercel e Netlify)
- Configuração de variáveis de ambiente (.env.example)
- Scripts npm organizados e documentados
- Dockerfile para containerização (opcional)

#### Documentação

- ARCHITECTURE.md - Detalhamento de cada tecnologia e justificativas
- SETUP-GUIDE.md - Guia completo de instalação e configuração
- FOLDER-STRUCTURE.md - Estrutura de pastas feature-based
- CONTRIBUTING.md - Guia para colaboradores
- README.md com quick start
- Comentários inline em configs importantes

#### Acessibilidade

- eslint-plugin-jsx-a11y configurado
- Testes automatizados de acessibilidade
- Checklist de a11y no guia de contribuição

#### SEO

- Meta tags configuradas com React 19
- robots.txt e sitemap.xml templates
- Structured data (Schema.org) examples
- Open Graph e Twitter Cards configurados

---

## Como Usar Este Changelog

### Tipos de Mudanças

Use estas categorias ao documentar mudanças:

- **✨ Adicionado** (`Added`) - Para novas funcionalidades
- **🔄 Modificado** (`Changed`) - Para mudanças em funcionalidades existentes
- **⚠️ Deprecated** (`Deprecated`) - Para funcionalidades que serão removidas
- **🗑️ Removido** (`Removed`) - Para funcionalidades removidas
- **🐛 Corrigido** (`Fixed`) - Para correções de bugs
- **🔒 Segurança** (`Security`) - Para vulnerabilidades corrigidas

### Versionamento Semântico

Este template segue [Semantic Versioning](https://semver.org/lang/pt-BR/):

**MAJOR.MINOR.PATCH** (ex: 2.1.3)

- **MAJOR (2):** Mudanças incompatíveis na API/estrutura (breaking changes)
  - Exemplo: Mudança na estrutura de pastas que quebra imports
  - Exemplo: Atualização do React 19 → 20 com breaking changes
  - Exemplo: Remoção de uma dependência importante

- **MINOR (1):** Novas funcionalidades compatíveis com versão anterior
  - Exemplo: Adicionar novo plugin do Vite
  - Exemplo: Adicionar nova feature opcional (Storybook)
  - Exemplo: Adicionar novos scripts npm

- **PATCH (3):** Correções de bugs e melhorias menores
  - Exemplo: Corrigir configuração do ESLint
  - Exemplo: Atualizar dependências patch
  - Exemplo: Corrigir typos na documentação

### Quando Atualizar

**Atualize o changelog:**

- ✅ Sempre que adicionar/remover dependências importantes
- ✅ Quando mudar configurações que afetam comportamento
- ✅ Ao adicionar/remover features ou ferramentas
- ✅ Quando corrigir bugs conhecidos
- ✅ Ao fazer breaking changes
- ✅ Quando atualizar documentação significativamente

**Não precisa atualizar para:**

- ❌ Atualizações patch de dependências que não afetam comportamento
- ❌ Typos muito pequenos
- ❌ Mudanças em comentários de código
- ❌ Reformatação de código sem mudança lógica

---

## Template para Novas Versões

```markdown
## [X.Y.Z] - YYYY-MM-DD

### ✨ Adicionado

- Descrição do que foi adicionado
- Outra funcionalidade nova

### 🔄 Modificado

- Descrição do que mudou
- Impacto da mudança

### 🐛 Corrigido

- Bug que foi corrigido
- Descrição da solução

### 🗑️ Removido

- O que foi removido
- Razão da remoção

### 🔒 Segurança

- Vulnerabilidade corrigida
- CVE reference (se aplicável)

### ⚠️ Breaking Changes

**IMPORTANTE:** Esta versão contém mudanças incompatíveis.

- Descrição detalhada da mudança
- Como migrar para a nova versão
- Exemplo de código antes/depois

### 📝 Notas de Migração

Se você está atualizando de versão anterior:

1. Passo 1 da migração
2. Passo 2 da migração
3. ...
```

---

## Exemplos de Entradas

### Exemplo: Nova Feature (Minor)

```markdown
## [1.1.0] - 2025-02-15

### ✨ Adicionado

- **Storybook:** Configuração completa para documentação de componentes
  - Plugins: a11y, viewport, controls
  - Stories para todos os componentes UI
  - Modo dark configurado
  - Scripts: `pnpm storybook` e `pnpm build-storybook`
- **MSW (Mock Service Worker):** Setup para testes de integração com API
  - Handlers de exemplo para endpoints comuns
  - Integração com Vitest e Playwright

### 🔄 Modificado

- **Estrutura de pastas:** Adicionado diretório `.storybook/` na raiz
- **package.json:** Novos scripts para Storybook
```

### Exemplo: Breaking Change (Major)

````markdown
## [2.0.0] - 2025-03-01

### ⚠️ Breaking Changes

**Migração de Tailwind 4 para Tailwind 5**

- Algumas classes foram renomeadas
- Configuração de `tailwind.config.js` mudou
- Plugins agora são importados de forma diferente

**Como migrar:**

1. Atualize `tailwind.config.js` seguindo novo formato
2. Substitua classes antigas:
   - `overflow-clip` → `overflow-hidden`
   - `decoration-slice` → `box-decoration-slice`
3. Reinstale dependências: `pnpm install`

**Exemplo de código:**

```diff
// tailwind.config.js
- module.exports = {
+ export default {
    content: ['./src/**/*.{js,jsx,ts,tsx}'],
    theme: { extend: {} },
-   plugins: [require('@tailwindcss/forms')],
+   plugins: ['@tailwindcss/forms'],
  }
```
````

### 🔄 Modificado

- **Tailwind CSS:** v4.0.0 → v5.0.0
- **PostCSS:** Atualizado para compatibilidade com Tailwind 5

### 🗑️ Removido

- Suporte para Tailwind 3.x

````

### Exemplo: Bug Fix (Patch)

```markdown
## [1.0.1] - 2025-01-20

### 🐛 Corrigido
- **Husky:** Pre-push hook não executava testes corretamente
  - Adicionado shebang correto no arquivo `.husky/pre-push`
  - Permissões de execução corrigidas
- **TypeScript:** Erro de tipo em `formatCurrency` utility
  - Adicionado type guard para valor `null`
- **ESLint:** Falso positivo em jsx-a11y para labels customizados
  - Adicionada exceção para componente `FormField`

### 🔄 Modificado
- **Dependências:** Atualização de patch versions
  - `vite`: 5.0.10 → 5.0.12
  - `vitest`: 1.2.0 → 1.2.1
  - `prettier`: 3.2.0 → 3.2.4
````

### Exemplo: Segurança (Patch)

```markdown
## [1.0.2] - 2025-01-25

### 🔒 Segurança

- **vite:** Corrigida vulnerabilidade CVE-2024-XXXXX
  - Atualizado de 5.0.12 → 5.0.13
  - Severidade: Média
  - Impacto: XSS potencial em dev server
- **Headers de segurança:** Adicionado `Content-Security-Policy`
  - Prevenção de XSS e clickjacking
  - Configurado em `vercel.json` e `netlify.toml`

### 🔄 Modificado

- **Sentry:** Melhorada filtragem de erros sensíveis
  - Eventos com senhas/tokens são automaticamente sanitizados
```

---

## Checklist de Release

Antes de criar uma nova versão:

- [ ] Todos os testes passam (`pnpm test` e `pnpm test:e2e`)
- [ ] Lint sem erros (`pnpm lint`)
- [ ] Build de produção funciona (`pnpm build`)
- [ ] Documentação atualizada (se necessário)
- [ ] CHANGELOG.md atualizado com mudanças
- [ ] Versão bumped em `package.json`
- [ ] Tag Git criada: `git tag v1.0.0`
- [ ] Notas de release escritas (GitHub/GitLab)
- [ ] Projetos existentes notificados (se breaking changes)

---

## Links Úteis

- [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/)
- [Semantic Versioning](https://semver.org/lang/pt-BR/)
- [Conventional Commits](https://www.conventionalcommits.org/)

---

**Mantenedor:** [Seu Nome]  
**Repositório:** [Link do repositório]  
**Última atualização:** Janeiro 2025
