// Prova das abas, do menu do botão direito, da aparência dos nós, da seed nova a cada execução e do áudio no editor de nós, no app
// real, numa pasta de dados à parte (<FRAMES_HOME>-editor, apagada no fim). O mouse e o teclado são de verdade (protocolo do navegador).
// Uso: npm run verify:editor [-- --no-card]   (precisa do motor e, sem --no-card, do Juggernaut XL no PC)
import { existsSync, linkSync, mkdirSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { engineKind, enginePaths, framesHome } from '../src/engine/install.mjs'
import { launch, sleep } from './cdp.mjs'

const real = framesHome()
const home = `${real}-editor`
const kind = engineKind(process.env, real)
const { data, engine: engineLink } = enginePaths(home, kind)
const clean = () => {
  if (existsSync(engineLink)) unlinkSync(engineLink) // só o atalho: o motor de verdade fica
  rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
}
/** @param {unknown} ok @param {string} text */
const fail = (ok, text) => {
  if (!ok) throw new Error(text)
}
mkdirSync('.verify', { recursive: true })
clean()
for (const d of ['output', 'input', 'models/checkpoints']) mkdirSync(path.join(data, d), { recursive: true })
symlinkSync(enginePaths(real, kind).engine, engineLink, 'junction')
const CKPT = 'juggernautXL_v8Rundiffusion.safetensors'
if (!process.argv.includes('--no-card')) linkSync(path.join(enginePaths(real, kind).data, 'models/checkpoints', CKPT), path.join(data, 'models/checkpoints', CKPT))
writeFileSync(path.join(data, 'frames-history.json'), '[]')
process.env.FRAMES_HOME = home
process.env.FRAMES_ENGINE = kind
process.env.FRAMES_TEST_LIBRARY = path.join(home, 'resultados')

/** @type {any} */
let app
const js = (/** @type {string} */ code) => app.js(code)
const waitFor = (/** @type {string} */ what, /** @type {string} */ code, /** @type {number} */ s) => app.waitFor(what, code, s)
const at = async (/** @type {string} */ sel, dx = 0.5, dy = 0.5) => {
  const p = await js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width * ${dx}, y: r.top + r.height * ${dy} } })()`)
  fail(p, `Sumiu: ${sel}`)
  return p
}
const mouse = async (/** @type {{ x: number, y: number }} */ p, /** @type {any} */ opt = {}) => {
  const { button = 'left', clicks = 1, modifiers = 0 } = opt
  await app.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', ...p })
  for (let n = 1; n <= clicks; n++) for (const type of ['mousePressed', 'mouseReleased']) await app.cdp('Input.dispatchMouseEvent', { type, ...p, button, clickCount: n, modifiers })
  await sleep(250)
}
const key = async (/** @type {string} */ k, code = k, vk = 0, modifiers = 0) => {
  for (const type of ['rawKeyDown', 'keyUp']) await app.cdp('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk, modifiers })
  await sleep(250)
}
const drop = (/** @type {string} */ name, /** @type {unknown} */ doc) =>
  js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(doc))}], ${JSON.stringify(name)})); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
const node = (/** @type {string} */ id) => `.react-flow__node[data-id="${id}"]`
const item = async (/** @type {string} */ label) => {
  const n = await js(`[...document.querySelectorAll('.flow-menu.context > button')].findIndex(b => b.querySelector('span').innerText === ${JSON.stringify(label)})`)
  fail(n >= 0, `O menu não tem "${label}": ${await js(`document.querySelector('.flow-menu.context')?.innerText`)}`)
  await js(`[...document.querySelectorAll('.flow-menu.context > button')][${n}].click()`)
  await sleep(300)
}
const menuOn = async (/** @type {string} */ id) => {
  await mouse(await at(`${node(id)} header`, 0.4), { button: 'right' })
  fail(await js(`!!document.querySelector('.flow-menu.context')`), 'O botão direito deveria abrir o menu.')
}
const tabs = () => js(`[...document.querySelectorAll('.flow-tab')].map(t => t.querySelector('[role=tab]').innerText.trim() + (t.querySelector('i') ? '*' : '') + (t.dataset.on ? '<' : ''))`)
const tabNamed = (/** @type {string} */ name) => js(`(() => { const t = [...document.querySelectorAll('.flow-tab [role=tab]')].find(t => t.innerText.trim() === ${JSON.stringify(name)}); if (!t) throw new Error('Aba sumiu: ' + ${JSON.stringify(name)}); t.click() })()`)
const run = async () => {
  // A fila guarda as últimas: limpa antes, para a linha que aparece ser a desta execução.
  await js(`[...document.querySelectorAll('.flow-queue button')].find(b => b.innerText === 'Limpar')?.click()`)
  await waitFor('fila limpa', `!document.querySelector('.flow-queue li')`, 5)
  await js(`document.querySelector('.flow-bar .btn.primary').click()`)
  await waitFor('na fila', `!!document.querySelector('.flow-queue li')`, 10)
}
const done = () => waitFor('fila terminada', `document.querySelectorAll('.flow-queue li').length > 0 && ![...document.querySelectorAll('.flow-queue li')].some(l => ['running', 'waiting'].includes(l.dataset.state))`, 180)
const states = () => js(`[...document.querySelectorAll('.flow-queue li')].map(l => l.dataset.state).join()`)
const history = () => JSON.parse(readFileSync(path.join(data, 'frames-history.json'), 'utf8'))
const saved = (/** @type {string} */ what) => js(`(() => { const l = JSON.parse(localStorage.getItem('frames.flow.tabs')); const d = JSON.parse(localStorage.getItem('frames.flow.tab.' + l.active)); return ${what} })()`)
const openEditor = async () => {
  await js(`document.querySelectorAll('.top .tabs button')[2].click()`)
  await waitFor('editor', `document.querySelectorAll('.react-flow__node').length > 0 && !!document.querySelector('.flow-tabs')`, 60)
  await sleep(900)
}
const n = (/** @type {string} */ id, /** @type {string} */ type, /** @type {number} */ x, /** @type {number} */ y, /** @type {any} */ values, extra = {}) => ({ id, type, position: { x, y }, values, ...extra })
const e = (/** @type {string} */ a, /** @type {string} */ b, /** @type {string} */ field) => ({ id: `${a}-${b}`, source: a, sourceHandle: 'o0', target: b, targetHandle: `i:${field}` })
const frames = (/** @type {any[]} */ nodes, /** @type {any[]} */ edges) => ({ format: 'frames-flow', version: 1, name: '', nodes, edges, groups: [] })
// A seed vira a cor da imagem: cada execução com seed nova dá uma imagem diferente, sem modelo.
const COLOR = frames(
  [n('1', 'PrimitiveInt', 0, 0, { value: 7 }), n('2', 'EmptyImage', 380, 40, { width: 256, height: 256, batch_size: 1, color: 0 }), n('3', 'SaveImage', 760, 90, { filename_prefix: 'Frames' })],
  [e('1', '2', 'color'), e('2', '3', 'images')],
)
// Segundos de processador, sem modelo: uma imagem enorme, borrada e gravada.
const SLOW = frames(
  [n('1', 'EmptyImage', 0, 0, { width: 8192, height: 8192, batch_size: 1, color: 1234567 }), n('2', 'ImageScale', 380, 0, { upscale_method: 'lanczos', width: 6000, height: 6000, crop: 'disabled' }), n('3', 'SaveImage', 760, 0, { filename_prefix: 'Frames' })],
  [e('1', '2', 'image'), e('2', '3', 'images')],
)
const SOUND = frames(
  [n('1', 'EmptyAudio', 0, 0, { duration: 1.5, sample_rate: 44100, channels: 2 }), n('2', 'PreviewAudio', 420, 0, {}), n('3', 'SaveAudioMP3', 420, 300, { filename_prefix: 'audio/Frames', quality: 'V0' }), n('4', 'SaveAudio', 420, 600, { filename_prefix: 'Frames_som' })],
  [e('1', '2', 'audio'), e('1', '3', 'audio'), e('1', '4', 'audio')],
)

try {
  app = await launch()
  await waitFor('motor ligado', '!!document.querySelector(".foot .ready")', 600)
  // Parte do que a 0.17.0 deixava: um fluxo só, na chave antiga.
  await js(`(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('frames.flow')) localStorage.removeItem(k); localStorage.setItem('frames.flow.v2', ${JSON.stringify(JSON.stringify({ name: 'De antes', nodes: COLOR.nodes, edges: COLOR.edges, groups: [] }))}); location.reload() })()`)
  await sleep(1500)
  await waitFor('app de volta', '!!document.querySelector(".foot .ready")', 60)
  await openEditor()
  fail((await tabs()).join() === 'De antes*<' && (await js(`document.querySelectorAll('.react-flow__node').length`)) === 3, `O fluxo da versão anterior deveria ser a primeira aba: ${await tabs()}`)

  // ---- Seed nova a cada execução
  const seed = () => js(`document.querySelector('${node('1')} .fnode-seed input').value`)
  await run()
  await done()
  fail((await seed()) === '7', 'Sem o dado ligado, a seed não muda.')

  // ---- Várias vezes: sem o dado ligado, a primeira usa a seed do nó e as outras sorteiam
  const setTimes = (/** @type {string} */ v) => js(`(() => { const i = document.querySelector('.flow-times input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(v)}); i.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await setTimes('3')
  await run()
  await done()
  await waitFor('as três no Histórico', `[...document.querySelectorAll('.flow-queue li')].length >= 2`, 10)
  fail((await seed()) !== '7' && history().length === 3, `Três execuções, três imagens (a primeira é a de antes): ${history().length}`)
  // Recusado por falta de ligação: nada roda e a seed fixada fica.
  const fixed = await seed()
  await js(`document.querySelector('.react-flow__edge[data-id="2-3"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))`)
  await key('Delete', 'Delete', 46)
  await waitFor('ligação apagada', `document.querySelectorAll('.react-flow__edge').length === 1`, 5)
  await js(`document.querySelector('.flow-bar .btn.primary').click()`)
  await waitFor('aviso do que falta', `!!document.querySelector('.flow-note[data-kind=error]')`, 5)
  fail((await seed()) === fixed && history().length === 3, 'Execução recusada não pode trocar a seed.')
  await key('z', 'KeyZ', 90, 2)
  await waitFor('ligação de volta', `document.querySelectorAll('.react-flow__edge').length === 2`, 5)
  await setTimes('1')

  // ---- Ligação solta no vazio: a busca só com o que encaixa, e o nó escolhido entra ligado
  const edgeCount = () => js(`document.querySelectorAll('.react-flow__edge').length`)
  const pull = async (/** @type {string} */ from, /** @type {{ x: number, y: number }} */ to) => {
    const a = await at(from)
    const ev = (/** @type {string} */ type, /** @type {number} */ x, /** @type {number} */ y) => app.cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 })
    await ev('mousePressed', a.x, a.y)
    for (const k of [0.3, 0.7, 1]) await ev('mouseMoved', a.x + (to.x - a.x) * k, a.y + (to.y - a.y) * k)
    await ev('mouseReleased', to.x, to.y)
  }
  const loosen = async (/** @type {string} */ from, /** @type {{ x: number, y: number }} */ to) => {
    await pull(from, to)
    await waitFor('busca aberta', `!!document.querySelector('.palette')`, 5)
  }
  const pane = await js(`(() => { const b = document.querySelector('.react-flow__pane').getBoundingClientRect(); return { x: b.x + b.width * 0.5, y: b.y + b.height * 0.8 } })()`)
  await loosen(`${node('2')} .react-flow__handle.source`, pane)
  const offered = await js(`[...document.querySelectorAll('.palette li b')].map(b => b.innerText)`)
  await app.shot('e1-ligacao')
  await app.cdp('Input.insertText', { text: 'Load Checkpoint' })
  await sleep(200)
  fail(offered.length > 0 && !(await js(`document.querySelectorAll('.palette li button').length`)), `Quem não recebe imagem não deveria aparecer: ${offered}`)
  await key('Escape', 'Escape', 27)
  fail((await edgeCount()) === 2, 'Esc não deveria criar nada.')
  await loosen(`${node('2')} .react-flow__handle.source`, pane)
  await app.cdp('Input.insertText', { text: 'PreviewImage' })
  await sleep(200)
  await key('Enter', 'Enter', 13)
  await waitFor('nó novo já ligado', `document.querySelectorAll('.react-flow__edge').length === 3 && document.querySelectorAll('.react-flow__node').length === 4`, 5)
  await key('z', 'KeyZ', 90, 2)
  await waitFor('desfeito de uma vez', `document.querySelectorAll('.react-flow__edge').length === 2 && document.querySelectorAll('.react-flow__node').length === 3`, 5)
  // De uma entrada já ligada: a ligação nova toma o lugar.
  await loosen(`${node('3')} .react-flow__handle.target`, pane)
  await app.cdp('Input.insertText', { text: 'EmptyImage' })
  await sleep(200)
  await key('Enter', 'Enter', 13)
  await waitFor('entrada trocada', `document.querySelectorAll('.react-flow__edge').length === 2 && document.querySelectorAll('.react-flow__node').length === 4`, 5)
  await key('z', 'KeyZ', 90, 2)
  await waitFor('desfeito', `document.querySelectorAll('.react-flow__node').length === 3`, 5)
  console.log('ligação solta e várias vezes: ok', offered.slice(0, 6).join(', '))

  await mouse(await at(`${node('1')} .fnode-seed button`))
  fail(await js(`document.querySelector('${node('1')} .fnode-seed button').getAttribute('aria-pressed') === 'true'`), 'O dado deveria ligar.')
  await run()
  await done()
  const first = await seed()
  await run()
  await done()
  const second = await seed()
  console.log('seeds:', 7, first, second, '|', await states())
  fail(first !== '7' && second !== first, 'Cada execução deveria sortear uma seed.')
  fail(history().length === 5, `Mais duas imagens diferentes no Histórico: ${history().length}`)
  await app.shot('e1-seed')

  // ---- Nome, cor, recolher
  await mouse(await at(`${node('2')} header`, 0.4), { clicks: 2 })
  await waitFor('campo do nome', `document.activeElement?.classList.contains('fnode-name')`, 5)
  await app.cdp('Input.insertText', { text: 'Fundo liso' })
  await key('Enter', 'Enter', 13)
  fail((await js(`document.querySelector('${node('2')} header').innerText`)).includes('Fundo liso'), 'O nome novo deveria aparecer.')
  await mouse(await at(`${node('2')} header`, 0.4), { clicks: 2 })
  await app.cdp('Input.insertText', { text: 'Desisti' })
  await key('Escape', 'Escape', 27)
  fail((await js(`document.querySelector('${node('2')} header').innerText`)).includes('Fundo liso'), 'Esc deveria manter o nome.')
  await menuOn('2')
  await app.shot('e2-menu')
  fail(await js(`document.activeElement?.closest('.flow-menu.context') !== null`), 'O foco deveria ir para o menu.')
  await key('Escape', 'Escape', 27)
  fail(!(await js(`!!document.querySelector('.flow-menu.context')`)), 'Esc deveria fechar o menu.')
  await menuOn('2')
  await js(`document.querySelectorAll('.flow-colors button')[2].click()`)
  await sleep(200)
  await menuOn('2')
  await item('Recolher')
  await sleep(500)
  fail(await js(`!!document.querySelector('${node('2')} .fnode[data-tint][data-collapsed]') && document.querySelector('${node('2')}').offsetHeight < 60`), 'O nó deveria ficar com cor e recolhido.')
  fail((await js(`document.querySelectorAll('.react-flow__edge').length`)) === 2, 'As ligações continuam no nó recolhido.')
  await app.shot('e3-recolhido')
  await run()
  await done()
  fail((await states()).split(',').pop() === 'done' && history().length === 6, 'Recolhido, o fluxo roda igual.')
  await key('z', 'KeyZ', 90, 2)
  fail(!(await js(`!!document.querySelector('${node('2')} .fnode[data-collapsed]')`)), 'Ctrl+Z deveria desfazer o recolher.')

  // ---- Alinhar: os três escolhidos, pelo menu
  await key('a', 'KeyA', 65, 2)
  await menuOn('1')
  await item('Alinhar pelo topo')
  fail((await js(`new Set([...document.querySelectorAll('.react-flow__node')].map(x => Math.round(x.getBoundingClientRect().top))).size`)) === 1, 'Os três deveriam ficar no mesmo topo.')
  // Menu no canto de baixo: não sai do editor.
  const corner = await at('.flow', 0.5, 0.985)
  await mouse(corner, { button: 'right' })
  if (await js(`!!document.querySelector('.flow-menu.context')`)) {
    fail(await js(`(() => { const m = document.querySelector('.flow-menu.context').getBoundingClientRect(), f = document.querySelector('.flow').getBoundingClientRect(); return m.bottom <= f.bottom && m.right <= f.right })()`), 'O menu saiu do editor.')
    await key('Escape', 'Escape', 27)
  }

  // ---- Áudio, numa aba nova (a de agora tem mudanças)
  await drop('som.frames', SOUND)
  await waitFor('aba do som', `document.querySelectorAll('.flow-tab').length === 2`, 10)
  await sleep(800)
  console.log('abas:', await tabs())
  await run()
  await done()
  fail((await states()).split(',').pop() === 'done', `O fluxo de som falhou: ${await js(`document.querySelector('.flow-note')?.innerText`)}`)
  await waitFor('áudio nos nós', `[...document.querySelectorAll('.fnode-audio audio')].length === 3`, 10)
  await waitFor('áudio carregado', `[...document.querySelectorAll('.fnode-audio audio')].every(a => a.readyState >= 1 && Math.abs(a.duration - 1.5) < 0.2)`, 15).catch(async err => {
    console.log(await js(`JSON.stringify([...document.querySelectorAll('.fnode-audio audio')].map(a => [a.src.slice(0, 60), a.readyState, a.duration, a.error?.message]))`))
    throw err
  })
  await app.shot('e4-audio')
  fail(history().length === 6, 'Áudio não entra no Histórico.')
  // Áudio salvo em subpasta não é resultado solto da pasta de saída.
  console.log('áudio:', await js(`JSON.stringify([...document.querySelectorAll('.fnode-audio audio')].map(a => a.src.slice(0, 40)))`))

  // --no-card: no lugar do fluxo padrão, um lento só de processador (nenhum modelo), para a placa ficar quieta.
  {
  const quiet = process.argv.includes('--no-card')
  const slow = quiet ? 'lento' : 'Sem título'
  // ---- Resultado que chega com a aba fora da vista
  if (quiet) await drop('lento.frames', SLOW)
  else await js(`document.querySelector('.flow-tab-new').click()`)
  await waitFor('aba nova', `document.querySelectorAll('.flow-tab').length === 3 && document.querySelectorAll('.react-flow__node').length === ${quiet ? SLOW.nodes.length : 7}`, 10)
  await sleep(600)
  await run()
  await waitFor('rodando', `!!document.querySelector('.fnode[data-status=running]')`, 60)
  await tabNamed('De antes')
  await sleep(500)
  fail((await js(`document.querySelectorAll('.react-flow__node').length`)) === 3 && !(await js(`!!document.querySelector('.fnode[data-status=running]')`)), 'A outra aba não pode mostrar o andamento da que roda.')
  await done()
  await sleep(500)
  fail((await js(`document.querySelector('${node('2')} header').innerText`)).includes('Fundo liso'), 'A aba deveria voltar como estava.')
  await key('z', 'KeyZ', 90, 2)
  fail((await js(`new Set([...document.querySelectorAll('.react-flow__node')].map(x => Math.round(x.getBoundingClientRect().top))).size`)) > 1, 'O desfazer da aba continua depois de trocar.')
  await tabNamed(slow)
  await waitFor('imagem na aba que estava fora da vista', `!!document.querySelector('.fnode[data-output] .fnode-images img')`, 10)
  await app.shot('e5-abas')
  fail(history().length === 7, 'A imagem da aba escondida foi para o Histórico.')

  // ---- Fechar: a mudada pergunta, a intocada não
  await js(`document.querySelector('.flow-tab[data-on] .flow-tab-close').click()`)
  await sleep(500)
  fail(!(await js(`!!document.querySelector('.confirm-box')`)) && (await tabs()).length === 2, 'Aba sem mudança fecha sem perguntar.')
  await tabNamed('De antes')
  await sleep(400)
  await js(`document.querySelector('.flow-tab[data-on] .flow-tab-close').click()`)
  await waitFor('pergunta', `!!document.querySelector('.confirm-box[open]')`, 5)
  await app.shot('e6-fechar')
  await js(`[...document.querySelectorAll('.confirm-box button')].find(b => b.innerText === 'Cancelar').click()`)
  await sleep(400)
  fail((await tabs()).length === 2, 'Cancelar mantém a aba.')

  // ---- Reabrindo o app
  await sleep(800)
  const kept = await saved(`({ nome: d.name, titulo: d.nodes[1].title, cor: d.nodes[1].color, random: d.nodes[0].random, dirty: d.dirty })`)
  console.log('guardado:', JSON.stringify(kept))
  fail(kept.titulo === 'Fundo liso' && kept.cor && kept.random?.[0] === 'value' && kept.dirty, 'A aba guarda nome, cor e seed nova.')
  await js('location.reload()')
  await sleep(1500)
  await waitFor('app de volta', '!!document.querySelector(".foot .ready")', 60)
  await openEditor()
  fail((await tabs()).length === 2 && (await tabs())[0] === 'De antes*<', `As abas deveriam voltar: ${await tabs()}`)
  fail((await js(`document.querySelector('${node('2')} header').innerText`)).includes('Fundo liso'), 'O fluxo da aba deveria voltar.')

  // ---- Limite de abas
  for (let i = 0; i < 11; i++) {
    await js(`document.querySelector('.flow-tab-new').click()`)
    await sleep(120)
  }
  fail((await tabs()).length === 12 && /12/.test(await js(`document.querySelector('.flow-note')?.innerText ?? ''`)), `Doze abas e o aviso: ${(await tabs()).length}`)
  await app.cdp('Emulation.setDeviceMetricsOverride', { width: 1120, height: 700, deviceScaleFactor: 1, mobile: false })
  await sleep(500)
  await app.shot('e7-doze-abas')
  fail(await js(`(() => { const s = document.querySelector('.flow-tabs').getBoundingClientRect(), b = document.querySelector('.flow-tab-new').getBoundingClientRect(); return b.right <= s.right + 1 })()`), 'Com doze abas na janela mínima, a fila de abas saiu do lugar.')
  await app.cdp('Emulation.clearDeviceMetricsOverride')
  await js(`(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('frames.flow')) localStorage.removeItem(k); location.reload() })()`)
  await sleep(1500)
  await waitFor('app de volta', '!!document.querySelector(".foot .ready")', 60)
  await openEditor()
  }

  // ---- Set e Get da KJNodes e um controle da rgthree, num arquivo do ComfyUI: abre sem as extensões e a imagem chega pelo nome
  const before = history().length
  const ui = (/** @type {number} */ id, /** @type {string} */ type, /** @type {number[]} */ pos, /** @type {any} */ more) => ({ id, type, pos, mode: 0, inputs: [], outputs: [], ...more })
  await drop('por-nome.json', {
    nodes: [
      ui(1, 'EmptyImage', [0, 0], { outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [1] }], widgets_values: [256, 256, 1, 3355647] }),
      ui(2, 'SetNode', [380, 0], { title: 'Set_foto', inputs: [{ name: 'IMAGE', type: 'IMAGE', link: 1 }], outputs: [{ name: '*', type: '*', links: null }], widgets_values: ['foto'] }),
      ui(3, 'GetNode', [380, 260], { title: 'Get_foto', outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [2] }], widgets_values: ['foto'] }),
      ui(4, 'SaveImage', [760, 200], { inputs: [{ name: 'images', type: 'IMAGE', link: 2 }], widgets_values: ['Frames'] }),
      ui(5, 'Fast Groups Bypasser (rgthree)', [0, 400], {}),
    ],
    links: [[1, 1, 0, 2, 0, 'IMAGE'], [2, 3, 0, 4, 0, 'IMAGE']],
    groups: [],
    version: 0.4,
  })
  await waitFor('fluxo com Set e Get', `document.querySelectorAll('.react-flow__node').length === 4 && !!document.querySelector('${node('3')} input, ${node('3')} textarea')`, 15)
  fail(!(await js(`document.querySelector('.flow').innerText.includes('não tem este nó')`)), 'Set e Get deveriam abrir como nós do editor.')
  fail(!(await js(`!!document.querySelector('${node('3')} .fnode-play')`)), 'O Get não roda sozinho: sem botão de rodar.')
  const lines = await js(`[...document.querySelectorAll('.react-flow__edge-path')].map(p => getComputedStyle(p).stroke)`)
  fail(lines.length === 2 && lines[0] === lines[1], `A ligação do Get tem a cor do que ele entrega: ${lines}`)
  await sleep(700)
  await app.shot('editor-por-nome')
  await run()
  await done()
  await waitFor('a imagem pelo nome no resultado', `!!document.querySelector('${node('4')} img')`, 10)
  fail(history().length === before + 1, 'A imagem que passou pelo Set e pelo Get deveria estar no Histórico.')
  console.log('Set e Get: abrem sem a extensão, e a imagem chega pelo nome.')

  // ---- Campos que mudaram de lugar no nó desde que o fluxo foi salvo, e seed que não avisa do valor extra: cada valor no campo dele
  const shown = (/** @type {string} */ id, /** @type {string} */ name) => js(`[...document.querySelectorAll('${node(id)} .fnode-field')].find(f => f.querySelector('span')?.innerText.trim() === '${name}')?.querySelector('input, select, textarea')?.value`)
  await drop('campos.json', {
    nodes: [
      ui(1, 'EmptyImage', [0, 0], { outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [1] }], widgets_values: [3355647, 192, 256, 1], widgets_values_named: { color: 3355647, height: 192, width: 256, batch_size: 1 } }),
      ui(2, 'SaveImage', [380, 0], { inputs: [{ name: 'images', type: 'IMAGE', link: 1 }], widgets_values: ['Frames'] }),
      ui(3, 'Save3DAdvanced', [0, 300], { mode: 4, widgets_values: ['3d/x', '', 640, 480], widgets_values_named: { filename_prefix: '3d/x', viewport_state: '', width: 640, height: 480 } }),
      ui(4, 'TrainLoraNode', [380, 300], { mode: 4, widgets_values: [1, 1, 16, 0.0005, 8, 'AdamW', 'MSE', 77, 'randomize', 'bf16'] }),
    ],
    links: [[1, 1, 0, 2, 0, 'IMAGE']],
    groups: [],
    version: 0.4,
  })
  await waitFor('fluxo com campos trocados', `document.querySelectorAll('.react-flow__node').length === 4 && !!document.querySelector('${node('4')} input')`, 15)
  await sleep(700)
  await app.shot('editor-campos')
  const read = { width: await shown('1', 'largura'), height: await shown('1', 'altura'), w3d: await shown('3', 'largura'), h3d: await shown('3', 'altura'), seed: await shown('4', 'seed'), dtype: await shown('4', 'training dtype') }
  fail(JSON.stringify(read) === JSON.stringify({ width: '256', height: '192', w3d: '640', h3d: '480', seed: '77', dtype: 'bf16' }), `Valor no campo errado: ${JSON.stringify(read)}`)
  const made = history().length
  await run()
  await done()
  fail(history().length === made + 1, 'O fluxo com os campos trocados deveria rodar.')
  console.log('Campos trocados de lugar e seed sem aviso: cada valor no campo dele, e o fluxo roda.')

  // ---- Seed, Any Switch e Power Lora Loader da rgthree: viram nós do motor, e o silenciado dá a vez ao seguinte
  await drop('rgthree.json', {
    nodes: [
      ui(1, 'EmptyImage', [0, 0], { mode: 2, outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [1] }], widgets_values: [256, 256, 1, 16711680] }),
      ui(2, 'EmptyImage', [0, 300], { inputs: [{ name: 'color', type: 'INT', widget: { name: 'color' }, link: 4 }], outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [2] }], widgets_values: [256, 256, 1, 0] }),
      ui(3, 'Any Switch (rgthree)', [380, 100], { inputs: ['any_01', 'any_02', 'any_03'].map((name, i) => ({ name, type: 'IMAGE', link: [1, 2, null][i] })), outputs: [{ name: '*', type: 'IMAGE', links: [3] }] }),
      ui(4, 'SaveImage', [760, 100], { inputs: [{ name: 'images', type: 'IMAGE', link: 3 }], widgets_values: ['Frames'] }),
      ui(5, 'Seed (rgthree)', [-380, 300], { outputs: [{ name: 'SEED', type: 'INT', links: [4] }], widgets_values: [255, '', '', ''] }),
      ui(6, 'CheckpointLoaderSimple', [-380, 640], { outputs: ['MODEL', 'CLIP', 'VAE'].map(name => ({ name, type: name, links: name === 'MODEL' ? [5] : null })), widgets_values: ['x.safetensors'] }),
      ui(7, 'Power Lora Loader (rgthree)', [0, 640], { inputs: [{ name: 'model', type: 'MODEL', link: 5 }, { name: 'clip', type: 'CLIP', link: null }], outputs: [{ name: 'MODEL', type: 'MODEL' }, { name: 'CLIP', type: 'CLIP' }], widgets_values: [{}, { on: true, lora: 'luz suave.safetensors', strength: 0.8 }, { on: false, lora: 'papel.safetensors', strength: 1 }] }),
    ],
    links: [[1, 1, 0, 3, 0, 'IMAGE'], [2, 2, 0, 3, 1, 'IMAGE'], [3, 3, 0, 4, 0, 'IMAGE'], [4, 5, 0, 2, 0, 'INT'], [5, 6, 0, 7, 0, 'MODEL']],
    groups: [],
    version: 0.4,
  })
  await waitFor('fluxo da rgthree', `document.querySelectorAll('.react-flow__node').length === 8`, 15)
  const seen = await js(`document.querySelector('.flow').innerText`)
  fail(!seen.includes('não tem este nó') && seen.includes('Primeiro disponível') && seen.includes('luz suave') && seen.includes('papel'), 'Os três nós da rgthree deveriam abrir como nós do editor.')
  fail((await js(`document.querySelectorAll('.react-flow__edge-path').length`)) === 6, 'As seis ligações deveriam aparecer.')
  await sleep(700)
  await app.shot('editor-rgthree')
  await run()
  await done()
  await waitFor('a imagem do segundo no resultado', `!!document.querySelector('${node('4')} img')`, 10)
  fail(history().length === made + 2, 'A imagem do Primeiro disponível deveria estar no Histórico.')
  // Pular e voltar pelo teclado: o nó que veio pulado de um arquivo precisa ter volta.
  const skip = async () => {
    await js(`document.querySelector('${node('3')} header').dispatchEvent(new MouseEvent('click', { bubbles: true }))`)
    await sleep(200)
    // Com o soltar: tecla que fica apertada faz o editor ignorar o Delete.
    await js(`for (const t of ['keydown', 'keyup']) document.querySelector('${node('3')}').dispatchEvent(new KeyboardEvent(t, { key: 'b', code: 'KeyB', ctrlKey: true, bubbles: true }))`)
    await sleep(300)
    return js(`document.querySelector('${node('3')}').innerText.includes('Pulado')`)
  }
  fail(await skip(), 'Ctrl+B deveria pular o Primeiro disponível.')
  fail(!(await skip()), 'Ctrl+B de novo deveria trazê-lo de volta.')
  console.log('rgthree: Seed, Any Switch e Power Lora Loader abrem e rodam sem a extensão.')
  // ---- mxToolkit: a Seed e os sliders viram números que chegam ao motor, e o Stop e o Reroute só passam
  await drop('mxtoolkit.json', {
    nodes: [
      ui(1, 'mxSlider2D', [0, 0], { title: 'Tamanho', outputs: ['', ''].map((name, i) => ({ name, type: 'INT', links: [i + 1] })), widgets_values: [320, 320, 192, 192, 0, 0] }),
      ui(2, 'mxSeed', [0, 260], { outputs: [{ name: '', type: 'INT', links: [3] }], widgets_values: [16711680] }),
      ui(3, 'mxSlider', [0, 420], { title: 'Escala', outputs: [{ name: '', type: 'FLOAT', links: [4] }], widgets_values: [0, 0.5, 1] }),
      ui(4, 'EmptyImage', [380, 0], { inputs: ['width', 'height', 'color'].map((name, i) => ({ name, type: 'INT', widget: { name }, link: i + 1 })), outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [5] }], widgets_values: [64, 64, 1, 0] }),
      ui(5, 'ImageScaleBy', [760, 0], { inputs: [{ name: 'image', type: 'IMAGE', link: 5 }, { name: 'scale_by', type: 'FLOAT', widget: { name: 'scale_by' }, link: 4 }], outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [6] }], widgets_values: ['nearest-exact', 1] }),
      ui(6, 'mxReroute', [1120, 0], { inputs: [{ name: '', type: '*', link: 6 }], outputs: [{ name: '', type: 'IMAGE', links: [7] }] }),
      ui(7, 'mxStop', [1120, 160], { inputs: [{ name: 'In', type: 'IMAGE', link: 7 }], outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [8] }] }),
      ui(8, 'SaveImage', [1240, 0], { inputs: [{ name: 'images', type: 'IMAGE', link: 8 }], widgets_values: ['Frames'] }),
    ],
    links: [[1, 1, 0, 4, 0, 'INT'], [2, 1, 1, 4, 1, 'INT'], [3, 2, 0, 4, 2, 'INT'], [4, 3, 0, 5, 1, 'FLOAT'], [5, 4, 0, 5, 0, 'IMAGE'], [6, 5, 0, 6, 0, 'IMAGE'], [7, 6, 0, 7, 0, 'IMAGE'], [8, 7, 0, 8, 0, 'IMAGE']],
    groups: [],
    version: 0.4,
  })
  await waitFor('fluxo da mxToolkit', `document.querySelectorAll('.react-flow__node').length === 9`, 15)
  const mx = await js(`document.querySelector('.flow').innerText`)
  fail(!mx.includes('não tem este nó') && ['Tamanho (X)', 'Tamanho (Y)', 'Escala', '1 pausa ficou de fora'].every(t => mx.includes(t)), `Os nós da mxToolkit deveriam abrir como números, com o aviso da pausa: ${mx}`)
  fail((await js(`document.querySelectorAll('.react-flow__edge-path').length`)) === 8, 'As oito ligações deveriam aparecer.')
  await sleep(700)
  await app.shot('editor-mxtoolkit')
  await run()
  await done()
  await waitFor('a imagem no resultado', `document.querySelector('${node('8')} img')?.naturalWidth > 0`, 10)
  const got = await js(`(async () => { const b = await createImageBitmap(await (await fetch(document.querySelector('${node('8')} img').src)).blob()); const c = new OffscreenCanvas(b.width, b.height).getContext('2d'); c.drawImage(b, 0, 0); return [b.width, b.height, ...c.getImageData(5, 5, 1, 1).data].join() })()`)
  fail(got === '160,96,255,0,0,255', `Os números da mxToolkit deveriam chegar ao motor (160x96, vermelho): ${got}`)
  console.log('mxToolkit: Seed, sliders, Stop e Reroute abrem e rodam sem a extensão.')
  // ---- Use Everywhere: o que ela transmite sem fio aparece ligado e roda
  const everywhere = (id, pos, link, rules) => ui(id, 'Anything Everywhere', pos, { inputs: [{ name: 'anything', type: '*', link }], properties: { ue_properties: { version: '7.5', ...rules } } })
  const field = name => ({ name, type: 'INT', widget: { name }, link: null })
  await drop('use-everywhere.json', {
    nodes: [
      ui(1, 'Seed Everywhere', [0, 0], { outputs: [{ name: 'INT', type: 'INT', links: [] }], widgets_values: [255, 'fixed'], properties: { ue_properties: { version: '7.5', input_regex: '^color$' } } }),
      ui(2, 'EmptyImage', [380, 0], { inputs: [field('color')], outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [1] }], widgets_values: [320, 192, 1, 0], properties: { ue_properties: { version: '7.5', widget_ue_connectable: { color: true } } } }),
      everywhere(3, [380, 300], 1, { title_regex: 'Upscale Image By' }),
      ui(4, 'ImageScaleBy', [760, 0], { inputs: [{ name: 'image', type: 'IMAGE', link: null }], outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [2] }], widgets_values: ['nearest-exact', 0.5] }),
      everywhere(5, [760, 300], 2, { input_regex: '^images$' }),
      ui(6, 'SaveImage', [1140, 0], { inputs: [{ name: 'images', type: 'IMAGE', link: null }], widgets_values: ['Frames'] }),
    ],
    links: [[1, 2, 0, 3, 0, 'IMAGE'], [2, 4, 0, 5, 0, 'IMAGE']],
    groups: [],
    version: 0.4,
  })
  await waitFor('fluxo da Use Everywhere', `document.querySelectorAll('.react-flow__node').length === 4 && document.querySelectorAll('.react-flow__edge-path').length === 3`, 15)
  const ue = await js(`document.querySelector('.flow').innerText`)
  fail(!ue.includes('não tem este nó') && !ue.includes('Everywhere'), `Os nós da Use Everywhere deveriam virar ligações: ${ue}`)
  await sleep(700)
  await app.shot('editor-use-everywhere')
  await run()
  await done()
  await waitFor('a imagem no resultado', `document.querySelector('${node('6')} img')?.naturalWidth > 0`, 10)
  const sent = await js(`(async () => { const b = await createImageBitmap(await (await fetch(document.querySelector('${node('6')} img').src)).blob()); const c = new OffscreenCanvas(b.width, b.height).getContext('2d'); c.drawImage(b, 0, 0); return [b.width, b.height, ...c.getImageData(5, 5, 1, 1).data].join() })()`)
  fail(sent === '160,96,0,0,255,255', `O que ela transmite deveria chegar ao motor (160x96, azul): ${sent}`)
  console.log('Use Everywhere: as ligações sem fio aparecem no editor e rodam sem a extensão.')

  // ---- Custom Combo: a lista escrita no nó abre inteira, e a posição da escolha chega ao motor (é a cor da imagem)
  {
    await drop('custom-combo.json', {
      nodes: [
        ui(1, 'CustomCombo', [0, 0], { inputs: [{ name: 'choice', type: 'COMBO', widget: { name: 'choice' }, link: null }], outputs: [{ name: 'STRING', type: 'STRING', links: [] }, { name: 'INDEX', type: 'INT', links: [1] }], widgets_values: ['Forte', 2, 'Suave', 'Normal', 'Forte', 'Total', ''] }),
        ui(2, 'EmptyImage', [380, 0], { inputs: [{ name: 'color', type: 'INT', widget: { name: 'color' }, link: 1 }], outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [2] }], widgets_values: [320, 192, 1, 0] }),
        ui(3, 'SaveImage', [760, 0], { inputs: [{ name: 'images', type: 'IMAGE', link: 2 }], widgets_values: ['Frames'] }),
      ],
      links: [[1, 1, 1, 2, 0, 'INT'], [2, 2, 0, 3, 0, 'IMAGE']],
      groups: [],
      version: 0.4,
    })
    await waitFor('fluxo do Custom Combo', `document.querySelectorAll('.react-flow__node').length === 3 && document.querySelectorAll('.react-flow__edge-path').length === 2`, 15)
    const combo = () => js(`(() => { const n = document.querySelector('${node('1')}'); const s = n.querySelector('select'); return JSON.stringify([s.value, [...s.options].map(o => o.value), [...n.querySelectorAll('input[type=text]')].map(i => i.value)]) })()`)
    const before = await combo()
    fail(before === JSON.stringify(['Forte', ['Suave', 'Normal', 'Forte', 'Total'], ['Suave', 'Normal', 'Forte', 'Total', '']]), `O Custom Combo deveria mostrar a lista do arquivo e mais um campo vazio: ${before}`)
    await sleep(700)
    await app.shot('editor-custom-combo')
    const blue = async () => {
      const old = await js(`document.querySelector('${node('3')} img')?.src ?? ''`)
      await run()
      await done()
      await waitFor('a imagem nova no resultado', `(() => { const i = document.querySelector('${node('3')} img'); return i?.naturalWidth > 0 && i.src !== ${JSON.stringify(old)} })()`, 10)
      return js(`(async () => { const b = await createImageBitmap(await (await fetch(document.querySelector('${node('3')} img').src)).blob()); const c = new OffscreenCanvas(b.width, b.height).getContext('2d'); c.drawImage(b, 0, 0); return c.getImageData(5, 5, 1, 1).data[2] })()`)
    }
    const first = await blue()
    fail(first === 2, `A posição da escolha (2) deveria chegar ao motor: ${first}`)
    await js(`(() => { const s = document.querySelector('${node('1')} select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'Total'); s.dispatchEvent(new Event('change', { bubbles: true })) })()`)
    await sleep(300)
    const second = await blue()
    fail(second === 3, `Trocada a escolha, a posição (3) deveria ir junto: ${second}`)
    // Escrever no campo vazio põe a opção na lista e abre outro campo; apagar a escolhida leva à primeira.
    const write = (/** @type {number} */ k, /** @type {string} */ v) => js(`(() => { const i = document.querySelectorAll('${node('1')} input[type=text]')[${k}]; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(v)}); i.dispatchEvent(new Event('input', { bubbles: true })) })()`)
    await write(4, 'Extra')
    await sleep(300)
    await write(3, '')
    await sleep(300)
    const after = await combo()
    fail(after === JSON.stringify(['Suave', ['Suave', 'Normal', 'Forte', 'Extra'], ['Suave', 'Normal', 'Forte', '', 'Extra', '']]), `A lista mudada no nó deveria valer na hora: ${after}`)
    console.log('Custom Combo: a lista abre inteira, muda no nó, e a posição chega ao motor.')
  }

  // ---- Subgrafo: abre dobrado, com os campos dele; dois cliques entram; o que muda dentro vale fora
  const go = (/** @type {number} */ id, /** @type {number} */ origin_id, /** @type {number} */ origin_slot, /** @type {number} */ target_id, /** @type {number} */ target_slot, type = 'IMAGE') => ({ id, origin_id, origin_slot, target_id, target_slot, type })
  const [FRAME, FLIP] = ['3f0c1d52-0000-4000-8000-000000000001', '3f0c1d52-0000-4000-8000-000000000002']
  await drop('dobrado.json', {
    nodes: [
      ui(1, FRAME, [0, 0], { inputs: [{ name: 'width', label: 'Largura da cena', type: 'INT', widget: { name: 'width' }, link: null }, { name: 'color', type: 'INT', widget: { name: 'color' }, link: null }], outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [1] }], widgets_values: [160, 255], widgets_values_named: { width: 160, color: 255 } }),
      ui(2, 'SaveImage', [420, 0], { inputs: [{ name: 'images', type: 'IMAGE', link: 1 }], widgets_values: ['Frames'] }),
    ],
    links: [[1, 1, 0, 2, 0, 'IMAGE']],
    groups: [],
    version: 0.4,
    definitions: {
      subgraphs: [
        { id: FLIP, name: 'Inverter cores', inputs: [{ name: 'image', type: 'IMAGE' }], outputs: [{ name: 'IMAGE', type: 'IMAGE' }], nodes: [ui(20, 'ImageInvert', [0, 0], { inputs: [{ name: 'image', type: 'IMAGE', link: 1 }], outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [2] }] })], links: [go(1, -10, 0, 20, 0), go(2, 20, 0, -20, 0)] },
        {
          id: FRAME, name: 'Quadro de cor', inputs: [{ name: 'width', label: 'Largura da cena', type: 'INT' }, { name: 'color', type: 'INT' }], outputs: [{ name: 'IMAGE', type: 'IMAGE' }],
          nodes: [
            ui(10, 'EmptyImage', [0, 0], { inputs: [{ name: 'width', type: 'INT', widget: { name: 'width' }, link: 1 }, { name: 'color', type: 'INT', widget: { name: 'color' }, link: 2 }], outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [3, 5] }], widgets_values: [64, 96, 1, 0] }),
            ui(11, FLIP, [400, 0], { inputs: [{ name: 'image', type: 'IMAGE', link: 3 }], outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [4] }] }),
            ui(12, 'PreviewImage', [400, 260], { inputs: [{ name: 'images', type: 'IMAGE', link: 5 }] }),
          ],
          links: [go(1, -10, 0, 10, 0, 'INT'), go(2, -10, 1, 10, 1, 'INT'), go(3, 10, 0, 11, 0), go(4, 11, 0, -20, 0), go(5, 10, 0, 12, 0)],
        },
      ],
    },
  })
  const count = (/** @type {number} */ k) => `document.querySelectorAll('.react-flow__node').length === ${k}`
  const trail = () => js(`[...document.querySelectorAll('.flow-crumbs li button')].map(b => b.innerText.trim())`)
  const pixel = (/** @type {string} */ id) => js(`(async () => { const i = [...document.querySelectorAll('${node(id)} .fnode-images img')].pop(); const b = await createImageBitmap(i.src.startsWith('data:') ? i : await (await fetch(i.src)).blob()); const c = new OffscreenCanvas(b.width, b.height).getContext('2d'); c.drawImage(b, 0, 0); return [b.width, b.height, ...c.getImageData(5, 5, 1, 1).data].slice(0, 5).join() })()`)
  const setField = (/** @type {string} */ id, /** @type {string} */ name, /** @type {string} */ v) =>
    js(`(() => { const i = [...document.querySelectorAll('${node(id)} .fnode-field')].find(f => f.querySelector('span')?.innerText.trim() === '${name}').querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '${v}'); i.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await waitFor('fluxo com subgrafo', `${count(2)} && !!document.querySelector('${node('1')} .fnode[data-sub]')`, 15)
  await sleep(700)
  fail((await shown('1', 'Largura da cena')) === '160' && (await shown('1', 'color')) === '255', 'O nó dobrado deveria mostrar os campos com os valores dele.')
  await run()
  await done()
  await waitFor('a imagem do subgrafo', `document.querySelector('${node('2')} img')?.naturalWidth > 0 && !!document.querySelector('${node('1')} .fnode-images img')`, 10)
  await app.shot('editor-subgrafo')
  fail((await pixel('2')) === '160,96,255,255,0', `A cor do nó de fora, invertida pelo subgrafo de dentro: ${await pixel('2')}`)
  // Entrar: dois cliques no nó.
  await mouse(await at(`${node('1')} header`, 0.4), { clicks: 2 })
  await waitFor('dentro do subgrafo', `${count(5)} && !!document.querySelector('.flow-crumbs')`, 5)
  await sleep(900)
  await app.shot('editor-subgrafo-dentro')
  fail((await trail()).join('>') === 'dobrado>Quadro de cor', `A trilha: ${await trail()}`)
  const within = await js(`document.querySelector('${node('10')}').innerText`)
  fail(within.includes('definido fora') && (await js(`document.querySelector('${node('10')} .fnode').dataset.status`)) === 'done', `O nó de dentro mostra o que rodou e o que vem de fora: ${within}`)
  fail(await js(`(() => { const c = document.querySelector('.flow-crumbs').getBoundingClientRect(), b = document.querySelector('.flow-bar.left').getBoundingClientRect(); return c.top >= b.bottom && [...document.querySelectorAll('.react-flow__node')].every(n => n.getBoundingClientRect().top >= c.bottom) })()`), 'A trilha não pode cobrir a barra nem os nós.')
  // As bordas não se apagam.
  await key('a', 'KeyA', 65, 2)
  await key('Delete', 'Delete', 46)
  await waitFor('só as bordas', count(2), 5)
  await key('z', 'KeyZ', 90, 2)
  await waitFor('de volta', count(5), 5)
  // Mudar dentro, entrar mais um e voltar com Esc.
  await setField('10', 'altura', '48')
  await js(`document.querySelector('${node('11')} .fnode-open.enter').click()`)
  await waitFor('no subgrafo de dentro', count(3), 5)
  fail((await trail()).length === 3, `A trilha tem os três: ${await trail()}`)
  await key('Escape', 'Escape', 27)
  await waitFor('um acima', count(5), 5)
  // Só até um nó de dentro.
  await js(`document.querySelector('${node('11')} .fnode-play').click()`)
  await done()
  await waitFor('prévia no nó de dentro', `document.querySelector('${node('11')} .fnode-images img')?.naturalWidth === 160`, 10)
  fail((await pixel('11')) === '160,48,255,255,0', `Até o nó de dentro, com a altura nova: ${await pixel('11')}`)
  await js(`document.querySelector('.flow-crumbs li button').click()`)
  await waitFor('de volta ao fluxo', `${count(2)} && !document.querySelector('.flow-crumbs')`, 5)
  fail(await js(`document.querySelector('${node('1')}').classList.contains('selected')`), 'De volta, o subgrafo fica selecionado.')
  await run()
  await done()
  await waitFor('a imagem nova', `document.querySelector('${node('2')} img')?.naturalHeight === 48`, 10)
  // Só até o nó dobrado: roda o que tem dentro e mostra nele o que ele entrega.
  await js(`document.querySelector('${node('1')} .fnode-play').click()`)
  await sleep(400)
  await done()
  await waitFor('prévia no nó dobrado', `document.querySelectorAll('${node('1')} .fnode-images img').length === 2`, 10)
  fail((await states()).split(',').pop() === 'done' && (await js(`document.querySelector('${node('1')} .fnode').dataset.status`)) === 'done', `Executar até o subgrafo: ${await states()}`)
  // O que falta num nó de dentro aparece no nó dobrado, e some quando volta.
  await mouse(await at(`${node('1')} header`, 0.4), { clicks: 2 })
  await waitFor('dentro, para tirar uma ligação', count(5), 5)
  const linked = await js(`document.querySelectorAll('.react-flow__edge').length`)
  await js(`[...document.querySelectorAll('.react-flow__edge')].find(e => e.dataset.id.includes('11') && !e.dataset.id.startsWith('11')).dispatchEvent(new MouseEvent('click', { bubbles: true }))`)
  await key('Delete', 'Delete', 46)
  await waitFor('ligação de dentro apagada', `document.querySelectorAll('.react-flow__edge').length === ${linked - 1}`, 5)
  await key('Escape', 'Escape', 27)
  await waitFor('fora', count(2), 5)
  await js(`document.querySelector('.flow-bar .btn.primary').click()`)
  await waitFor('erro no nó dobrado', `document.querySelector('${node('1')} .fnode').dataset.status === 'error' && !!document.querySelector('.flow-note[data-kind=error]')`, 5)
  await app.shot('editor-subgrafo-erro')
  await key('z', 'KeyZ', 90, 2)
  await waitFor('ligação de volta', `${count(5)} && document.querySelectorAll('.react-flow__edge').length === ${linked}`, 5)
  await key('Escape', 'Escape', 27)
  await waitFor('fora de novo', count(2), 5)
  await run()
  await done()
  fail((await states()).split(',').pop() === 'done' && (await js(`document.querySelector('${node('1')} .fnode').dataset.status`)) === 'done', 'Com a ligação de volta, roda e o erro some.')
  // Desfazer de fora leva a tela aonde a mudança foi.
  await key('z', 'KeyZ', 90, 2)
  await waitFor('desfazer entra no subgrafo', `${count(5)} && !!document.querySelector('.flow-crumbs')`, 5)
  fail((await shown('10', 'altura')) === '96', `Ctrl+Z deveria voltar a altura: ${await shown('10', 'altura')}`)
  await key('y', 'KeyY', 89, 2)
  await waitFor('refazer', `${count(2)} || [...document.querySelectorAll('${node('10')} input')].some(i => i.value === '48')`, 5)
  if (await js(`!!document.querySelector('.flow-crumbs')`)) await key('Escape', 'Escape', 27)
  await waitFor('no fluxo', count(2), 5)
  // Colar: a cópia é outro subgrafo, e mudar um não muda o outro.
  await mouse(await at(`${node('1')} header`, 0.4))
  await key('d', 'KeyD', 68, 2)
  await waitFor('cópia', count(3), 5)
  await sleep(700)
  const pair = await saved(`d.nodes.filter(n => d.subs.some(s => s.id === n.type)).map(n => n.type)`)
  fail(pair.length === 2 && pair[0] !== pair[1] && (await saved('d.subs.length')) === 4, `A cópia deveria ter o seu: ${pair}`)
  await key('z', 'KeyZ', 90, 2)
  await waitFor('sem a cópia', count(2), 5)
  // Outra aba e volta: continua dentro. Reabrindo o app, o fluxo volta dobrado.
  await mouse(await at(`${node('1')} header`, 0.4), { clicks: 2 })
  await waitFor('dentro', count(5), 5)
  const inside = await js(`[...document.querySelectorAll('.flow-tab [role=tab]')].findIndex(t => t.getAttribute('aria-selected') === 'true')`)
  await js(`document.querySelectorAll('.flow-tab [role=tab]')[${inside ? 0 : 1}].click()`)
  await waitFor('outra aba', `!document.querySelector('.flow-crumbs')`, 5)
  await js(`document.querySelectorAll('.flow-tab [role=tab]')[${inside}].click()`)
  await waitFor('ainda dentro', `${count(5)} && !!document.querySelector('.flow-crumbs')`, 5)
  await app.cdp('Emulation.setDeviceMetricsOverride', { width: 1120, height: 700, deviceScaleFactor: 1, mobile: false })
  await sleep(500)
  await app.shot('editor-subgrafo-minima')
  fail(await js(`(() => { const c = document.querySelector('.flow-crumbs').getBoundingClientRect(), b = document.querySelector('.flow-bar.left').getBoundingClientRect(), q = document.querySelector('.flow-queue')?.getBoundingClientRect(); return c.top >= b.bottom && (!q || c.right <= q.left) })()`), 'Na janela mínima, a trilha bate na barra ou na fila.')
  await app.cdp('Emulation.clearDeviceMetricsOverride', {})
  await sleep(600)
  await js('location.reload()')
  await sleep(1500)
  await waitFor('app de volta', '!!document.querySelector(".foot .ready")', 60)
  await openEditor()
  fail((await js(count(2))) && (await shown('1', 'Largura da cena')) === '160', 'Reaberto, o fluxo deveria voltar dobrado.')
  await mouse(await at(`${node('1')} header`, 0.4), { clicks: 2 })
  await waitFor('dentro, depois de reabrir', count(5), 5)
  fail((await shown('10', 'altura')) === '48', 'A mudança de dentro deveria ter ficado guardada.')
  await key('Escape', 'Escape', 27)
  console.log('Subgrafo: abre dobrado, entra, muda, volta, roda, desfaz, copia e reabre.')

  // ---- Desfazer o subgrafo e fazer outro dos nós dele: a imagem é a mesma, e o que já rodou continua à vista
  const same = async (/** @type {string} */ when) => {
    await run()
    await done()
    fail((await states()).split(',').pop() === 'done', `${when}: não rodou: ${await js(`document.querySelector('.flow-note')?.innerText`)}`)
    await sleep(400)
    fail((await pixel('2')) === '160,48,255,255,0', `${when}: a imagem mudou: ${await pixel('2')}`)
  }
  await waitFor('fora, para desfazer', count(2), 5)
  await same('Dobrado')
  await menuOn('1')
  await item('Desfazer o subgrafo')
  await waitFor('os nós de dentro no plano', count(4), 5)
  await sleep(700)
  await app.shot('editor-subgrafo-desfeito')
  const piled = await js(`(() => { const b = [...document.querySelectorAll('.react-flow__node')].map(n => [n.dataset.id, n.getBoundingClientRect()]); return b.flatMap(([i, p]) => b.filter(([j, q]) => i < j && p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom).map(([j]) => i + '+' + j)).join() })()`)
  fail(!piled, `Desfeito, um nó caiu em cima de outro: ${piled}`)
  fail((await shown('10', 'largura')) === '160' && (await shown('10', 'altura')) === '48', 'Desfeito, o valor do nó dobrado vai para o de dentro.')
  fail(await js(`!!document.querySelector('${node('12')} .fnode-images img') && document.querySelector('${node('10')} .fnode').dataset.status === 'done'`), 'O que já tinha rodado deveria continuar à vista.')
  fail((await js(`[...document.querySelectorAll('.react-flow__node.selected')].map(n => n.dataset.id).sort().join()`)) === '10,11,12', 'Os que voltaram ficam selecionados.')
  await same('Desfeito')
  await key('E', 'KeyE', 69, 2 | 8)
  await waitFor('dobrado de novo', `${count(2)} && !!document.querySelector('.react-flow__node.selected .fnode[data-sub] .fnode-images img')`, 5)
  await sleep(700)
  await app.shot('editor-subgrafo-feito')
  await same('Feito da seleção')
  // Dentro dele, mais um, de um nó só.
  await js(`document.querySelector('.fnode[data-sub] .fnode-open.enter').click()`)
  await waitFor('dentro do novo', count(5), 5)
  await sleep(700)
  await menuOn('10')
  await item('Fazer um subgrafo')
  await waitFor('dois dobrados dentro', `${count(5)} && document.querySelectorAll('.fnode[data-sub]').length === 2 && !document.querySelector('${node('10')}')`, 5)
  await app.shot('editor-subgrafo-dentro-feito')
  await key('Escape', 'Escape', 27)
  await waitFor('fora do novo', count(2), 5)
  await same('Um dentro do outro')
  fail((await saved('d.subs.length')) === 3, `O arquivo da aba deveria ter três subgrafos: ${await saved('d.subs.length')}`)
  // Desfazer (Ctrl+Z) volta cada passo.
  await key('z', 'KeyZ', 90, 2)
  await waitFor('sem o de dentro', `${count(5)} && document.querySelectorAll('.fnode[data-sub]').length === 1`, 5)
  await key('z', 'KeyZ', 90, 2)
  await waitFor('soltos', count(4), 5)
  await key('z', 'KeyZ', 90, 2)
  await waitFor('o do começo', `${count(2)} && !!document.querySelector('${node('1')} .fnode[data-sub]')`, 5)
  await same('De volta ao começo')
  console.log('Subgrafo: desfaz, faz da seleção e um dentro do outro, com a mesma imagem.')

  // ---- As portas de um subgrafo pronto: nova entrada e nova saída puxando da borda, outro nome, tirar
  const enter = async () => {
    await mouse(await at(`${node('1')} header`, 0.4), { clicks: 2 })
    await waitFor('dentro, nas portas', count(5), 5)
    await sleep(900)
  }
  const leave = async () => {
    await key('Escape', 'Escape', 27)
    await waitFor('fora, das portas', count(2), 5)
    await sleep(500)
  }
  const ends = (/** @type {string} */ id) => js(`[...document.querySelectorAll('${node(id)} .fnode-port')].map(p => p.innerText.trim()).join()`)
  const socket = (/** @type {string} */ id, /** @type {string} */ h) => `${node(id)} .react-flow__handle[data-handleid="${h}"]`
  await enter()
  fail((await ends('IN')) === 'Largura da cena,color,Nova entrada' && (await ends('OUT')) === 'imagem,Nova saída', `As bordas: ${await ends('IN')} | ${await ends('OUT')}`)
  await pull(socket('IN', 'o2'), await at(socket('10', 'i:height')))
  await waitFor('a entrada nova', `document.querySelectorAll('${node('IN')} .fnode-port').length === 4`, 5)
  await pull(socket('10', 'o0'), await at(socket('OUT', 'i:+')))
  await waitFor('a saída nova', `document.querySelectorAll('${node('OUT')} .fnode-port').length === 3`, 5)
  // Da ponta nova de uma à da outra não passa nada.
  await pull(socket('IN', 'o3'), await at(socket('OUT', 'i:+')))
  await sleep(300)
  fail((await ends('IN')).split(',').length === 4 && (await ends('OUT')).split(',').length === 3, `Ponta nova com ponta nova: ${await ends('IN')} | ${await ends('OUT')}`)
  // Outro nome: Esc desiste e não sai do subgrafo, Enter guarda.
  const nameOf = async (/** @type {string} */ text, /** @type {string} */ end) => {
    await mouse(await at(`${node('IN')} .fnode-port:nth-child(3) .fnode-port-name`))
    await waitFor('o campo do nome', `document.activeElement?.classList.contains('fnode-name')`, 5)
    await app.cdp('Input.insertText', { text })
    await key(end, end, end === 'Enter' ? 13 : 27)
  }
  await nameOf('Desisti', 'Escape')
  fail(await js(count(5)), 'Esc no nome da porta não pode sair do subgrafo.')
  await nameOf('Altura da cena', 'Enter')
  fail((await ends('IN')) === 'Largura da cena,color,Altura da cena,Nova entrada', `O nome novo: ${await ends('IN')}`)
  await sleep(300)
  await mouse(await at(`${node('IN')} .fnode-port:nth-child(3) .fnode-port-name`), { clicks: 0 })
  await app.shot('editor-subgrafo-portas')
  fail(await js(`document.querySelector('${node('10')}').innerText.split('definido fora').length === 4`), 'O campo ligado à entrada nova é definido fora.')
  await leave()
  fail((await shown('1', 'Altura da cena')) === '48' && (await js(`document.querySelectorAll('${node('1')} .react-flow__handle.source').length`)) === 2, `O nó dobrado: altura ${await shown('1', 'Altura da cena')}`)
  await setField('1', 'Altura da cena', '64')
  await run()
  await done()
  await waitFor('a imagem com a altura de fora', `document.querySelector('${node('2')} img')?.naturalHeight === 64`, 10)
  await app.shot('editor-subgrafo-portas-fora')
  // A primeira saída sai: a nova toma o lugar dela, e a ligação de fora some.
  await enter()
  await js(`document.querySelector('${node('OUT')} .fnode-port-drop').click()`)
  await waitFor('uma saída a menos', `document.querySelectorAll('${node('OUT')} .fnode-port').length === 2`, 5)
  // A altura também sai: o valor que estava fora vai para o campo.
  await js(`document.querySelector('${node('IN')} .fnode-port:nth-child(3) .fnode-port-drop').click()`)
  await waitFor('uma entrada a menos', `document.querySelectorAll('${node('IN')} .fnode-port').length === 3`, 5)
  fail((await shown('10', 'altura')) === '64', `O valor de fora vai para dentro: ${await shown('10', 'altura')}`)
  await leave()
  fail(!(await shown('1', 'Altura da cena')) && !(await edgeCount()), 'Fora, o campo e a ligação da saída tirada somem.')
  await pull(socket('1', 'o0'), await at(socket('2', 'i:images')))
  await waitFor('ligada na saída que ficou', `document.querySelectorAll('.react-flow__edge').length === 1`, 5)
  await run()
  await done()
  fail((await pixel('2')) === '160,64,0,0,255', `A saída que ficou é a cor sem inverter: ${await pixel('2')}`)
  // Ctrl+Z volta tudo, um passo por vez, até a primeira porta.
  for (let k = 0; k < 12 && !(await js(`document.querySelectorAll('${node('IN')} .fnode-port').length === 3 && document.querySelectorAll('${node('OUT')} .fnode-port').length === 2 && [...document.querySelectorAll('${node('10')} input')].some(i => i.value === '48')`)); k++) await key('z', 'KeyZ', 90, 2)
  fail((await ends('IN')) === 'Largura da cena,color,Nova entrada' && (await shown('10', 'altura')) === '48', `Desfeito: ${await ends('IN')}, altura ${await shown('10', 'altura')}`)
  await leave()
  await same('Portas desfeitas')
  console.log('Subgrafo: entrada e saída novas, outro nome e tirar, com o valor e as ligações no lugar.')

  // ---- Ao abrir, nenhum nó atrás da barra: inteiro quando cabe a 60%, senão do começo; "Ajustar à tela" também
  const api = Object.fromEntries([...Array(24)].map((_, k) => [k + 1, { class_type: 'ImageScaleBy', inputs: { image: k % 6 ? [String(k), 0] : undefined, upscale_method: 'nearest-exact', scale_by: 1 } }]))
  const short = Object.fromEntries(Object.entries(api).slice(0, 5))
  const inView = () =>
    js(`(() => { const f = document.querySelector('.react-flow').getBoundingClientRect(), bar = document.querySelector('.flow-bar.left').getBoundingClientRect(); const r = [...document.querySelectorAll('.react-flow__node')].map(n => n.getBoundingClientRect()); const inside = r.filter(b => b.right > f.left && b.left < f.right && b.bottom > f.top && b.top < f.bottom); return { zoom: parseInt(document.querySelector('.flow-zoom-value').innerText), hidden: inside.filter(b => b.top < bar.bottom || b.left < f.left).length, whole: r.filter(b => b.left >= f.left && b.right <= f.right && b.top >= bar.bottom && b.bottom <= f.bottom).length } })()`)
  for (const [w, h] of [[1440, 900], [1120, 700]]) {
    await app.cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false })
    for (const [name, doc] of /** @type {const} */ ([['5 nós', short], ['24 nós', api]])) {
      await drop('enquadrar.json', doc)
      await waitFor(`fluxo de ${name}`, `document.querySelectorAll('.react-flow__node').length === ${Object.keys(doc).length}`, 15)
      await sleep(900)
      const open = await inView()
      await app.shot(`editor-abre-${w}-${Object.keys(doc).length}`)
      await js(`document.querySelector('.flow-zoom button:last-child').click()`)
      await sleep(700)
      const fit = await inView()
      console.log(`${w}x${h}, ${name}: ao abrir ${JSON.stringify(open)}, ajustado ${JSON.stringify(fit)}`)
      fail(!open.hidden && !fit.hidden && open.whole > 0 && fit.whole >= open.whole, 'Nó escondido atrás da barra ou fora da esquerda.')
      if (w === 1440 && doc === short) fail(open.whole === 5, 'Um fluxo que cabe a 60% deveria abrir inteiro.')
    }
  }
  await app.cdp('Emulation.clearDeviceMetricsOverride', {})
  console.log('APROVADO: abas, menu, nome, cor, recolher, alinhar, seed nova, áudio, Set e Get e o enquadramento no editor de nós.')
} finally {
  app?.close()
  await sleep(3000)
  clean()
}
