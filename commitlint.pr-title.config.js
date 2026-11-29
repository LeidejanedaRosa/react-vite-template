import base from './commitlint.config.js'

// Só para o título do PR. Os ignorados padrão do commitlint (mensagens que o próprio Git escreve,
// como "Merge branch..." e "Revert ...") fazem sentido no hook local, mas no título do PR deixariam
// passar texto livre direto para a mensagem do merge commit.
export default { ...base, defaultIgnores: false }
