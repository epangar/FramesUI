// As bibliotecas que cada extensão da lista instala, com a versão exata e o sha256 de todas (as pedidas e as que vêm junto), em
// src/engine/libs/<extensão>.txt. O app só instala o que está ali. Rodar quando uma extensão entra na lista ou muda de versão, e ler o que
// mudou antes de aceitar. Precisa do uv e do motor instalado (as versões combinam com as bibliotecas dele).
// Só entram versões publicadas há pelo menos DAYS dias: é nos primeiros que um pacote sequestrado costuma ser descoberto e tirado do ar.
// Uso: node scripts/extension-libs.mjs
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { baseFor, EXTENSIONS, requirementsOf } from '../src/engine/extensions.mjs'
import { framesHome } from '../src/engine/install.mjs'

const DAYS = 14
const out = 'src/engine/libs'
const tmp = mkdtempSync(path.join(os.tmpdir(), 'frames-libs-'))
try {
  const engine = baseFor(framesHome())
  if (!engine) throw new Error('Falta a foto das bibliotecas do motor: instale uma extensão no app antes.')
  // O PyTorch e as peças da placa mudam de PC para PC e nenhuma extensão da lista pede.
  const own = engine.split(/\r?\n/).filter(l => l && !l.includes('+') && !/^(torch|rocm|amd-|nvidia-|triton)/.test(l))
  writeFileSync(path.join(tmp, 'motor.txt'), own.join('\n'))
  // A espera não vale para o que o motor já traz: essas nunca são instaladas por aqui.
  const today = own.flatMap(l => ['--exclude-newer-package', `${l.split('==')[0]}=${new Date().toISOString()}`])
  const compile = (/** @type {string} */ from, /** @type {string} */ to, /** @type {string} */ limits) =>
    execFileSync('uv', ['pip', 'compile', from, '-o', to, '-q', '--universal', '--python-version', '3.13', '--constraint', limits, '--only-binary', ':all:',
      '--exclude-newer', new Date(Date.now() - DAYS * 86_400_000).toISOString(), ...today, '--generate-hashes', '--no-annotate', '--no-header'], { stdio: 'inherit' })
  /** @type {Record<string, string[]>} */
  const asks = {}
  for (const { id, repo, commit } of EXTENSIONS) {
    const res = await fetch(`https://raw.githubusercontent.com/${repo}/${commit}/requirements.txt`)
    if (res.status === 404) continue
    if (!res.ok) throw new Error(`${id}: o GitHub respondeu ${res.status}`)
    mkdirSync(path.join(tmp, id))
    writeFileSync(path.join(tmp, id, 'requirements.txt'), await res.text())
    const lines = requirementsOf(path.join(tmp, id))
    if (lines.length) asks[id] = lines
  }
  // Primeiro todas juntas, para duas extensões nunca pedirem versões diferentes da mesma biblioteca.
  writeFileSync(path.join(tmp, 'todas.in'), Object.values(asks).flat().join('\n'))
  compile(path.join(tmp, 'todas.in'), path.join(tmp, 'todas.txt'), path.join(tmp, 'motor.txt'))
  mkdirSync(out, { recursive: true })
  for (const f of readdirSync(out)) rmSync(path.join(out, f))
  for (const [id, lines] of Object.entries(asks)) {
    writeFileSync(path.join(tmp, `${id}.in`), lines.join('\n'))
    compile(path.join(tmp, `${id}.in`), path.join(out, `${id}.txt`), path.join(tmp, 'todas.txt'))
    console.log(`${id}: ${readFileSync(path.join(out, `${id}.txt`), 'utf8').match(/^\S+==\S+/gm)?.join(' ')}`)
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
