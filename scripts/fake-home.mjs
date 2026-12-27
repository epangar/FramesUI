// Pasta de dados de mentira, na pasta temporária do sistema: o motor é o fake-engine.cjs rodando no Node desta máquina, com os fluxos
// de test/fixtures/comfy no lugar dos que vêm com o motor, modelos vazios e um Histórico de 40 imagens. Nada é baixado.
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { enginePaths, ENGINES } from '../src/engine/install.mjs'
import { templateModels } from '../src/engine/templates.mjs'

export function fakeHome() {
  const home = mkdtempSync(path.join(os.tmpdir(), 'framesui-smoke-'))
  const { engine, python, data, marker } = enginePaths(home, 'frames')
  const { tag, versionFile } = ENGINES.frames
  const lib = path.join(engine, '.venv', process.platform === 'win32' ? 'Lib' : 'lib/python3.13', 'site-packages', 'comfyui_workflow_templates_json', 'templates')
  for (const d of [path.dirname(python), lib, path.join(data, 'output'), path.join(data, 'input')]) mkdirSync(d, { recursive: true })
  copyFileSync(process.execPath, python)
  writeFileSync(path.join(engine, 'package.json'), '{"type":"commonjs"}') // o Node só aceita um main.py assim
  copyFileSync('scripts/fake-engine.cjs', path.join(engine, 'main.py'))
  copyFileSync('test/fixtures/catalog.json', path.join(engine, 'catalog.json'))
  copyFileSync('src/renderer/assets/frames-mark.png', path.join(engine, 'figure.png'))
  writeFileSync(path.join(engine, versionFile), `__version__ = "${tag.slice(1)}"\n`)
  writeFileSync(marker, tag)

  const names = readdirSync('test/fixtures/comfy').map(f => path.basename(f, '.json'))
  cpSync('test/fixtures/comfy', lib, { recursive: true })
  const area = (/** @type {string} */ n) => (n.startsWith('video') ? 'Video' : n.startsWith('image') ? 'Image' : n.startsWith('audio') ? 'Audio' : 'Image Tools')
  const groups = [...new Set(names.map(area))].map(title => ({
    title,
    templates: names.filter(n => area(n) === title).map(name => ({ name, title: `${name.replace(/^[a-z]+_|_/g, ' ').trim()}: Text to ${title}`, description: 'A ready-made workflow of the tests. Nothing is generated here.', tags: [title], size: 12e9 })),
  }))
  writeFileSync(path.join(lib, 'index.json'), JSON.stringify(groups))

  // Um .safetensors sem nenhuma camada: 8 bytes com o tamanho do cabeçalho, e o cabeçalho vazio.
  const empty = Buffer.concat([Buffer.from([2, 0, 0, 0, 0, 0, 0, 0]), Buffer.from('{}')])
  const files = names.flatMap(n => templateModels(JSON.parse(readFileSync(path.join(lib, `${n}.json`), 'utf8'))))
  for (const m of [...files, { directory: 'checkpoints', name: 'juggernautXL_v8Rundiffusion.safetensors' }]) {
    mkdirSync(path.join(data, 'models', m.directory), { recursive: true })
    writeFileSync(path.join(data, 'models', m.directory, m.name), empty)
  }

  const pictures = readdirSync('src/renderer/assets/styles').filter(f => f.endsWith('.jpg'))
  const history = Array.from({ length: 40 }, (_, i) => {
    const file = `smoke_${i}.jpg`
    copyFileSync(path.join('src/renderer/assets/styles', pictures[i % pictures.length]), path.join(data, 'output', file))
    return { file, prompt: 'raposa na neve', seed: i, steps: 8, cfg: 1, width: 896, height: 1152, model: 'Z-Image Turbo', seconds: 5, at: Date.now() - i * 3_600_000, fav: true }
  })
  writeFileSync(path.join(data, 'frames-history.json'), JSON.stringify(history))
  return { home, data, clean: () => rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }) }
}
