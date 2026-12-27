// O Electron prefixa os erros do processo principal; o usuário só precisa da mensagem.
export const message = (err: unknown) => String(err instanceof Error ? err.message : err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
