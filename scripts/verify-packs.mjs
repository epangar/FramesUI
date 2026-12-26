// Prova das extensões pequenas (a Detail Daemon pede só a matplotlib e a Image Saver, a piexif; as outras, biblioteca nenhuma), no app real, numa pasta de dados à parte (<FRAMES_HOME>-packs, apagada no fim):
// instalar pela tela, os nós que o motor carrega contra a lista, um fluxo com eles no editor, desligar, ligar e remover.
// O motor é uma cópia do instalado neste PC, e o Python dele também, com os arquivos por link: instalar e remover biblioteca só cria e
// apaga nomes na cópia. Não gera imagem com modelo. A KJNodes, que instala muitas bibliotecas, é o verify:ext. Uso: npm run verify:packs
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, rmSync, truncateSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { EXTENSIONS, protectedPins } from '../src/engine/extensions.mjs'
import { ENGINES, enginePaths, engineVersion, ensureUv, framesHome } from '../src/engine/install.mjs'
import { LANGS } from '../src/i18n.mjs'
import { launch, sleep } from './cdp.mjs'

/** @param {unknown} ok @param {string} text */
const fail = (ok, text) => {
  if (!ok) throw new Error(text)
}
const ID = 'ComfyUI-Custom-Scripts'
const ext = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === ID))
const CROP = 'ComfyUI-Inpaint-CropAndStitch'
const crop = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === CROP))
const DETAIL = 'ComfyUI-Detail-Daemon'
const detail = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === DETAIL))
const INPAINT = 'comfyui-inpaint-nodes'
const inpaint = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === INPAINT))
const SAVER = 'ComfyUI-Image-Saver'
const saver = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === SAVER))
const LOGIC = 'ComfyUI-Logic'
const logic = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === LOGIC))
const SELECT = 'ComfyUI-Image-Selector'
const selector = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === SELECT))
const MATH = 'ComfyMath'
const maths = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === MATH))
const EASY = 'ComfyUI-InpaintEasy'
const easy = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === EASY))
const PROMPT = 'comfyui-prompt-control'
const prompter = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === PROMPT))
const KREA = 'comfyui-krea2edit'
const krea = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === KREA))
const WEIGHT = 'ComfyUI_ADV_CLIP_emb'
const weigher = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === WEIGHT))
const OSTRIS = 'ComfyUI-Krea2-Ostris-Edit'
const ostris = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === OSTRIS))
const REDUX = 'ComfyUI_AdvancedRefluxControl'
const redux = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === REDUX))
const GUIDE = 'ComfyUI-Adaptive-Guidance'
const guide = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === GUIDE))
const STYLE = 'ComfyUI-Krea2-StyleTransfer'
const styler = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === STYLE))
const LIGHT = 'ComfyUI-IC-Light-Native'
const lighter = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === LIGHT))
const CURVE = 'ComfyUI_SigmoidOffsetScheduler'
const curver = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === CURVE))
const CUTOFF = 'ComfyUI_Cutoff'
const cutter = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === CUTOFF))
const MOE = 'ComfyUI-WanMoEScheduler'
const shifter = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === MOE))
const LAYERS = 'comfyui-krea2-conditioning'
const layerer = /** @type {import('../src/engine/extensions.mjs').Extension} */ (EXTENSIONS.find(e => e.id === LAYERS))
const real = framesHome()
const home = `${real}-packs`
const from = enginePaths(real, 'frames')
const { data, engine, extensions, python } = enginePaths(home, 'frames')
const venv = path.join(engine, '.venv')
const clean = () => rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
/** Copia uma pasta com um link para cada arquivo. O cache do Python vai junto: ele troca o arquivo inteiro, nunca escreve por cima. @param {string} src @param {string} dst */
const linkTree = (src, dst) => {
  mkdirSync(dst, { recursive: true })
  for (const e of readdirSync(src, { withFileTypes: true })) {
    if (e.isDirectory()) linkTree(path.join(src, e.name), path.join(dst, e.name))
    else linkSync(path.join(src, e.name), path.join(dst, e.name))
  }
}
const has = engineVersion(from.engine, 'frames')
fail(has === ENGINES.frames.tag, `O motor em ${from.engine} é ${has}, e o app pede ${ENGINES.frames.tag}.`)
clean()
for (const d of [path.join(data, 'output'), path.join(data, 'input'), '.verify']) mkdirSync(d, { recursive: true })
cpSync(from.engine, engine, { recursive: true, filter: f => !/[\\/](\.venv|\.git|__pycache__)$/.test(f) })
linkTree(path.join(from.engine, '.venv'), venv)
writeFileSync(path.join(data, 'frames-history.json'), '[]')
Object.assign(process.env, { FRAMES_HOME: home, FRAMES_ENGINE: 'frames', FRAMES_LANG: '', FRAMES_TEST_LIBRARY: path.join(home, 'resultados') })
const uv = await ensureUv(home, () => {})
const pip = (/** @type {string[]} */ ...args) => execFileSync(uv, ['pip', ...args, '--python', python], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
const realLibs = () => execFileSync(uv, ['pip', 'freeze', '--python', from.python], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
const before = realLibs()

let app
try {
  const libs = pip('freeze')
  app = await launch()
  const { js, shot, waitFor } = app
  // As abas do editor ficam no perfil das provas: sem limpar, cada rodada soma as dela até o limite de 12.
  await js(`(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('frames.flow')) localStorage.removeItem(k); window.before = true; location.reload() })()`)
  await waitFor('a página de novo', '!window.before && !!document.querySelector(".nav-item")', 30)
  const row = `document.getElementById('ext-${ID}')`
  const press = (/** @type {string} */ scope, /** @type {string} */ text) => js(`[...${scope}.querySelectorAll('.btn')].find(b => b.innerText === ${JSON.stringify(text)}).click()`)
  const state = (/** @type {string} */ text, seconds = 120, at = row) => waitFor(`extensão "${text}"`, `${at}?.querySelector('.ext-state')?.innerText === '${text}' && !${at}.querySelector('.ext-step')`, seconds)
  const loaded = () => js(`window.api.catalog().then(c => Object.keys(c).filter(n => n.endsWith('|pysssss')).sort())`)
  const run = (/** @type {Record<string, unknown>} */ graph) => js(`window.api.runFlow(${JSON.stringify(graph)}, { run: 'p' + Math.random() })`)
  const node = (/** @type {string} */ type, inputs = {}) => ({ class_type: `${type}|pysssss`, inputs })
  const see = (/** @type {string} */ id, n = 0) => ({ class_type: 'PreviewAny', inputs: { source: [id, n] } })
  const lang = async (/** @type {string} */ to) => {
    await js(`(() => { const s = document.querySelector('.field.lang select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, '${to}'); s.dispatchEvent(new Event('change', { bubbles: true })) })()`)
    await waitFor(to, `document.documentElement.lang === '${to}'`, 20)
  }
  const page = (/** @type {string} */ icon) => js(`document.querySelector('.nav-item:has([data-icon=${icon}])')?.click()`)
  const openList = async () => {
    await js(`document.querySelector('[popover] .nav-item:has([data-icon=extensions]), .nav-item:has([data-icon=extensions])').click()`)
    await waitFor('tela de extensões', `!!${row}`, 20)
  }

  await waitFor('motor ligado', '!!document.querySelector(".foot .ready")', 300)
  await page('settings')
  await waitFor('Ajustes', '!!document.querySelector(".field.lang select")', 20)
  await lang('pt-BR')
  fail(!(await loaded()).length, 'Os nós já estavam no motor antes de instalar.')
  await openList()
  await state('Não instalada', 20)
  await press(row, 'Instalar')
  await waitFor('aviso', `!!${row}.querySelector('.ext-confirm')`, 5)
  await js(`${row}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-1-aviso')
  await press(`${row}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada')
  await shot('packs-2-ligada')
  fail(JSON.stringify(await loaded()) === JSON.stringify([...ext.nodes].sort()), `Os nós do motor não são os da lista: ${await loaded()}`)
  fail(pip('freeze') === libs, 'As bibliotecas do motor mudaram.')
  console.log('instalada:', ext.nodes.length, 'nós, os da lista; bibliotecas iguais')

  // Cada nó que roda sem modelo, pelo mesmo caminho do editor.
  const text = 'olá 日本 é'
  const all = await run({
    1: node('MathExpression', { expression: '(a + 3) * 4', a: 2 }), 2: see('1'),
    3: node('StringFunction', { action: 'append', tidy_tags: 'yes', text_a: 'um', text_b: 'dois', text_c: '' }), 4: node('ShowText', { text: ['3', 0] }),
    5: node('ShowText', { text: ['6', 0] }), 6: node('StringFunction', { action: 'replace', tidy_tags: 'no', text_a: 'x', text_b: 'x', text_c: text }),
    7: { class_type: 'EmptyImage', inputs: { width: 800, height: 400, batch_size: 1, color: 255 } }, 8: node('ConstrainImage', { images: ['7', 0], max_width: 400, max_height: 400, min_width: 0, min_height: 0, crop_if_required: 'no' }), 9: { class_type: 'PreviewImage', inputs: { images: ['8', 0] } },
  })
  fail(all.ok, `Os nós não rodaram: ${all.message}`)
  console.log('textos:', JSON.stringify(all.texts))
  fail(all.texts[2][0] === '20' && all.texts[4][0] === 'um, dois' && all.texts[5][0] === text, 'Um nó devolveu o texto errado.')
  const wide = await js(`new Promise(ok => { const i = new Image(); i.onload = () => ok([i.width, i.height]); i.src = ${JSON.stringify(all.results.find((/** @type {any} */ r) => r.node === '9').src)} })`)
  fail(String(wide) === '400,200', `Ajustar imagem: saiu ${wide}, e era 400,200.`)

  // Gravar e ler de volta; fora das pastas permitidas é recusado.
  const save = (/** @type {string} */ file, /** @type {string} */ t) => run({ 1: { class_type: 'PrimitiveString', inputs: { value: t } }, 2: node('SaveText', { root_dir: 'output', file, append: 'overwrite', insert: true, text: ['1', 0] }) })
  const saved = await save('nota.txt', 'primeira linha')
  fail(saved.ok && readFileSync(path.join(data, 'output', 'nota.txt'), 'utf8') === 'primeira linha', `Gravar texto falhou: ${saved.message}`)
  const read = await run({ 1: node('LoadText', { root_dir: 'output', file: 'nota.txt' }), 2: see('1') })
  fail(read.ok && read.texts[2][0] === 'primeira linha', `Ler texto falhou: ${read.message}`)
  const out = await save('../fora.txt', 'x')
  fail(!out.ok && !existsSync(path.join(data, 'fora.txt')), `Fora da pasta de resultados não foi recusado: ${JSON.stringify(out)}, arquivo ${existsSync(path.join(data, 'fora.txt')) ? 'gravado' : 'não gravado'}.`)
  const accents = await save('acentos.txt', text)
  console.log('gravar e ler: ok; fora da pasta: recusado; texto em japonês:', accents.ok ? 'gravado' : `recusado (${accents.message})`)

  // No editor: o texto aparece dentro do nó, dá para escolher e copiar, e "até aqui" num nó de texto também mostra.
  await js('document.querySelectorAll(".top .tabs button")[2].click()')
  await waitFor('editor', '!!document.querySelector(".flow")', 60)
  await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify({ 1: node('StringFunction', { action: 'append', tidy_tags: 'yes', text_a: 'a fox in the snow', text_b: 'golden light', text_c: '' }), 2: node('ShowText', { text: ['1', 0] }), 3: node('MathExpression', { expression: '1024 * 3 / 4' }), 4: see('3'), 5: node('LoadText', { root_dir: 'output', file: 'nota.txt' }), 6: node('ShowText', { text: ['5', 0] }) }))}], 'texto.json', { type: 'application/json' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
  await waitFor('nós no editor', 'document.querySelectorAll(".react-flow__node").length === 6', 20)
  fail(!(await js('!!document.querySelector(".flow-need")')), 'O editor pediu a extensão que já está ligada.')
  await sleep(800)
  await js(`document.activeElement?.blur(); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true })); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }))`)
  await waitFor('texto no nó', '[...document.querySelectorAll(".fnode-text")].some(p => p.innerText === "a fox in the snow, golden light") && [...document.querySelectorAll(".fnode-text")].some(p => p.innerText === "768") && [...document.querySelectorAll(".fnode-text")].some(p => p.innerText === "primeira linha")', 60)
  await sleep(900)
  await shot('packs-3-texto-no-no')
  const gap = await js(`Math.min(...[...document.querySelectorAll('.fnode-text')].map(p => p.closest('.react-flow__node').getBoundingClientRect().bottom - p.getBoundingClientRect().bottom))`)
  fail(gap >= 4, `O texto encosta na borda do nó (${gap}px).`)
  // Ctrl+C com um pedaço do texto escolhido é do texto; sem nada escolhido, continua copiando o nó.
  const copied = (/** @type {boolean} */ pick) => js(`(() => { const p = document.querySelector('.fnode-text'); getSelection().removeAllRanges(); if (${pick}) getSelection().selectAllChildren(p); return !p.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true, cancelable: true })) })()`)
  await js(`document.querySelector('.react-flow__node').dispatchEvent(new MouseEvent('click', { bubbles: true }))`)
  await sleep(300)
  fail(!(await copied(true)) && (await copied(false)), 'Ctrl+C com texto escolhido copiou o nó, ou sem ele deixou de copiar.')
  console.log('editor: o texto aparece dentro do nó, e Ctrl+C copia o pedaço escolhido')

  // Texto que ficou vazio: o nó não continua mostrando o da execução anterior.
  await js(`for (const t of [...document.querySelectorAll('.react-flow__node textarea')].filter(t => /fox|golden/.test(t.value))) { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ''); t.dispatchEvent(new Event('input', { bubbles: true })); t.blur() }`)
  await sleep(300)
  await js(`document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }))`)
  await waitFor('texto antigo fora do nó', '![...document.querySelectorAll(".fnode-text")].some(p => p.innerText.includes("fox")) && [...document.querySelectorAll(".fnode-text")].some(p => p.innerText === "768")', 30)
  console.log('texto vazio: o de antes saiu do nó')

  // Um nó recusado e outro aceito no mesmo fluxo: o aceito roda, e o recusado fica marcado em vez de o editor dizer só que terminou.
  await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify({ 1: { class_type: 'PrimitiveString', inputs: { value: 'rodou' } }, 2: see('1'), 3: node('SaveText', { root_dir: 'output', file: '../fora.txt', append: 'overwrite', insert: true, text: ['1', 0] }) }))}], 'recusado.json', { type: 'application/json' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
  await waitFor('fluxo do nó recusado', 'document.querySelectorAll(".react-flow__node").length === 3', 20)
  await sleep(600)
  await js(`document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }))`)
  await waitFor('nó recusado marcado', '[...document.querySelectorAll(".fnode-text")].some(p => p.innerText === "rodou") && document.querySelectorAll(".fnode-msg.error").length === 1 && document.body.innerText.includes("recusou alguns nós")', 30)
  await sleep(600)
  await shot('packs-5-recusado')
  fail(!(await js(`!!document.querySelector('.fnode[data-status=running]')`)), 'Um nó ficou como se ainda rodasse depois do fim.')
  const covered = await js(`(() => { const m = document.querySelector('.fnode-msg.error'), r = m.getBoundingClientRect(); return [...m.closest('.fnode').querySelectorAll('input, select, textarea, button')].filter(e => { const b = e.getBoundingClientRect(); return b.height && b.bottom > r.top + 1 && b.top < r.bottom - 1 }).length })()`)
  fail(covered === 0, `A mensagem do nó recusado cobre ${covered} campo(s).`)
  fail(!existsSync(path.join(data, 'fora.txt')), 'O nó recusado gravou o arquivo.')
  console.log('nó recusado: marcado, e o resto rodou')

  // A Inpaint Crop and Stitch: recorta em volta da máscara, o miolo volta invertido, e fora da máscara nada pode mudar. No meio e na quina,
  // onde o recorte passa da borda da imagem.
  const cropRow = `document.getElementById('ext-${CROP}')`
  const nodesOf = (/** @type {string} */ id) => js(`window.api.catalog().then(c => Object.entries(c).filter(([, n]) => String(n.python_module).endsWith('${id}')).map(([k]) => k).sort())`)
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')
  await openList()
  await press(cropRow, 'Instalar')
  await waitFor('aviso', `!!${cropRow}.querySelector('.ext-confirm')`, 5)
  await press(`${cropRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, cropRow)
  await js(`${cropRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-7-recorte')
  fail(JSON.stringify(await nodesOf(CROP)) === JSON.stringify([...crop.nodes].sort()) && pip('freeze') === libs, `Os nós da Inpaint Crop and Stitch não são os da lista: ${await nodesOf(CROP)}`)
  cpSync('site/public/media/en/extensions.jpg', path.join(data, 'input', 'foto.jpg'))
  const { width: w, height: h } = (await run({ 1: { class_type: 'LoadImage', inputs: { image: 'foto.jpg' } }, 2: { class_type: 'SaveImage', inputs: { images: ['1', 0], filename_prefix: 'tamanho' } } })).saved[0]
  const BLEND = 16
  for (const [place, x, y] of /** @type {[string, number, number][]} */ ([['no meio', 401, 303], ['na quina', w - 150, h - 90]])) {
    const mask = { x, y, w: 150, h: 90 }
    const out = await run({
      1: { class_type: 'LoadImage', inputs: { image: 'foto.jpg' } },
      2: { class_type: 'SolidMask', inputs: { value: 0, width: w, height: h } },
      3: { class_type: 'SolidMask', inputs: { value: 1, width: mask.w, height: mask.h } },
      4: { class_type: 'MaskComposite', inputs: { destination: ['2', 0], source: ['3', 0], x, y, operation: 'add' } },
      5: { class_type: 'InpaintCropImproved', inputs: { image: ['1', 0], mask: ['4', 0], downscale_algorithm: 'bilinear', upscale_algorithm: 'bicubic', preresize: false, preresize_mode: 'ensure minimum resolution', preresize_min_width: 1024, preresize_min_height: 1024, preresize_max_width: 16384, preresize_max_height: 16384, mask_fill_holes: true, mask_expand_pixels: 0, mask_invert: false, mask_blend_pixels: BLEND, mask_hipass_filter: 0.1, extend_for_outpainting: false, extend_up_factor: 1, extend_down_factor: 1, extend_left_factor: 1, extend_right_factor: 1, context_from_mask_extend_factor: 1.5, output_resize_to_target_size: true, output_target_width: 512, output_target_height: 512, output_padding: '32', device_mode: 'cpu (compatible)' } },
      6: { class_type: 'ImageInvert', inputs: { image: ['5', 1] } },
      7: { class_type: 'InpaintStitchImproved', inputs: { stitcher: ['5', 0], inpainted_image: ['6', 0] } },
      8: { class_type: 'SaveImage', inputs: { images: ['5', 1], filename_prefix: 'recorte' } },
      9: { class_type: 'SaveImage', inputs: { images: ['7', 0], filename_prefix: 'colada' } },
      10: { class_type: 'SaveImage', inputs: { images: ['1', 0], filename_prefix: 'original' } }
    })
    fail(out.ok && !Object.keys(out.nodeErrors ?? {}).length, `Recortar e colar ${place} falhou: ${JSON.stringify(out).slice(0, 600)}`)
    const src = (/** @type {string} */ n) => out.results.find((/** @type {any} */ r) => r.node === n).src
    const got = await js(`(async () => {
      const px = async src => { const b = await createImageBitmap(await (await fetch(src)).blob()), c = new OffscreenCanvas(b.width, b.height).getContext('2d'); c.drawImage(b, 0, 0); return { w: b.width, h: b.height, d: c.getImageData(0, 0, b.width, b.height).data } }
      const [cut, a, b] = await Promise.all([px(${JSON.stringify(src('8'))}), px(${JSON.stringify(src('10'))}), px(${JSON.stringify(src('9'))})])
      let outside = 0, wrong = 0, n = 0
      for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
        const i = (y * a.w + x) * 4, near = x >= ${mask.x - 3 * BLEND} && x < ${mask.x + mask.w + 3 * BLEND} && y >= ${mask.y - 3 * BLEND} && y < ${mask.y + mask.h + 3 * BLEND}
        const inner = x >= ${mask.x + BLEND} && x < ${mask.x + mask.w - BLEND} && y >= ${mask.y + BLEND} && y < ${mask.y + mask.h - BLEND}
        for (let c = 0; c < 3; c++) {
          if (!near && a.d[i + c] !== b.d[i + c]) outside++
          if (inner) { wrong += Math.abs(255 - a.d[i + c] - b.d[i + c]); n++ }
        }
      }
      return { cut: cut.w + 'x' + cut.h, size: a.w === b.w && a.h === b.h, outside, inner: wrong / n }
    })()`)
    console.log(`recortar e colar ${place}:`, JSON.stringify(got))
    fail(got.cut === '512x512' && got.size && got.outside === 0 && got.inner < 8, `Recortar e colar ${place} mexeu fora da máscara ou não trocou o miolo.`)
  }

  // A Detail Daemon: a matplotlib entra sem mexer no PyTorch, a curva sai desenhada e a conta dos sigmas confere. O amostrador dela só
  // roda com modelo, então aqui ele é montado, não usado.
  const detailRow = `document.getElementById('ext-${DETAIL}')`
  await press(detailRow, 'Instalar')
  await waitFor('aviso', `!!${detailRow}.querySelector('.ext-confirm')`, 5)
  await press(`${detailRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 240, detailRow)
  await js(`${detailRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-8-detalhe')
  fail(JSON.stringify(await nodesOf(DETAIL)) === JSON.stringify([...detail.nodes].sort()), `Os nós da Detail Daemon não são os da lista: ${await nodesOf(DETAIL)}`)
  const added = pip('freeze').split(/\r?\n/).filter(l => l && !libs.split(/\r?\n/).includes(l))
  fail(added.some(l => l.startsWith('matplotlib==')) && libs.split(/\r?\n/).every(l => pip('freeze').includes(l)) && protectedPins(pip('freeze')) === protectedPins(libs), `Instalar a Detail Daemon mexeu no que já havia: ${added}`)
  const curve = { detail_amount: 1, start: 0.2, end: 0.8, bias: 0.5, exponent: 1, start_offset: 0, end_offset: 0, fade: 0, smooth: true }
  const drawn = await run({
    1: { class_type: 'ManualSigmas', inputs: { sigmas: '1, 0.8, 0.6, 0.4, 0.2, 0' } },
    2: { class_type: 'MultiplySigmas', inputs: { sigmas: ['1', 0], factor: 0.5, start: 0, end: 0.5 } },
    3: { class_type: 'PreviewAny', inputs: { source: ['2', 0] } },
    4: { class_type: 'DetailDaemonGraphSigmasNode', inputs: { sigmas: ['1', 0], ...curve, cfg_scale: 1 } },
    5: { class_type: 'KSamplerSelect', inputs: { sampler_name: 'euler' } },
    6: { class_type: 'DetailDaemonSamplerNode', inputs: { sampler: ['5', 0], ...curve, cfg_scale_override: 0 } },
    7: { class_type: 'LyingSigmaSampler', inputs: { sampler: ['6', 0], dishonesty_factor: -0.05, start_percent: 0.1, end_percent: 0.9 } },
    8: { class_type: 'DetailDaemonSamplerGUINode', inputs: { sampler: ['7', 0], sigmas: ['1', 0], ...curve, cfg_scale_override: 0 } },
    9: { class_type: 'PreviewAny', inputs: { source: ['8', 1] } }
  })
  const plot = drawn.results?.find((/** @type {any} */ r) => r.node === '4')?.src ?? ''
  fail(drawn.ok && !Object.keys(drawn.nodeErrors ?? {}).length && plot.startsWith('data:image/png'), `Os nós da Detail Daemon falharam: ${JSON.stringify(drawn).slice(0, 600)}`)
  writeFileSync('.verify/packs-curva.png', Buffer.from(plot.split(',')[1], 'base64'))
  const sig = (/** @type {string} */ n) => (String(drawn.texts[n]).match(/\d+\.\d*/g) ?? []).map(Number)
  fail(JSON.stringify(sig('3')) === '[0.5,0.4,0.3,0.4,0.2,0]' && JSON.stringify(sig('9')) === '[1,0.8,0.6,0.4,0.2,0]', `A conta dos sigmas não confere: ${JSON.stringify(drawn.texts)}`)
  console.log('Detail Daemon: 5 nós, os da lista; curva desenhada; sigmas certos; entraram', added.join(', '))

  // A Inpaint Nodes: a máscara cresce e encolhe na medida, o preenchimento e o desfoque só mexem dentro dela e a cor volta à da original.
  // Os nós que pedem modelo ficam de fora; o preenchimento que pede a OpenCV tem de falhar com o motivo, como o cartão avisa.
  const inpaintRow = `document.getElementById('ext-${INPAINT}')`
  const withDetail = pip('freeze')
  await press(inpaintRow, 'Instalar')
  await waitFor('aviso', `!!${inpaintRow}.querySelector('.ext-confirm')`, 5)
  await press(`${inpaintRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, inpaintRow)
  await js(`${inpaintRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-9-preparar')
  fail(JSON.stringify(await nodesOf(INPAINT)) === JSON.stringify([...inpaint.nodes].sort()) && pip('freeze') === withDetail, `Os nós da Inpaint Nodes não são os da lista: ${await nodesOf(INPAINT)}`)
  const hole = { x: 400, y: 300, w: 160, h: 100 }
  const inp = (/** @type {string} */ type, inputs = {}) => ({ class_type: `INPAINT_${type}`, inputs })
  const pic = (/** @type {string} */ id, /** @type {string} */ name) => ({ class_type: 'SaveImage', inputs: { images: [id, 0], filename_prefix: name } })
  const base4 = {
    1: { class_type: 'LoadImage', inputs: { image: 'foto.jpg' } },
    2: { class_type: 'SolidMask', inputs: { value: 0, width: w, height: h } },
    3: { class_type: 'SolidMask', inputs: { value: 1, width: hole.w, height: hole.h } },
    4: { class_type: 'MaskComposite', inputs: { destination: ['2', 0], source: ['3', 0], x: hole.x, y: hole.y, operation: 'add' } }
  }
  const ready = await run({
    ...base4,
    5: inp('ExpandMask', { mask: ['4', 0], grow: 16, blur: 0, blur_type: 'gaussian' }), 6: inp('ShrinkMask', { mask: ['4', 0], shrink: 20, blur: 0, blur_type: 'box' }),
    7: inp('MaskBoundingBox', { mask: ['5', 0] }), 8: inp('MaskBoundingBox', { mask: ['6', 0] }),
    ...Object.fromEntries([['7', 0], ['7', 1], ['7', 2], ['7', 3], ['8', 0], ['8', 1], ['8', 2], ['8', 3]].map(([id, n], i) => [20 + i, see(String(id), Number(n))])),
    9: inp('MaskedFill', { image: ['1', 0], mask: ['4', 0], fill: 'neutral', falloff: 0 }), 10: inp('MaskedBlur', { image: ['1', 0], mask: ['4', 0], blur: 65, falloff: 0 }),
    11: { class_type: 'ImageScaleBy', inputs: { image: ['1', 0], upscale_method: 'nearest-exact', scale_by: 1 } },
    12: { class_type: 'ImageBlend', inputs: { image1: ['1', 0], image2: ['13', 0], blend_factor: 0.3, blend_mode: 'normal' } }, 13: { class_type: 'EmptyImage', inputs: { width: w, height: h, batch_size: 1, color: 0xff4000 } },
    14: inp('ColorMatch', { target: ['12', 0], reference: ['1', 0], exclude_mask: ['4', 0], strength: 1 }),
    15: inp('ExpandMask', { mask: ['4', 0], grow: 0, blur: 31, blur_type: 'linear' }), 16: inp('StabilizeMask', { mask: ['15', 0], epsilon: 0.01 }), 17: inp('DenoiseToCompositingMask', { mask: ['16', 0], offset: 0.1, threshold: 0.2 }),
    18: { class_type: 'MaskToImage', inputs: { mask: ['17', 0] } },
    30: pic('11', 'original'), 31: pic('9', 'neutro'), 32: pic('10', 'desfoque'), 33: pic('12', 'tingida'), 34: pic('14', 'cor'), 35: pic('18', 'mascara')
  })
  fail(ready.ok && !Object.keys(ready.nodeErrors ?? {}).length, `Os nós da Inpaint Nodes falharam: ${JSON.stringify(ready).slice(0, 600)}`)
  const boxes = [20, 21, 22, 23, 24, 25, 26, 27].map(n => Number(ready.texts[n][0]))
  fail(String(boxes) === String([hole.x - 16, hole.y - 16, hole.w + 32, hole.h + 32, hole.x + 20, hole.y + 20, hole.w - 40, hole.h - 40]), `A máscara não cresceu ou encolheu na medida: ${boxes}`)
  const made = Object.fromEntries(ready.results.map((/** @type {any} */ r) => [r.node, r.src]))
  const seen = await js(`(async () => {
    const px = async src => { const b = await createImageBitmap(await (await fetch(src)).blob()), c = new OffscreenCanvas(b.width, b.height).getContext('2d'); c.drawImage(b, 0, 0); return c.getImageData(0, 0, b.width, b.height).data }
    const [o, neutral, blur, tint, color, mask] = await Promise.all(${JSON.stringify([30, 31, 32, 33, 34, 35].map(n => made[n]))}.map(px))
    const r = { out: 0, blurOut: 0, grey: 0, blurIn: 0, before: 0, after: 0, mid: mask[(${hole.y + hole.h / 2} * ${w} + ${hole.x + hole.w / 2}) * 4], far: mask[0] }
    let inside = 0
    for (let i = 0, p = 0; i < o.length; i += 4, p++) {
      const x = p % ${w}, y = (p - x) / ${w}, hit = x >= ${hole.x} && x < ${hole.x + hole.w} && y >= ${hole.y} && y < ${hole.y + hole.h}
      if (hit) inside++
      for (let c = i; c < i + 3; c++) {
        if (hit) { r.grey = Math.max(r.grey, Math.abs(neutral[c] - 127)); r.blurIn += Math.abs(blur[c] - o[c]) }
        else { r.out = Math.max(r.out, Math.abs(neutral[c] - o[c])); r.blurOut += blur[c] !== o[c] }
        r.before += Math.abs(tint[c] - o[c]); r.after += Math.abs(color[c] - o[c])
      }
    }
    const n = o.length / 4 * 3
    return { ...r, blurIn: r.blurIn / inside / 3, before: r.before / n, after: r.after / n }
  })()`)
  console.log('preparar a parte mascarada:', JSON.stringify(seen))
  // O preenchimento soma e tira 0,5 de tudo: ao gravar em 8 bits, um pixel de fora pode cair um nível.
  fail(seen.out <= 1 && seen.blurOut === 0 && seen.grey <= 1 && seen.blurIn > 0.5, 'O preenchimento ou o desfoque mexeu fora da máscara, ou não mexeu dentro.')
  fail(seen.after < seen.before / 4 && seen.mid === 255 && seen.far === 0, 'A cor não voltou à da original, ou a máscara de colagem saiu errada.')
  const telea = await run({ ...base4, 5: inp('MaskedFill', { image: ['1', 0], mask: ['4', 0], fill: 'telea', falloff: 0 }), 6: pic('5', 'telea') })
  fail(!telea.ok && /cv2/.test(JSON.stringify(telea)), `O preenchimento telea sem a OpenCV devia falhar com o motivo: ${JSON.stringify(telea).slice(0, 300)}`)
  console.log('Inpaint Nodes: 15 nós, os da lista; bibliotecas iguais; telea sem a OpenCV falha com o motivo')

  // A Image Saver: os ajustes gravados em cada tipo de arquivo voltam iguais, as imagens entram no Histórico e fora da pasta é recusado.
  // Com download_civitai_data desligado: a prova não fala com a internet.
  const saverRow = `document.getElementById('ext-${SAVER}')`
  await press(saverRow, 'Instalar')
  await waitFor('aviso', `!!${saverRow}.querySelector('.ext-confirm')`, 5)
  await press(`${saverRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, saverRow)
  await js(`${saverRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-10-salvar')
  fail(JSON.stringify(await nodesOf(SAVER)) === JSON.stringify([...saver.nodes].sort()), `Os nós da Image Saver não são os da lista: ${await nodesOf(SAVER)}`)
  const withSaver = pip('freeze').split(/\r?\n/).filter(l => l && !withDetail.split(/\r?\n/).includes(l))
  fail(withSaver.length === 1 && withSaver[0].startsWith('piexif==') && protectedPins(pip('freeze')) === protectedPins(libs), `Instalar a Image Saver mexeu no que já havia: ${withSaver}`)
  const about = { positive: 'a red fox, 日本 é', negative: 'blurry', seed_value: 7, steps: 9, cfg: 1.5, sampler_name: 'euler', scheduler_name: 'karras' }
  const file = (/** @type {string} */ extension, extra = {}) => ({ class_type: 'Image Saver Simple', inputs: { images: ['1', 0], filename: 'prova-%seed-%steps', path: '', extension, lossless_webp: true, quality_jpeg_or_webp: 95, optimize_png: false, embed_workflow: true, save_workflow_as_json: false, metadata: ['2', 0], ...extra } })
  const source = {
    1: { class_type: 'EmptyImage', inputs: { width: 320, height: 200, batch_size: 1, color: 0x3060c0 } },
    2: { class_type: 'Image Saver Metadata', inputs: { ...about, width: 320, height: 200, download_civitai_data: false, easy_remix: true } }
  }
  const types = ['png', 'jpeg', 'webp', 'avif']
  const kept = await run({ ...source, ...Object.fromEntries(types.map((t, i) => [10 + i, file(t)])) })
  const names = types.map(t => `prova-7-9.${t}`)
  fail(kept.ok && !Object.keys(kept.nodeErrors ?? {}).length && names.every(n => kept.saved.some((/** @type {any} */ e) => e.file === n && e.width === 320 && e.height === 200)), `Salvar com os ajustes falhou: ${JSON.stringify(kept).slice(0, 900)}`)
  const shown = await js(`Promise.all(${JSON.stringify(kept.results.map((/** @type {any} */ r) => r.src))}.map(src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i.width + 'x' + i.height); i.onerror = () => ok('erro'); i.src = src })))`)
  fail(shown.length === 4 && shown.every((/** @type {string} */ s) => s === '320x200'), `A tela não abriu as imagens salvas: ${shown}`)
  const back = await run(Object.fromEntries(names.flatMap((n, i) => [[10 * i + 1, { class_type: 'Load Image with Metadata (Image Saver)', inputs: { image: `${n} [output]` } }], [10 * i + 2, see(String(10 * i + 1), 3)], [10 * i + 3, see(String(10 * i + 1), 4)]])))
  fail(back.ok && names.every((_, i) => back.texts[10 * i + 2][0] === about.positive && back.texts[10 * i + 3][0] === about.negative), `Os ajustes não voltaram iguais: ${JSON.stringify(back).slice(0, 900)}`)
  const again = await run({ ...source, 10: file('png', { filename: 'prova-7-9' }) })
  fail(again.ok && again.saved[0].file === 'prova-7-9_01.png', `O mesmo nome não ganhou número: ${JSON.stringify(again.saved)}`)
  const away = await run({ ...source, 10: file('png', { path: '../fora' }) })
  fail(!away.ok && !existsSync(path.join(data, 'fora')), `Fora da pasta de resultados não foi recusado: ${JSON.stringify(away).slice(0, 300)}`)
  console.log(`Image Saver: ${saver.nodes.length} nós, os da lista; ${types.join(', ')} com os ajustes de volta e no Histórico; fora da pasta recusado; entrou`, withSaver[0])

  // A Logic: comparar, escolher um de dois (texto e imagem) e os valores, pelo motor e num fluxo aberto no editor.
  const logicRow = `document.getElementById('ext-${LOGIC}')`
  const freezeBefore = pip('freeze')
  await press(logicRow, 'Instalar')
  await waitFor('aviso', `!!${logicRow}.querySelector('.ext-confirm')`, 5)
  await press(`${logicRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, logicRow)
  await js(`${logicRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-11-logica')
  fail(JSON.stringify(await nodesOf(LOGIC)) === JSON.stringify([...logic.nodes].sort()) && pip('freeze') === freezeBefore, `Os nós da Logic não são os da lista, ou as bibliotecas mudaram: ${await nodesOf(LOGIC)}`)
  const lg = (/** @type {string} */ type, inputs = {}) => ({ class_type: `${type}-🔬`, inputs })
  const flat = (/** @type {number} */ width) => ({ class_type: 'EmptyImage', inputs: { width, height: 64, batch_size: 1, color: 255 } })
  const pick = {
    1: lg('Int', { value: 3 }), 2: lg('Float', { value: 2.5 }), 3: lg('String', { value: 'sim 日本 é' }), 4: lg('String', { value: 'não' }), 5: lg('Bool', { value: false }),
    6: lg('Compare', { a: ['1', 0], b: ['2', 0], comparison: 'a > b' }), 7: lg('If ANY return A else B', { ANY: ['6', 0], IF_TRUE: ['3', 0], IF_FALSE: ['4', 0] }), 8: see('7'),
    9: lg('If ANY return A else B', { ANY: ['5', 0], IF_TRUE: ['3', 0], IF_FALSE: ['4', 0] }), 10: see('9'), 11: lg('DebugPrint', { ANY: ['7', 0] }),
  }
  const chosen = await run({ ...pick, 12: flat(96), 13: flat(160), 14: lg('If ANY return A else B', { ANY: ['5', 0], IF_TRUE: ['12', 0], IF_FALSE: ['13', 0] }), 15: { class_type: 'PreviewImage', inputs: { images: ['14', 0] } } })
  fail(chosen.ok && !Object.keys(chosen.nodeErrors ?? {}).length && chosen.texts[8][0] === 'sim 日本 é' && chosen.texts[10][0] === 'não', `A Logic escolheu errado: ${JSON.stringify(chosen).slice(0, 600)}`)
  const width = await js(`new Promise(ok => { const i = new Image(); i.onload = () => ok(i.width); i.onerror = () => ok(0); i.src = ${JSON.stringify(chosen.results.find((/** @type {any} */ x) => x.node === '15')?.src ?? '')} })`)
  fail(width === 160, `Com "não", a imagem devia ser a de 160: ${width}`)
  await js('document.querySelectorAll(".top .tabs button")[2].click()')
  await waitFor('editor', '!!document.querySelector(".flow")', 60)
  await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(pick))}], 'logica.json', { type: 'application/json' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
  await waitFor('nós da Logic no editor', 'document.querySelectorAll(".react-flow__node").length === 11', 20)
  await sleep(800)
  fail(!(await js('!!document.querySelector(".flow-need")')) && (await js('document.querySelectorAll(".react-flow__edge").length')) === 11, `O editor perdeu ligações da Logic: ${await js('document.querySelectorAll(".react-flow__edge").length')} de 11`)
  await js(`document.activeElement?.blur(); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }))`)
  await waitFor('a escolha no nó', `(t => t.includes('sim 日本 é') && t.includes('não'))([...document.querySelectorAll('.fnode-text')].map(p => p.innerText))`, 60)
  await sleep(600)
  await shot('packs-12-logica-editor')
  console.log(`Logic: ${logic.nodes.length} nós, os da lista; bibliotecas iguais; comparou e escolheu texto e imagem; no editor, 11 nós e 11 ligações`)
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')
  await openList()

  // A Image Selector: quatro imagens de cores diferentes num lote, e a cor de cada uma que passou, lida no pixel.
  const selectRow = `document.getElementById('ext-${SELECT}')`
  await press(selectRow, 'Instalar')
  await waitFor('aviso', `!!${selectRow}.querySelector('.ext-confirm')`, 5)
  await press(`${selectRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, selectRow)
  await js(`${selectRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-13-seletor')
  fail(JSON.stringify(await nodesOf(SELECT)) === JSON.stringify([...selector.nodes].sort()) && pip('freeze') === freezeBefore, `Os nós da Image Selector não são os da lista, ou as bibliotecas mudaram: ${await nodesOf(SELECT)}`)
  const COLORS = { vermelha: 0xff0000, verde: 0x00ff00, azul: 0x0000ff, branca: 0xffffff }
  const paint = (/** @type {number} */ color) => ({ class_type: 'EmptyImage', inputs: { width: 64, height: 64, batch_size: 1, color } })
  const join = (/** @type {string} */ a, /** @type {string} */ b) => ({ class_type: 'ImageBatch', inputs: { image1: [a, 0], image2: [b, 0] } })
  const show = (/** @type {string} */ id) => ({ class_type: 'PreviewImage', inputs: { images: [id, 0] } })
  const batch = { 1: paint(COLORS.vermelha), 2: paint(COLORS.verde), 3: paint(COLORS.azul), 4: paint(COLORS.branca), 5: join('1', '2'), 6: join('5', '3'), 7: join('6', '4') }
  /** O que passou em cada pedido, na ordem. */
  const WANT = { '2,4': 'verde branca', '1:3': 'vermelha verde', '3:': 'azul branca', '4,1': 'branca vermelha', 9: 'vermelha verde azul branca' }
  const asks = Object.keys(WANT)
  const picked = await run({
    ...batch,
    ...Object.fromEntries(asks.flatMap((selected_indexes, i) => [[`s${i}`, { class_type: 'ImageSelector', inputs: { images: ['7', 0], selected_indexes } }], [`v${i}`, show(`s${i}`)]])),
    d: { class_type: 'ImageDuplicator', inputs: { images: ['5', 0], dup_times: 2 } }, dv: show('d'),
    // Latente de 2x2x4: 16 números por item, e o texto mostra todos.
    l: { class_type: 'EmptyLatentImage', inputs: { width: 16, height: 16, batch_size: 4 } }, m: { class_type: 'SolidMask', inputs: { value: 1, width: 16, height: 16 } },
    lm: { class_type: 'SetLatentNoiseMask', inputs: { samples: ['l', 0], mask: ['m', 0] } },
    ls: { class_type: 'LatentSelector', inputs: { latent_image: ['lm', 0], selected_indexes: '2:' } }, ld: { class_type: 'LatentDuplicator', inputs: { latent_image: ['ls', 0], dup_times: 2 } },
    t0: see('lm'), t1: see('ls'), t2: see('ld'),
  })
  fail(picked.ok && !Object.keys(picked.nodeErrors ?? {}).length, `A Image Selector não rodou: ${JSON.stringify(picked).slice(0, 600)}`)
  /** As cores das imagens que um nó mostrou. @param {string} node */
  const colorsOf = node => js(`Promise.all(${JSON.stringify(picked.results.filter((/** @type {any} */ x) => x.node === node).map((/** @type {any} */ x) => x.src))}.map(src => new Promise((ok, no) => {
    const i = new Image(); i.crossOrigin = 'anonymous'; i.onerror = () => no(new Error(src))
    i.onload = () => { const c = document.createElement('canvas').getContext('2d'); c.drawImage(i, 0, 0); const [r, g, b] = c.getImageData(9, 9, 1, 1).data; ok(r * 65536 + g * 256 + b) }
    i.src = src
  })))`).then((/** @type {number[]} */ all) => all.map(c => Object.entries(COLORS).find(([, v]) => v === c)?.[0] ?? c).join(' '))
  for (const [i, ask] of asks.entries()) fail((await colorsOf(`v${i}`)) === WANT[/** @type {keyof typeof WANT} */ (ask)], `Pedido "${ask}": passou ${await colorsOf(`v${i}`)}`)
  fail((await colorsOf('dv')) === 'vermelha verde vermelha verde', `Repetir o lote: ${await colorsOf('dv')}`)
  const zeros = (/** @type {string} */ id) => (picked.texts[id][0].split('mask')[0].match(/0\./g) ?? []).length / 16
  fail(zeros('t0') === 4 && zeros('t1') === 3 && zeros('t2') === 6, `Latentes: ${zeros('t0')}, ${zeros('t1')}, ${zeros('t2')} em vez de 4, 3 e 6`)
  fail(picked.texts.t0[0].includes('noise_mask') && !picked.texts.t1[0].includes('noise_mask'), 'A nota sobre a máscara do latente não bate com o que o nó faz.')

  await js('document.querySelectorAll(".top .tabs button")[2].click()')
  await waitFor('editor', '!!document.querySelector(".flow")', 60)
  const chosenFlow = { ...batch, 8: { class_type: 'ImageSelector', inputs: { images: ['7', 0], selected_indexes: '2,4' } }, 9: show('8') }
  await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(chosenFlow))}], 'seletor.json', { type: 'application/json' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
  await waitFor('nós da Image Selector no editor', 'document.querySelectorAll(".react-flow__node").length === 9', 20)
  await sleep(800)
  fail(!(await js('!!document.querySelector(".flow-need")')) && (await js('document.querySelectorAll(".react-flow__edge").length')) === 8, `O editor perdeu ligações da Image Selector: ${await js('document.querySelectorAll(".react-flow__edge").length')} de 8`)
  await js(`document.activeElement?.blur(); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }))`)
  await waitFor('as escolhidas no nó', `document.querySelectorAll('.react-flow__node img').length >= 1`, 60)
  await sleep(600)
  await shot('packs-14-seletor-editor')
  console.log(`Image Selector: ${selector.nodes.length} nós, os da lista; bibliotecas iguais; ${asks.length} pedidos com as cores certas, lote repetido e latentes contados; no editor, 9 nós e 8 ligações`)
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')
  await openList()

  // A ComfyMath: contas de cada família contra o valor certo, e as duas notas do cartão contra o que os nós fazem.
  const mathRow = `document.getElementById('ext-${MATH}')`
  await press(mathRow, 'Instalar')
  await waitFor('aviso', `!!${mathRow}.querySelector('.ext-confirm')`, 5)
  await press(`${mathRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, mathRow)
  await js(`${mathRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-15-contas')
  fail(JSON.stringify(await nodesOf(MATH)) === JSON.stringify([...maths.nodes].sort()) && pip('freeze') === freezeBefore, `Os nós da ComfyMath não são os da lista, ou as bibliotecas mudaram: ${await nodesOf(MATH)}`)
  const cm = (/** @type {string} */ type, inputs = {}) => ({ class_type: `CM_${type}`, inputs })
  const blank = (/** @type {number | [string, number]} */ width, height = 64) => ({ class_type: 'EmptyImage', inputs: { width, height, batch_size: 1, color: 255 } })
  const sums = {
    a: cm('IntBinaryOperation', { op: 'Mul', a: -7, b: 6 }), b: cm('FloatBinaryOperation', { op: 'Div', a: 10, b: 4 }), c: cm('FloatUnaryOperation', { op: 'Sqrt', a: 2.25 }), d: cm('FloatToInt', { a: 2.9 }),
    e: cm('FloatBinaryCondition', { op: 'Gt', a: 2, b: 1 }), f: cm('BoolToInt', { a: ['e', 0] }), g: cm('IntToNumber', { a: 3 }), h: cm('NumberBinaryOperation', { op: 'Add', a: ['g', 0], b: ['g', 0] }), i: cm('NumberToInt', { a: ['h', 0] }),
    j: cm('ComposeVec3', { x: 1, y: 2, z: 2 }), k: cm('Vec3ToScalarUnaryOperation', { op: 'Norm', a: ['j', 0] }), l: cm('SDXLResolution', { resolution: '1216x832' }),
    p: blank(1920, 1072), m: cm('NearestSDXLResolution', { image: ['p', 0] }), n: cm('NearestSDXLExtendedResolution', { image: ['p', 0] }),
  }
  /** Nó, saída e o valor certo. @type {[string, number, string][]} */
  const answers = [['a', 0, '-42'], ['b', 0, '2.5'], ['c', 0, '1.5'], ['d', 0, '2'], ['f', 0, '1'], ['i', 0, '6'], ['k', 0, '3.0'], ['l', 0, '1216'], ['l', 1, '832'], ['m', 0, '1344'], ['m', 1, '768'], ['n', 0, '1024'], ['n', 1, '960']]
  const math = await run({ ...sums, ...Object.fromEntries(answers.map(([id, n]) => [`${id}${n}`, see(id, n)])) })
  const wrong = answers.filter(([id, n, want]) => math.texts?.[`${id}${n}`]?.[0] !== want)
  fail(math.ok && !Object.keys(math.nodeErrors ?? {}).length && !wrong.length, `Contas erradas: ${JSON.stringify(wrong)} em ${JSON.stringify(math).slice(0, 900)}`)
  const loose = await run({ 1: cm('IntUnaryCondition', { op: 'IsEven', a: 4 }), 2: cm('BoolToInt', { a: ['1', 0] }), 3: see('2') })
  fail(!loose.ok || !!Object.keys(loose.nodeErrors ?? {}).length, 'A nota sobre BOOL e BOOLEAN não vale mais: a ligação passou.')

  await js('document.querySelectorAll(".top .tabs button")[2].click()')
  await waitFor('editor', '!!document.querySelector(".flow")', 60)
  const counted = {
    1: cm('IntBinaryOperation', { op: 'Mul', a: 64, b: 3 }), 2: blank(['1', 0]), 3: show('2'), 4: cm('NearestSDXLResolution', { image: ['2', 0] }), 5: see('4'),
    6: cm('ComposeVec2', { x: 3, y: 4 }), 7: cm('Vec2ToScalarUnaryOperation', { op: 'Norm', a: ['6', 0] }), 8: see('7'), 9: cm('Vec2ScalarOperation', { op: 'Mul', a: ['6', 0], b: -2.5 }), 10: cm('BreakoutVec2', { a: ['9', 0] }), 11: see('10'),
  }
  await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(counted))}], 'contas.json', { type: 'application/json' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
  await waitFor('nós da ComfyMath no editor', 'document.querySelectorAll(".react-flow__node").length === 11', 20)
  await sleep(800)
  fail(!(await js('!!document.querySelector(".flow-need")')) && (await js('document.querySelectorAll(".react-flow__edge").length')) === 9, `O editor perdeu ligações da ComfyMath: ${await js('document.querySelectorAll(".react-flow__edge").length')} de 9`)
  await js(`document.activeElement?.blur(); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }))`)
  await waitFor('as contas nos nós', `(t => ['1536', '5.0', '-7.5'].every(v => t.includes(v)))([...document.querySelectorAll('.fnode-text')].map(p => p.innerText.trim()))`, 60)
  await sleep(600)
  await shot('packs-16-contas-editor')
  console.log(`ComfyMath: ${maths.nodes.length} nós, os da lista; bibliotecas iguais; ${answers.length} valores certos; as duas notas valem; no editor, 11 nós e 9 ligações`)
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')
  await openList()

  // A InpaintEasy: o recorte em volta da máscara, invertido e colado de volta, lido pixel a pixel nas bordas; e a máscara que
  // acompanha a imagem ao mudar de tamanho. O Inpaint Model pede um modelo e só é conferido na lista.
  const easyRow = `document.getElementById('ext-${EASY}')`
  await press(easyRow, 'Instalar')
  await waitFor('aviso', `!!${easyRow}.querySelector('.ext-confirm')`, 5)
  await press(`${easyRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, easyRow)
  await js(`${easyRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-17-recorte')
  fail(JSON.stringify(await nodesOf(EASY)) === JSON.stringify([...easy.nodes].sort()) && pip('freeze') === freezeBefore, `Os nós da InpaintEasy não são os da lista, ou as bibliotecas mudaram: ${await nodesOf(EASY)}`)
  const solid = (/** @type {number} */ value, /** @type {number} */ width, /** @type {number} */ height) => ({ class_type: 'SolidMask', inputs: { value, width, height } })
  // Imagem azul de 320x200, máscara de 32x32 em (200, 80); com 16 de folga, o recorte é 64x64 em (183, 63).
  const mended = {
    1: blank(320, 200), 2: solid(0, 320, 200), 3: solid(1, 32, 32), 4: { class_type: 'MaskComposite', inputs: { destination: ['2', 0], source: ['3', 0], x: 200, y: 80, operation: 'add' } },
    5: { class_type: 'CropByMask', inputs: { image: ['1', 0], mask: ['4', 0], padding: 16 } }, 6: { class_type: 'ImageInvert', inputs: { image: ['5', 0] } },
    7: { class_type: 'ImageCropMerge', inputs: { cropped_image: ['6', 0], original_image: ['1', 0], crop_x: ['5', 2], crop_y: ['5', 3], cropped_original_width: ['5', 4], cropped_original_height: ['5', 5], resize_method: 'nearest-exact' } }, 8: show('7'),
  }
  const mend = await run({
    ...mended, x: see('5', 2), y: see('5', 3), w: see('5', 4), h: see('5', 5),
    r: { class_type: 'ImageAndMaskResizeNode', inputs: { image: ['8i', 0], mask: ['4', 0], width: 128, height: 128, resize_method: 'nearest-exact', crop: 'center', mask_blur_radius: 0 } },
    '8i': { class_type: 'MaskToImage', inputs: { mask: ['4', 0] } }, ri: show('r'), rm: { class_type: 'MaskToImage', inputs: { mask: ['r', 1] } }, rv: show('rm'),
  })
  const box = ['x', 'y', 'w', 'h'].map(id => mend.texts?.[id]?.[0]).join(' ')
  fail(mend.ok && !Object.keys(mend.nodeErrors ?? {}).length && box === '183 63 64 64', `A InpaintEasy recortou "${box}": ${JSON.stringify(mend).slice(0, 700)}`)
  /** As cores de um resultado nestes pontos, e o tamanho dele. @param {string} node @param {[number, number][]} points */
  const pixels = (node, points) => js(`new Promise((ok, no) => {
    const i = new Image(); i.crossOrigin = 'anonymous'; i.onerror = () => no(new Error('imagem'))
    i.onload = () => { const e = document.createElement('canvas'); e.width = i.width; e.height = i.height; const c = e.getContext('2d'); c.drawImage(i, 0, 0)
      ok([i.width + 'x' + i.height, ...${JSON.stringify(points)}.map(([x, y]) => [...c.getImageData(x, y, 1, 1).data].slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join(''))].join(' ')) }
    i.src = ${JSON.stringify(mend.results.find((/** @type {any} */ x) => x.node === node)?.src ?? '')}
  })`)
  const seam = await pixels('8', [[182, 95], [183, 95], [246, 95], [247, 95], [215, 62], [215, 63], [215, 126], [215, 127]])
  fail(seam === '320x200 0000ff ffff00 ffff00 0000ff 0000ff ffff00 ffff00 0000ff', `As bordas do recorte colado: ${seam}`)
  // 320x200 vira 204x128 e perde 38 de cada lado: a máscara vai para (90, 51), com 20 de lado.
  const inside = [[94, 55], [106, 67], [84, 60], [116, 60], [100, 46], [100, 76]]
  const small = [await pixels('ri', /** @type {[number, number][]} */ (inside)), await pixels('rv', /** @type {[number, number][]} */ (inside))]
  fail(small.every(s => s === '128x128 ffffff ffffff 000000 000000 000000 000000'), `Imagem e máscara não andaram juntas: ${small.join(' | ')}`)
  const many = await run({ 1: blank(64), 2: { class_type: 'EmptyImage', inputs: { width: 64, height: 64, batch_size: 2, color: 0xffffff } }, 3: { class_type: 'ImageToMask', inputs: { image: ['2', 0], channel: 'red' } }, 4: { class_type: 'CropByMask', inputs: { image: ['1', 0], mask: ['3', 0], padding: 0 } }, 5: show('4') })
  fail(!many.ok || !!Object.keys(many.nodeErrors ?? {}).length, 'A nota sobre o lote de máscaras não vale mais: rodou.')

  await js('document.querySelectorAll(".top .tabs button")[2].click()')
  await waitFor('editor', '!!document.querySelector(".flow")', 60)
  await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(mended))}], 'recorte.json', { type: 'application/json' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
  await waitFor('nós da InpaintEasy no editor', 'document.querySelectorAll(".react-flow__node").length === 8', 20)
  await sleep(800)
  fail(!(await js('!!document.querySelector(".flow-need")')) && (await js('document.querySelectorAll(".react-flow__edge").length')) === 12, `O editor perdeu ligações da InpaintEasy: ${await js('document.querySelectorAll(".react-flow__edge").length')} de 12`)
  await js(`document.activeElement?.blur(); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }))`)
  await waitFor('o resultado no nó', `document.querySelectorAll('.react-flow__node img').length >= 1`, 60)
  await sleep(600)
  await shot('packs-18-recorte-editor')
  console.log(`InpaintEasy: ${easy.nodes.length} nós, os da lista; bibliotecas iguais; recorte em ${box} colado nas bordas certas; imagem e máscara juntas no tamanho novo; lote de máscaras recusado; no editor, 8 nós e 12 ligações`)
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')
  await openList()

  // A Prompt Control: o que muda no meio da geração, lido nas instruções que vão ao modelo. O leitor de texto é um CLIP-L em zeros,
  // feito na hora e rodando no processador: o que se confere são os trechos e as marcas, não o que ele entendeu.
  const promptRow = `document.getElementById('ext-${PROMPT}')`
  /** Um .safetensors com estas camadas: em zero (o disco não grava os zeros), menos as `dice` primeiras, com números sorteados sempre iguais. @param {string} file @param {[string, ...number[]][]} layers @param {number} [dice] */
  const blankModel = (file, layers, dice = 0) => {
    let at = 0
    const head = Object.fromEntries(layers.map(([k, ...shape]) => [k, { dtype: dice ? 'F32' : 'F16', shape, data_offsets: [at, (at += shape.reduce((a, b) => a * b, dice ? 4 : 2))] }]))
    const json = Buffer.from(JSON.stringify(head)), size = Buffer.alloc(8)
    size.writeBigUInt64LE(BigInt(json.length))
    mkdirSync(path.dirname(file), { recursive: true })
    let seed = 7
    const values = new Float32Array(layers.slice(0, dice).reduce((n, [, ...shape]) => n + shape.reduce((a, b) => a * b), 0)).map(() => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32 - 0.5) / 5)
    writeFileSync(file, Buffer.concat([size, json, Buffer.from(values.buffer)]))
    truncateSync(file, 8 + json.length + at)
  }
  const pair = (/** @type {string} */ k, /** @type {number[]} */ ...shape) => /** @type {[string, ...number[]][]} */ ([[`${k}.weight`, ...shape], [`${k}.bias`, shape[0]]])
  /** @type {[string, ...number[]][]} */
  const clipL = [
    ['text_model.embeddings.token_embedding.weight', 49408, 768], ['text_model.embeddings.position_embedding.weight', 77, 768], ...pair('text_model.final_layer_norm', 768), ['text_projection.weight', 768, 768],
    ...Array.from({ length: 12 }, (_, n) => `text_model.encoder.layers.${n}`).flatMap(k => [...pair(`${k}.layer_norm1`, 768), ...pair(`${k}.layer_norm2`, 768), ...['q', 'k', 'v', 'out'].flatMap(a => pair(`${k}.self_attn.${a}_proj`, 768, 768)), ...pair(`${k}.mlp.fc1`, 3072, 768), ...pair(`${k}.mlp.fc2`, 768, 3072)]),
  ]
  blankModel(path.join(data, 'models', 'text_encoders', 'prova.safetensors'), clipL)
  blankModel(path.join(data, 'models', 'loras', 'prova.safetensors'), [['lora_te_text_model_encoder_layers_0_mlp_fc1.lora_down.weight', 4, 768], ['lora_te_text_model_encoder_layers_0_mlp_fc1.lora_up.weight', 3072, 4]])
  await press(promptRow, 'Instalar')
  await waitFor('aviso', `!!${promptRow}.querySelector('.ext-confirm')`, 5)
  await press(`${promptRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, promptRow)
  await js(`${promptRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-19-prompt')
  fail(JSON.stringify(await nodesOf(PROMPT)) === JSON.stringify([...prompter.nodes].sort()) && pip('freeze') === freezeBefore, `Os nós da Prompt Control não são os da lista, ou as bibliotecas mudaram: ${await nodesOf(PROMPT)}`)
  const pc = (/** @type {string} */ type, inputs = {}) => ({ class_type: `PC${type}`, inputs })
  const clip = { class_type: 'CLIPLoader', inputs: { clip_name: 'prova.safetensors', type: 'stable_diffusion', device: 'cpu' } }
  const loras = (/** @type {string} */ text) => pc('LazyLoraLoaderAdvanced', { clip: ['clip', 0], text, apply_hooks: true, tags: '', start: 0, end: 1, num_steps: 0 })
  const encoded = {
    a: pc('LazyTextEncode', { clip: ['clip', 0], text: 'a [red:blue:0.5] cat' }), b: pc('LazyTextEncode', { clip: ['clip', 0], text: 'NODE(CLIPTextEncode) a [red:blue:0.3] cat' }),
    c: pc('TextEncode', { clip: ['clip', 0], text: 'dog FILL() COUPLE(0.5 1) cat' }), d: pc('TextEncode', { clip: ['clip', 0], text: 'dog :0.7 AND cat AREA(0.5 1, 0 1, 1)' }),
    e: pc('LazyTextEncode', { clip: ['l', 1], text: 'a cat' }), f: { class_type: 'CLIPTextEncode', inputs: { clip: ['l', 1], text: 'a cat' } }, g: pc('TextEncode', { clip: ['m', 1], text: 'a cat' }), h: pc('TextEncode', { clip: ['s', 0], text: 'SDXL() dog' }),
  }
  const read2 = await run({
    clip, l: loras('[<lora:prova:1>::0.5]'), m: loras('<lora:nada:1>'), s: pc('SetPCTextEncodeSettings', { clip: ['clip', 0], sdxl_width: 2048 }),
    ...encoded, ...Object.fromEntries(Object.keys(encoded).map(id => [`${id}0`, see(id)])),
  })
  fail(read2.ok && !Object.keys(read2.nodeErrors ?? {}).length, `A Prompt Control não rodou: ${JSON.stringify(read2).slice(0, 900)}`)
  /** As instruções de um nó, sem os números: um item por trecho. @param {string} id */
  const parts = id => String(read2.texts[`${id}0`][0]).split("'pooled_output'").slice(1)
  const during = (/** @type {string} */ id) => parts(id).map(t => `${/'prompt': '([^']*)'/.exec(t)?.[1] ?? ''}|${/'start_percent': ([\d.]+)/.exec(t)?.[1]}|${/'end_percent': ([\d.]+)/.exec(t)?.[1]}`).join(' ; ')
  fail(during('a') === 'a red cat|0.0|0.5 ; a blue cat|0.5|1.0', `O texto que muda no meio: ${during('a')}`)
  fail(during('b') === '|0.0|0.3 ; |0.3|1.0', `NODE não trocou o nó de texto: ${during('b')}`)
  fail(parts('c').length === 1 && parts('c')[0].includes('HookGroup'), 'COUPLE não ligou a segunda região.')
  fail(parts('d').length === 2 && parts('d')[0].includes("'strength': 0.7") && parts('d')[1].includes("'area': ('percentage', 1.0, 1.0, 0.0, 0.5)"), `AND e AREA: ${during('d')}`)
  // As notas do cartão contra o que os nós fazem: no nó de texto do motor, a LoRA programada dá dois trechos; no dela, um só.
  fail(parts('f').length === 2 && parts('f').every(t => t.includes('HookGroup')), `A LoRA programada não chegou às instruções: ${parts('f').length} trecho(s)`)
  fail(parts('e').length === 1 && parts('e')[0].includes('HookGroup'), 'A nota sobre a LoRA programada no texto não vale mais.')
  fail(parts('g').length === 1 && !parts('g')[0].includes('HookGroup'), 'A nota sobre a LoRA que não está no PC não vale mais.')
  fail(parts('h')[0].includes("'width': 1024"), 'A nota sobre o Configure PCTextEncode não vale mais: ele teve efeito.')

  await js('document.querySelectorAll(".top .tabs button")[2].click()')
  await waitFor('editor', '!!document.querySelector(".flow")', 60)
  const timed = {
    1: pc('MacroExpand', { text: 'DEF(color=[red:blue:0.5]) a color cat' }), 2: see('1'), 3: pc('ExtractScheduledPrompt', { text: ['1', 0], at: 0.2 }), 4: see('3'), 5: pc('ExtractScheduledPrompt', { text: ['1', 0], at: 0.8 }), 6: see('5'),
    7: clip, 8: pc('LazyTextEncode', { clip: ['7', 0], text: ['1', 0] }), 9: see('8'),
  }
  await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(timed))}], 'prompt.json', { type: 'application/json' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
  await waitFor('nós da Prompt Control no editor', 'document.querySelectorAll(".react-flow__node").length === 9', 20)
  await sleep(800)
  fail(!(await js('!!document.querySelector(".flow-need")')) && (await js('document.querySelectorAll(".react-flow__edge").length')) === 8, `O editor perdeu ligações da Prompt Control: ${await js('document.querySelectorAll(".react-flow__edge").length')} de 8`)
  await js(`document.activeElement?.blur(); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }))`)
  await waitFor('os textos nos nós', `(t => ['a [red:blue:0.5] cat', 'a red cat', 'a blue cat'].every(v => t.includes(v)) && t.some(v => v.includes("'end_percent': 0.5")))([...document.querySelectorAll('.fnode-text')].map(p => p.innerText.trim()))`, 60)
  await sleep(600)
  await shot('packs-20-prompt-editor')
  console.log(`Prompt Control: ${prompter.nodes.length} nós, os da lista; bibliotecas iguais; texto que muda na metade, região, área e LoRA programada chegam às instruções; as notas valem; no editor, 9 nós e 8 ligações`)
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')

  // A Krea 2 Edit: um Krea 2 em miniatura (um bloco, pesos sorteados) e um CLIP-G em zeros. A imagem não quer dizer nada; o que se confere
  // é que a foto de origem e cada ajuste chegam ao modelo e mudam o que ele faz.
  await openList()
  const kreaRow = `document.getElementById('ext-${KREA}')`
  const [F, T] = [128, 320]
  const block = (/** @type {string} */ k, /** @type {number} */ f, /** @type {number} */ headSize) => {
    const wide = 128 * Math.ceil((Math.floor((2 * f) / 3) * 4) / 128)
    return /** @type {[string, ...number[]][]} */ ([[`${k}.prenorm.scale`, f], [`${k}.postnorm.scale`, f], ...['wq', 'wk', 'wv', 'gate', 'wo'].map(n => [`${k}.attn.${n}.weight`, f, f]), [`${k}.attn.qknorm.qnorm.scale`, headSize], [`${k}.attn.qknorm.knorm.scale`, headSize], [`${k}.mlp.gate.weight`, wide, f], [`${k}.mlp.up.weight`, wide, f], [`${k}.mlp.down.weight`, f, wide]])
  }
  blankModel(path.join(data, 'models', 'diffusion_models', 'prova-krea.safetensors'), [
    ...pair('first', F, 64), ['blocks.0.mod.lin', 6 * F], ...block('blocks.0', F, 128), ...pair('tmlp.0', F, 256), ...pair('tmlp.2', F, F), ...pair('tproj.1', F * 6, F),
    ...[0, 1].flatMap(n => [...block(`txtfusion.layerwise_blocks.${n}`, T, 16), ...block(`txtfusion.refiner_blocks.${n}`, T, 16)]), ['txtfusion.projector.weight', 1, 4],
    ['txtmlp.0.scale', T], ...pair('txtmlp.1', F, T), ...pair('txtmlp.3', F, F), ['last.norm.scale', F], ...pair('last.linear', 64, F), ['last.modulation.lin', 2, F],
  ], Infinity)
  blankModel(path.join(data, 'models', 'text_encoders', 'prova-g.safetensors'), [
    ['text_model.embeddings.token_embedding.weight', 49408, 1280], ['text_model.embeddings.position_embedding.weight', 77, 1280], ...pair('text_model.final_layer_norm', 1280), ['text_projection.weight', 1280, 1280],
    ...Array.from({ length: 32 }, (_, n) => `text_model.encoder.layers.${n}`).flatMap(k => [...pair(`${k}.layer_norm1`, 1280), ...pair(`${k}.layer_norm2`, 1280), ...['q', 'k', 'v', 'out'].flatMap(a => pair(`${k}.self_attn.${a}_proj`, 1280, 1280)), ...pair(`${k}.mlp.fc1`, 5120, 1280), ...pair(`${k}.mlp.fc2`, 1280, 5120)]),
  ])
  await press(kreaRow, 'Instalar')
  await waitFor('aviso', `!!${kreaRow}.querySelector('.ext-confirm')`, 5)
  await press(`${kreaRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, kreaRow)
  await js(`${kreaRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-21-krea')
  fail(JSON.stringify(await nodesOf(KREA)) === JSON.stringify([...krea.nodes].sort()) && pip('freeze') === freezeBefore, `Os nós da Krea 2 Edit não são os da lista, ou as bibliotecas mudaram: ${await nodesOf(KREA)}`)
  const sampled = (/** @type {string} */ model, /** @type {number} */ seed) => ({ class_type: 'KSampler', inputs: { model: [model, 0], seed, steps: 2, cfg: 1, sampler_name: 'euler', scheduler: 'simple', positive: ['e', 0], negative: ['e', 0], latent_image: ['z', 0], denoise: 1 } })
  /** O mesmo pedido e a mesma seed, sem o nó e com ele de vários jeitos. @type {Record<string, Record<string, unknown> | null>} */
  const ways = { sem: null, foto1: { source_latent: ['p1', 0] }, foto2: { source_latent: ['p2', 0] }, forte: { source_latent: ['p1', 0], ref_boost: 20 }, aoLado: { source_latent: ['p1', 0], ref_position: 'beside (right of target)' }, duas: { source_latent: ['p1', 0], source_latent_b: ['p2', 0] } }
  const edited = await run({
    u: { class_type: 'UNETLoader', inputs: { unet_name: 'prova-krea.safetensors', weight_dtype: 'default' } }, c: { class_type: 'CLIPLoader', inputs: { clip_name: 'prova-g.safetensors', type: 'stable_diffusion', device: 'cpu' } },
    e: { class_type: 'Krea2EditGroundedEncode', inputs: { clip: ['c', 0], prompt: 'make it red' } }, z: { class_type: 'EmptySD3LatentImage', inputs: { width: 128, height: 128, batch_size: 1 } }, p1: sampled('u', 1), p2: sampled('u', 2),
    ...Object.fromEntries(Object.entries(ways).flatMap(([k, inputs]) => [...(inputs ? [[`${k}M`, { class_type: 'Krea2EditModelPatch', inputs: { model: ['u', 0], ...inputs } }]] : []), [`${k}K`, sampled(inputs ? `${k}M` : 'u', 9)], [`${k}0`, see(`${k}K`)]])),
  })
  const results = Object.keys(ways).map(k => String(edited.texts?.[`${k}0`]?.[0]))
  fail(edited.ok && results.every(t => t.includes('tensor(') && !t.includes('nan')) && new Set(results).size === results.length, `A Krea 2 Edit não rodou, ou um ajuste não mudou nada: ${JSON.stringify(edited).slice(0, 900)}`)
  // O fluxo do autor, como ele vem no pacote, abre no editor com tudo ligado.
  const theirs = readFileSync(path.join(data, 'custom_nodes', KREA, 'workflows', 'krea2_identity_edit.json'), 'utf8')
  await js('document.querySelectorAll(".top .tabs button")[2].click()')
  await waitFor('editor', '!!document.querySelector(".flow")', 60)
  await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(theirs)}], 'krea.json', { type: 'application/json' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
  await waitFor('o fluxo da Krea 2 Edit no editor', '[...document.querySelectorAll(".react-flow__node")].filter(n => /Krea2 Edit|negative \\(leave empty/.test(n.innerText)).length === 3', 20)
  await sleep(800)
  const [links, wanted] = [await js('document.querySelectorAll(".react-flow__edge").length'), JSON.parse(theirs).links.length]
  fail(links === wanted, `O editor perdeu ligações do fluxo da Krea 2 Edit: ${links} de ${wanted}`)
  await shot('packs-22-krea-editor')
  console.log(`Krea 2 Edit: ${krea.nodes.length} nós, os da lista; bibliotecas iguais; duas fotos, força, posição e duas juntas mudam o resultado; o fluxo do autor abre com as ${links} ligações`)
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')

  // A Advanced CLIP Text Encode: o peso de cada palavra, lido nas instruções que vão ao modelo. O leitor é um CLIP-L com números sorteados
  // só nas palavras e na saída: as camadas do meio, em zero, deixam cada palavra passar como entrou.
  await openList()
  const weightRow = `document.getElementById('ext-${WEIGHT}')`
  blankModel(path.join(data, 'models', 'text_encoders', 'prova-l.safetensors'), clipL, 5)
  await press(weightRow, 'Instalar')
  await waitFor('aviso', `!!${weightRow}.querySelector('.ext-confirm')`, 5)
  await press(`${weightRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, weightRow)
  await js(`${weightRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-23-peso')
  fail(JSON.stringify(await nodesOf(WEIGHT)) === JSON.stringify([...weigher.nodes].sort()) && pip('freeze') === freezeBefore, `Os nós da Advanced CLIP Text Encode não são os da lista, ou as bibliotecas mudaram: ${await nodesOf(WEIGHT)}`)
  const reader = { class_type: 'CLIPLoader', inputs: { clip_name: 'prova-l.safetensors', type: 'stable_diffusion', device: 'cpu' } }
  const both = { class_type: 'DualCLIPLoader', inputs: { clip_name1: 'prova-l.safetensors', clip_name2: 'prova-g.safetensors', type: 'sdxl', device: 'cpu' } }
  const said = 'a (red:1.4) cat, (blurry sky:0.6)'
  const common = (/** @type {string} */ from, /** @type {string} */ text) => ({ class_type: 'CLIPTextEncode', inputs: { clip: [from, 0], text } })
  const rule = (/** @type {string} */ weight_interpretation, token_normalization = 'none') => ({ class_type: 'BNK_CLIPTextEncodeAdvanced', inputs: { clip: ['l', 0], text: said, token_normalization, weight_interpretation } })
  const duo = (/** @type {string} */ text_l, /** @type {number} */ balance) => ({ class_type: 'BNK_CLIPTextEncodeSDXLAdvanced', inputs: { clip: ['x', 0], text_l, text_g: said, token_normalization: 'none', weight_interpretation: 'comfy', balance } })
  const rules = { comfy: rule('comfy'), a1111: rule('A1111'), compel: rule('compel'), mais: rule('comfy++'), menos: rule('down_weight'), media: rule('comfy', 'mean'), tamanho: rule('A1111', 'length') }
  const weighed = {
    ...rules, comum: common('l', said), liso: common('l', 'a red cat, blurry sky'), dois: common('x', said), meio: duo(said, 0.5), soG: duo(said, 1),
    medidas: { class_type: 'BNK_AddCLIPSDXLParams', inputs: { conditioning: ['comum', 0], width: 1152, height: 896, crop_w: 0, crop_h: 8, target_width: 1024, target_height: 768 } },
    refino: { class_type: 'BNK_AddCLIPSDXLRParams', inputs: { conditioning: ['comum', 0], width: 1152, height: 896, ascore: 6.5 } },
  }
  const scale = await run({ l: reader, x: both, ...weighed, ...Object.fromEntries(Object.keys(weighed).map(id => [`${id}0`, see(id)])) })
  fail(scale.ok && !Object.keys(scale.nodeErrors ?? {}).length, `A Advanced CLIP Text Encode não rodou: ${JSON.stringify(scale).slice(0, 900)}`)
  const words = (/** @type {string} */ id) => String(scale.texts[`${id}0`][0])
  /** As três primeiras linhas (começo, "a", "red"), só o primeiro número de cada. @param {string} id */
  const firsts = id => [...words(id).split("'pooled_output'")[0].matchAll(/\[\s*(-?[\d.]+(?:e[-+]\d+)?),/g)].slice(0, 3).map(m => Number(m[1]))
  const near = (/** @type {number[]} */ a, /** @type {number[]} */ b) => a.length === 3 && a.every((v, i) => Math.abs(v - b[i]) < 2e-4)
  fail(near(firsts('comfy'), firsts('comum')) && words('meio') === words('dois') && words('soG') !== words('dois'), `Sem mudar a regra, o resultado devia ser o do nó comum: ${firsts('comfy')} contra ${firsts('comum')}`)
  const [even, strong] = [firsts('liso'), firsts('a1111')], ratio = strong[2] / even[2] / (strong[1] / even[1])
  fail(Math.abs(ratio - 1.4) < 0.02, `O peso 1,4 chegou como ${ratio}: ${strong} contra ${even}`)
  fail(new Set(Object.keys(rules).map(words)).size === Object.keys(rules).length && !Object.keys(weighed).some(id => /\bnan\b/.test(words(id))), 'Duas regras de peso deram o mesmo resultado, ou um número se perdeu.')
  fail(/'width': 1152, 'height': 896, 'crop_w': 0, 'crop_h': 8, 'target_width': 1024, 'target_height': 768/.test(words('medidas')) && words('refino').includes("'aesthetic_score': 6.5"), `As medidas do SDXL não chegaram: ${words('medidas').slice(-200)}`)
  const uneven = await run({ x: both, d: duo('cat '.repeat(90), 0.5), o: see('d') })
  fail(!uneven.ok, 'A nota sobre os dois textos de tamanho diferente não vale mais: rodou.')
  await js('document.querySelectorAll(".top .tabs button")[2].click()')
  await waitFor('editor', '!!document.querySelector(".flow")', 60)
  const asked = { 1: reader, 2: { ...rule('A1111', 'mean'), inputs: { ...rule('A1111', 'mean').inputs, clip: ['1', 0] } }, 3: { class_type: 'BNK_AddCLIPSDXLParams', inputs: { ...weighed.medidas.inputs, conditioning: ['2', 0] } }, 4: see('3') }
  await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(asked))}], 'peso.json', { type: 'application/json' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
  await waitFor('nós da Advanced CLIP Text Encode no editor', 'document.querySelectorAll(".react-flow__node").length === 4', 20)
  await sleep(800)
  fail(!(await js('!!document.querySelector(".flow-need")')) && (await js('document.querySelectorAll(".react-flow__edge").length')) === 3, 'O editor perdeu ligações da Advanced CLIP Text Encode.')
  await js(`document.activeElement?.blur(); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }))`)
  await waitFor('as medidas no nó', `[...document.querySelectorAll('.fnode-text')].some(p => p.innerText.includes("'crop_h': 8"))`, 60)
  await sleep(600)
  await shot('packs-24-peso-editor')
  console.log(`Advanced CLIP Text Encode: ${weigher.nodes.length} nós, os da lista; bibliotecas iguais; peso 1,4 chega como ${ratio.toFixed(3)}; 7 regras diferentes; sem regra, igual ao nó comum; medidas do SDXL; textos de tamanho diferente param com erro; no editor, 4 nós e 3 ligações`)
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')

  // A Krea 2 Ostris Edit, na mesma Krea 2 em miniatura. O motor faz o mesmo método sozinho, então ele serve de gabarito: com uma foto e com
  // duas, o resultado tem de sair igual ao dele, número por número.
  await openList()
  const ostrisRow = `document.getElementById('ext-${OSTRIS}')`
  await press(ostrisRow, 'Instalar')
  await waitFor('aviso', `!!${ostrisRow}.querySelector('.ext-confirm')`, 5)
  await press(`${ostrisRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, ostrisRow)
  await js(`${ostrisRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-25-ostris')
  fail(JSON.stringify(await nodesOf(OSTRIS)) === JSON.stringify([...ostris.nodes].sort()) && pip('freeze') === freezeBefore, `Os nós da Krea 2 Ostris Edit não são os da lista, ou as bibliotecas mudaram: ${await nodesOf(OSTRIS)}`)
  {
    const node = (/** @type {string} */ class_type, /** @type {Record<string, unknown>} */ inputs) => ({ class_type, inputs })
    const made = (/** @type {string} */ model, /** @type {string} */ positive) => { const k = sampled(model, 9); return { ...k, inputs: { ...k.inputs, positive: [positive, 0] } } }
    const native = (/** @type {string} */ from) => node('FluxKontextMultiReferenceLatentMethod', { conditioning: [from, 0], reference_latents_method: 'index_timestep_zero' })
    /** @type {Record<string, Record<string, unknown>>} */
    const tries = { sem: made('u', 'e'), semFoto: made('m', 'e'), motor1: made('u', 'n1'), dela1: made('m', 'r1'), motor2: made('u', 'n2'), dela2: made('m', 'r2'), guardada: made('g', 'r2'), outra: made('k', 'e') }
    const got = await run({
      u: node('UNETLoader', { unet_name: 'prova-krea.safetensors', weight_dtype: 'default' }), c: node('CLIPLoader', { clip_name: 'prova-g.safetensors', type: 'stable_diffusion', device: 'cpu' }), z: node('EmptySD3LatentImage', { width: 128, height: 128, batch_size: 1 }),
      e: node('TextEncodeKrea2OstrisEdit', { clip: ['c', 0], prompt: 'make it red' }), p1: sampled('u', 1), p2: sampled('u', 2),
      r1: node('ReferenceLatent', { conditioning: ['e', 0], latent: ['p1', 0] }), r2: node('ReferenceLatent', { conditioning: ['r1', 0], latent: ['p2', 0] }), n1: native('r1'), n2: native('r2'),
      m: node('Krea2OstrisEditModelPatch', { model: ['u', 0], kv_cache: false }), g: node('Krea2OstrisEditModelPatch', { model: ['u', 0], kv_cache: true }), k: node('Krea2EditModelPatch', { model: ['u', 0], source_latent: ['p1', 0] }),
      v: node('VAELoader', { vae_name: 'pixel_space' }), i: node('EmptyImage', { width: 1600, height: 1200, batch_size: 1, color: 255 }), t: node('TextEncodeKrea2OstrisEdit', { clip: ['c', 0], prompt: 'x', vae: ['v', 0], image1: ['i', 0], image3: ['i', 0] }), t0: see('t'),
      ...tries, ...Object.fromEntries(Object.keys(tries).map(k => [`${k}0`, see(k)])),
    })
    const of = (/** @type {string} */ k) => String(got.texts?.[`${k}0`]?.[0])
    fail(got.ok && !Object.keys(got.nodeErrors ?? {}).length && Object.keys(tries).every(k => of(k).includes('tensor(') && !of(k).includes('nan')), `A Krea 2 Ostris Edit não rodou: ${JSON.stringify(got).slice(0, 900)}`)
    fail(of('semFoto') === of('sem') && of('dela1') === of('motor1') && of('dela2') === of('motor2') && new Set(['sem', 'dela1', 'dela2'].map(of)).size === 3, 'A Krea 2 Ostris Edit não deu o mesmo que o motor, ou a foto não mudou nada.')
    fail(of('guardada') !== of('sem') && of('outra') !== of('dela1'), 'kv_cache perdeu as fotos, ou a nota de que o método é outro não vale mais.')
    fail((of('t').split("'reference_latents'")[1]?.match(/tensor\(/g) ?? []).length === 2, `As duas fotos não viraram referência: ${of('t').slice(-300)}`)
    const example = readFileSync(path.join(data, 'custom_nodes', OSTRIS, 'workflow', 'Krea2_Ostris_Edit.json'), 'utf8')
    await js('document.querySelectorAll(".top .tabs button")[2].click()')
    await waitFor('editor', '!!document.querySelector(".flow")', 60)
    await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(example)}], 'ostris.json', { type: 'application/json' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
    await waitFor('o fluxo da Krea 2 Ostris Edit no editor', `document.querySelectorAll('.react-flow__node').length === ${JSON.parse(example).nodes.length}`, 20)
    await sleep(800)
    const [has, due] = [await js('document.querySelectorAll(".react-flow__edge").length'), JSON.parse(example).links.length]
    fail(has === due, `O editor perdeu ligações do fluxo da Krea 2 Ostris Edit: ${has} de ${due}`)
    await shot('packs-26-ostris-editor')
    console.log(`Krea 2 Ostris Edit: ${ostris.nodes.length} nós, os da lista; bibliotecas iguais; com uma e com duas fotos, igual ao método do motor; o fluxo do autor abre com as ${has} ligações`)
  }
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')

  // A Advanced Redux Control, com o leitor de imagem e o Redux em miniatura (o desenho é o de verdade, os pesos quase todos zero). Na força
  // máxima ela tem de dar o mesmo que o nó do motor; mais fraca, com a foto inteira e com máscara, outra coisa.
  await openList()
  const reduxRow = `document.getElementById('ext-${REDUX}')`
  blankModel(path.join(data, 'models', 'clip_vision', 'prova-olho.safetensors'), [
    ...pair('vision_model.embeddings.patch_embedding', 1152, 3, 14, 14), ['vision_model.embeddings.position_embedding.weight', 729, 1152], ...pair('vision_model.post_layernorm', 1152),
    ...Array.from({ length: 27 }, (_, n) => `vision_model.encoder.layers.${n}`).flatMap(k => [...pair(`${k}.layer_norm1`, 1152), ...pair(`${k}.layer_norm2`, 1152), ...['q', 'k', 'v', 'out'].flatMap(a => pair(`${k}.self_attn.${a}_proj`, 1152, 1152)), ...pair(`${k}.mlp.fc1`, 4304, 1152), ...pair(`${k}.mlp.fc2`, 1152, 4304)]),
  ], 5)
  blankModel(path.join(data, 'models', 'style_models', 'prova-redux.safetensors'), [...pair('redux_up', 12288, 1152), ...pair('redux_down', 4096, 12288)], Infinity)
  await press(reduxRow, 'Instalar')
  await waitFor('aviso', `!!${reduxRow}.querySelector('.ext-confirm')`, 5)
  await press(`${reduxRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, reduxRow)
  await js(`${reduxRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-27-redux')
  fail(JSON.stringify(await nodesOf(REDUX)) === JSON.stringify([...redux.nodes].sort()) && pip('freeze') === freezeBefore, `Os nós da Advanced Redux Control não são os da lista, ou as bibliotecas mudaram: ${await nodesOf(REDUX)}`)
  {
    const node = (/** @type {string} */ class_type, /** @type {Record<string, unknown>} */ inputs) => ({ class_type, inputs })
    const fine = (inputs = {}) => node('ReduxAdvanced', { conditioning: ['c', 0], style_model: ['s', 0], clip_vision: ['o', 0], image: ['i', 0], downsampling_factor: 3, downsampling_function: 'area', mode: 'center crop (square)', weight: 1, autocrop_margin: 0.1, ...inputs })
    const simple = (/** @type {string} */ image_strength) => node('StyleModelApplySimple', { conditioning: ['c', 0], style_model: ['s', 0], clip_vision_output: ['e', 0], image_strength })
    const native = (/** @type {string} */ from) => node('StyleModelApply', { conditioning: ['c', 0], style_model: ['s', 0], clip_vision_output: [from, 0], strength: 1, strength_type: 'multiply' })
    const base = {
      l: node('CLIPLoader', { clip_name: 'prova-l.safetensors', type: 'sd3', device: 'cpu' }), c: node('CLIPTextEncode', { clip: ['l', 0], text: 'a cat' }),
      s: node('StyleModelLoader', { style_model_name: 'prova-redux.safetensors' }), o: node('CLIPVisionLoader', { clip_name: 'prova-olho.safetensors' }),
    }
    /** @type {Record<string, Record<string, unknown>>} */
    const tries = { motor: native('e'), maxima: simple('highest'), media: simple('medium'), minima: simple('lowest'), um: fine({ downsampling_factor: 1 }), umMotor: native('e2'), dois: fine({ downsampling_factor: 2 }), inteira: fine({ mode: 'keep aspect ratio' }), preta: fine({ mask: ['k', 0] }) }
    const got = await run({
      ...base, r: node('EmptyImage', { width: 450, height: 600, batch_size: 1, color: 0xff0000 }), b: node('EmptyImage', { width: 450, height: 600, batch_size: 1, color: 0x0000ff }),
      i: node('ImageStitch', { image1: ['r', 0], image2: ['b', 0], direction: 'right', match_image_size: true, spacing_width: 0, spacing_color: 'white' }), k: node('SolidMask', { value: 0, width: 64, height: 64 }),
      e: node('CLIPVisionEncode', { clip_vision: ['o', 0], image: ['i', 0], crop: 'center' }), e2: node('CLIPVisionEncode', { clip_vision: ['o', 0], image: ['um', 1], crop: 'none' }),
      ...tries, ...Object.fromEntries(['c', ...Object.keys(tries)].map(k => [`${k}0`, see(k)])),
    })
    const of = (/** @type {string} */ k) => String(got.texts?.[`${k}0`]?.[0])
    fail(got.ok && !Object.keys(got.nodeErrors ?? {}).length && ['c', ...Object.keys(tries)].every(k => of(k).includes('tensor(') && !of(k).includes('nan')), `A Advanced Redux Control não rodou: ${JSON.stringify(got).slice(0, 900)}`)
    fail(of('maxima') === of('motor') && of('um') === of('umMotor'), 'Na força máxima, a Advanced Redux Control não deu o mesmo que o nó do motor.')
    fail(new Set(['c', 'maxima', 'media', 'minima', 'dois', 'inteira'].map(of)).size === 6, 'A força ou o recorte da Advanced Redux Control não mudou nada.')
    fail(of('preta') === of('c'), 'A máscara preta não desliga mais a foto: a nota do cartão ficou velha.')
    const two = await run({ ...base, i: node('EmptyImage', { width: 500, height: 500, batch_size: 2, color: 255 }), x: fine(), x0: see('x') })
    fail(!two.ok, 'Duas fotos num nó só rodaram: a nota do cartão ficou velha.')
    const example = JSON.parse(readFileSync(path.join(data, 'custom_nodes', REDUX, 'advanced_workflow.json'), 'utf8'))
    // O PrimitiveNode vira o valor do campo, e a ligação dele some junto. A moldura de grupo também é um .react-flow__node.
    const plain = new Set(example.nodes.filter((/** @type {{ type: string }} */ n) => n.type !== 'PrimitiveNode').map((/** @type {{ id: number }} */ n) => n.id))
    await js('document.querySelectorAll(".top .tabs button")[2].click()')
    await waitFor('editor', '!!document.querySelector(".flow")', 60)
    await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(example))}], 'redux.json', { type: 'application/json' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
    await waitFor('o fluxo da Advanced Redux Control no editor', `document.querySelectorAll('.react-flow__node-frames').length === ${plain.size}`, 20)
    await sleep(800)
    const [has, due] = [await js('document.querySelectorAll(".react-flow__edge").length'), example.links.filter((/** @type {number[]} */ l) => plain.has(l[1])).length]
    fail(has === due, `O editor perdeu ligações do fluxo da Advanced Redux Control: ${has} de ${due}`)
    await shot('packs-28-redux-editor')
    console.log(`Advanced Redux Control: ${redux.nodes.length} nós, os da lista; bibliotecas iguais; na força máxima, igual ao nó do motor; máscara preta desliga a foto e duas fotos param, como o cartão diz; o fluxo do autor abre com as ${has} ligações`)
  }
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')

  // A Adaptive Guidance, na mesma Krea 2 em miniatura. Ela não lê texto (os pesos do leitor são zero), então o pedido e o negativo são duas
  // fotos de referência. O gabarito é o guia do motor: com limiar 1, igual a ele; com limiar baixo, igual a tirar a CFG depois do primeiro passo.
  await openList()
  const guideRow = `document.getElementById('ext-${GUIDE}')`
  await press(guideRow, 'Instalar')
  await waitFor('aviso', `!!${guideRow}.querySelector('.ext-confirm')`, 5)
  await press(`${guideRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, guideRow)
  await js(`${guideRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-29-guia')
  fail(JSON.stringify(await nodesOf(GUIDE)) === JSON.stringify([...guide.nodes].sort()) && pip('freeze') === freezeBefore, `Os nós da Adaptive Guidance não são os da lista, ou as bibliotecas mudaram: ${await nodesOf(GUIDE)}`)
  {
    const node = (/** @type {string} */ class_type, /** @type {Record<string, unknown>} */ inputs) => ({ class_type, inputs })
    const photo = (/** @type {string} */ from) => node('FluxKontextMultiReferenceLatentMethod', { conditioning: [from, 0], reference_latents_method: 'index_timestep_zero' })
    const both = { positive: ['p', 0], negative: ['q', 0] }
    const cfg = (/** @type {number} */ value, model = 'u') => node('CFGGuider', { model: [model, 0], ...both, cfg: value })
    const ours = (/** @type {number} */ threshold, inputs = {}) => node('AdaptiveGuidance', { model: ['u', 0], ...both, threshold, cfg: 4, uncond_zero_scale: 0, cfg_start_pct: 0, ...inputs })
    const perp = { model: ['u', 0], ...both, empty_conditioning: ['e', 0], cfg: 4, neg_scale: 1 }
    const shaped = (inputs = {}) => node('AdaptiveProjectedGuidance', { model: ['u', 0], momentum: 0, eta: 1, norm_threshold: 0, mode: 'normal', adaptive_momentum: 0, ...inputs })
    const drawn = (/** @type {string} */ guider, /** @type {[string, number]} */ sigmas = ['sg', 0], latent = 'z', noise = 'n') => node('SamplerCustomAdvanced', { noise: [noise, 0], guider: [guider, 0], sampler: ['sa', 0], sigmas, latent_image: [latent, 0] })
    /** @type {Record<string, Record<string, unknown>>} */
    const tries = { motor: drawn('g1'), limiar1: drawn('g2'), baixo: drawn('g3'), sem: drawn('g4'), tarde: drawn('g5'), perp: drawn('g6'), perp1: drawn('g7'), neutra: drawn('g8'), projetada: drawn('g9') }
    const graph = (/** @type {number} */ seed) => ({
      u: node('UNETLoader', { unet_name: 'prova-krea.safetensors', weight_dtype: 'default' }), c: node('CLIPLoader', { clip_name: 'prova-g.safetensors', type: 'stable_diffusion', device: 'cpu' }), e: node('TextEncodeKrea2OstrisEdit', { clip: ['c', 0], prompt: 'x' }),
      z: node('EmptySD3LatentImage', { width: 128, height: 128, batch_size: 1 }), l1: sampled('u', 1), l2: sampled('u', 2), r1: node('ReferenceLatent', { conditioning: ['e', 0], latent: ['l1', 0] }), r2: node('ReferenceLatent', { conditioning: ['e', 0], latent: ['l2', 0] }), p: photo('r1'), q: photo('r2'),
      n: node('RandomNoise', { noise_seed: seed }), n0: node('DisableNoise', {}), sa: node('KSamplerSelect', { sampler_name: 'euler' }), sg: node('BasicScheduler', { model: ['u', 0], scheduler: 'simple', steps: 3, denoise: 1 }), sp: node('SplitSigmas', { sigmas: ['sg', 0], step: 1 }),
      g1: cfg(4), g2: ours(1), g3: ours(0.9), g4: cfg(1), g5: ours(1, { cfg_start_pct: 0.5 }), g6: node('PerpNegGuider', perp), g7: node('PerpNegAdaptiveGuidanceGuider', { ...perp, threshold: 1, uncond_zero_scale: 0, cfg_start_pct: 0 }),
      a1: shaped(), g8: cfg(4, 'a1'), a2: shaped({ momentum: 0.5, eta: 0.5, norm_threshold: 15 }), g9: cfg(4, 'a2'),
      first: drawn('g1', ['sp', 0]), rest: drawn('g4', ['sp', 1], 'first', 'n0'), d1: node('LatentSubtract', { samples1: ['baixo', 0], samples2: ['rest', 0] }), d2: node('LatentSubtract', { samples1: ['motor', 0], samples2: ['neutra', 0] }), d3: node('LatentSubtract', { samples1: ['motor', 0], samples2: ['baixo', 0] }),
      ...tries, ...Object.fromEntries([...Object.keys(tries), 'd1', 'd2', 'd3'].map(k => [`${k}0`, see(k)])),
    })
    const got = await run(graph(5))
    const of = (/** @type {string} */ k, from = got) => String(from.texts?.[`${k}0`]?.[0])
    /** A maior diferença entre dois resultados, nos números que o nó mostra. */
    const gap = (/** @type {string} */ k) => Math.max(...(of(k).match(/\d+\.\d*(?:e[+-]\d+)?/g) ?? ['Infinity']).map(Number))
    fail(got.ok && !Object.keys(got.nodeErrors ?? {}).length && Object.keys(tries).every(k => of(k).includes('tensor(') && !of(k).includes('nan')), `A Adaptive Guidance não rodou: ${JSON.stringify(got).slice(0, 900)}`)
    fail(of('limiar1') === of('motor') && of('perp1') === of('perp'), 'Com limiar 1, a Adaptive Guidance não deu o mesmo que o guia do motor.')
    fail(gap('d1') < 0.001 && gap('d2') < 0.001 && gap('d3') > 0.005, `Tirar a CFG no meio não saiu igual a tirar na mão: ${gap('d1')}, ${gap('d2')}, ${gap('d3')}`)
    fail(new Set(['motor', 'baixo', 'sem', 'tarde', 'perp', 'projetada'].map(k => of(k))).size === 6, 'Um ajuste da Adaptive Guidance não mudou nada.')
    // O guia fica guardado no motor entre um pedido e outro: não pode levar nada de um para o outro.
    await run(graph(6))
    const again = await run(graph(5))
    fail(Object.keys(tries).every(k => of(k, again) === of(k)), 'O mesmo pedido, feito de novo, deu outro resultado na Adaptive Guidance.')
    const example = JSON.parse(readFileSync(path.join(data, 'custom_nodes', GUIDE, 'example_workflows', 'AGExample.json'), 'utf8'))
    const plain = new Set(example.nodes.filter((/** @type {{ type: string }} */ n) => n.type !== 'PrimitiveNode').map((/** @type {{ id: number }} */ n) => n.id))
    await js('document.querySelectorAll(".top .tabs button")[2].click()')
    await waitFor('editor', '!!document.querySelector(".flow")', 60)
    await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(example))}], 'guia.json', { type: 'application/json' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
    await waitFor('o fluxo da Adaptive Guidance no editor', `document.querySelectorAll('.react-flow__node-frames').length === ${plain.size}`, 20)
    await sleep(800)
    const [has, due] = [await js('document.querySelectorAll(".react-flow__edge").length'), example.links.filter((/** @type {number[]} */ l) => plain.has(l[1])).length]
    fail(has === due, `O editor perdeu ligações do fluxo da Adaptive Guidance: ${has} de ${due}`)
    await shot('packs-30-guia-editor')
    console.log(`Adaptive Guidance: ${guide.nodes.length} nós, os da lista; bibliotecas iguais; com limiar 1, igual ao guia do motor; com limiar baixo, igual a tirar a CFG na mão (${gap('d1')}); de novo, igual; o fluxo do autor abre com as ${has} ligações`)
  }
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')

  // A Krea 2 Style Transfer, na mesma Krea 2 em miniatura (um bloco só: o ajuste recomendado mexe nos blocos 7 a 27, então aqui vai o custom).
  // As fotos são dois latentes prontos, porque a pasta da prova não tem o VAE da Krea 2.
  await openList()
  const styleRow = `document.getElementById('ext-${STYLE}')`
  await press(styleRow, 'Instalar')
  await waitFor('aviso', `!!${styleRow}.querySelector('.ext-confirm')`, 5)
  await press(`${styleRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, styleRow)
  await js(`${styleRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-31-estilo')
  fail(JSON.stringify(await nodesOf(STYLE)) === JSON.stringify([...styler.nodes].sort()) && pip('freeze') === freezeBefore, `Os nós da Krea 2 Style Transfer não são os da lista, ou as bibliotecas mudaram: ${await nodesOf(STYLE)}`)
  {
    const node = (/** @type {string} */ class_type, /** @type {Record<string, unknown>} */ inputs) => ({ class_type, inputs })
    const fine = { mode: 'custom', style_strength: 1, ref_value_mix: 1, rf_mode: 'flowturbo_pc', gamma: 0.5, beta: 2.5, high_scale_start: 1.04, high_scale_end: 0, low_scale_start: 1, low_scale_end: 1.1, adain_strength: 0.85, blocks: '0' }
    const one = (/** @type {string} */ photo, inputs = {}) => node('Krea2StyleTransfer', { model: ['u', 0], reference_latent: [photo, 0], ref_conditioning: ['e', 0], ...fine, value_adain_strength: 0.65, ref_k_strength: 1.06, ...inputs })
    const two = (/** @type {string} */ first) => node('Krea2TwoStyleTransfer', { model: ['u', 0], style_refs: ['both', 0], ref_conditioning: ['e', 0], ...fine, primary_reference: first, ref_k_1: 1.08, ref_k_2: 1.08, stage_focus: 0.85, first_phase_ratio: 0.75 })
    /** @type {Record<string, Record<string, unknown>>} */
    const tries = { foto1: one('p1'), foto2: one('p2'), forte: one('p1', { ref_k_strength: 3 }), desligada: one('p1', { style_strength: 0 }), duas1: two('1'), duas2: two('2') }
    const base = {
      u: node('UNETLoader', { unet_name: 'prova-krea.safetensors', weight_dtype: 'default' }), c: node('CLIPLoader', { clip_name: 'prova-g.safetensors', type: 'stable_diffusion', device: 'cpu' }), e: node('TextEncodeKrea2OstrisEdit', { clip: ['c', 0], prompt: 'x' }),
      z: node('EmptySD3LatentImage', { width: 128, height: 128, batch_size: 1 }), p1: sampled('u', 1), p2: sampled('u', 2),
    }
    const graph = (/** @type {Record<string, Record<string, unknown>>} */ list) => ({
      ...base, both: node('Krea2TwoStyleReferences', { reference_latent_1: ['p1', 0], reference_latent_2: ['p2', 0] }), motor: sampled('u', 5), motor0: see('motor'),
      ...Object.fromEntries(Object.entries(list).flatMap(([k, n]) => [[k, n], [`${k}1`, sampled(k, 5)], [`${k}0`, see(`${k}1`)]])),
    })
    const got = await run(graph(tries))
    const of = (/** @type {string} */ k, from = got) => String(from.texts?.[`${k}0`]?.[0])
    const all = ['motor', ...Object.keys(tries)]
    fail(got.ok && !Object.keys(got.nodeErrors ?? {}).length && all.every(k => of(k).includes('tensor(') && !of(k).includes('nan')), `A Krea 2 Style Transfer não rodou: ${JSON.stringify(got).slice(0, 900)}`)
    fail(of('desligada') === of('motor') && new Set(all.map(k => of(k))).size === all.length - 1, 'A foto, a força ou a ordem das fotos da Krea 2 Style Transfer não mudou nada, ou a força 0 não desligou o estilo.')
    // Ela troca funções dentro do modelo já carregado: sem o nó, ele tem de voltar a dar o resultado do motor.
    const after = await run({ ...base, n: node('RandomNoise', { noise_seed: 1 }), motor: sampled('u', 6), motor0: see('motor') })
    const again = await run({ ...base, motor: sampled('u', 5), motor0: see('motor') })
    fail(of('motor', after) !== of('motor') && of('motor', again) === of('motor'), 'Depois da Krea 2 Style Transfer, o modelo sem o nó não voltou ao resultado do motor.')
    const other = await run({ ...base, z9: node('EmptySD3LatentImage', { width: 192, height: 128, batch_size: 1 }), x: one('p1'), x1: { ...sampled('x', 5), inputs: { ...sampled('x', 5).inputs, latent_image: ['z9', 0] } }, x0: see('x1') })
    fail(!other.ok && /mismatch/.test(JSON.stringify(other)), 'Tamanhos diferentes não pararam com o motivo: a nota do cartão ficou velha.')
    // As 12 abas do editor já estão abertas: este fluxo entra no lugar do da aba atual, em que ninguém mexeu.
    const example = JSON.parse(readFileSync(path.join(data, 'custom_nodes', STYLE, 'workflows', 'Krea2 Two Style Transfer.json'), 'utf8'))
    await js('document.querySelectorAll(".top .tabs button")[2].click()')
    await waitFor('editor', '!!document.querySelector(".flow")', 60)
    await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(example))}], 'estilo.json', { type: 'application/json' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
    await waitFor('o fluxo da Krea 2 Style Transfer no editor', `document.querySelectorAll('.react-flow__node-frames').length === ${example.nodes.length} && [...document.querySelectorAll('.react-flow__node-frames')].some(n => /Krea2 Two Style Transfer/.test(n.innerText))`, 20)
    await sleep(800)
    const has = await js('document.querySelectorAll(".react-flow__edge").length')
    fail(has === example.links.length, `O editor perdeu ligações do fluxo da Krea 2 Style Transfer: ${has} de ${example.links.length}`)
    await shot('packs-32-estilo-editor')
    console.log(`Krea 2 Style Transfer: ${styler.nodes.length} nós, os da lista; bibliotecas iguais; foto, força e ordem mudam a imagem; força 0 e o modelo sem o nó, iguais ao motor; tamanhos diferentes param com o motivo; o fluxo do autor abre com as ${has} ligações`)
  }
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')

  // A IC-Light Native: o menor SD 1.5 que o motor reconhece (um nível, pesos sorteados) e os modelos dela em miniatura, com 8 e 12 canais de
  // entrada. Com o modelo dela em zero, tem de sair o mesmo que o motor: alargar a entrada não pode mudar nada sozinho.
  await openList()
  const lightRow = `document.getElementById('ext-${LIGHT}')`
  const res = (/** @type {string} */ k, /** @type {number} */ from) => [...pair(`${k}.in_layers.0`, from), ...pair(`${k}.in_layers.2`, 320, from, 3, 3), ...pair(`${k}.emb_layers.1`, 320, 1280), ...pair(`${k}.out_layers.0`, 320), ...pair(`${k}.out_layers.3`, 320, 320, 3, 3), ...(from === 320 ? [] : pair(`${k}.skip_connection`, 320, from, 1, 1))]
  const look = (/** @type {string} */ k, inner = true) => {
    const b = `${k}.transformer_blocks.0`
    const attn = (/** @type {string} */ n, /** @type {number} */ from) => /** @type {[string, ...number[]][]} */ ([[`${b}.${n}.to_q.weight`, 320, 320], [`${b}.${n}.to_k.weight`, 320, from], [`${b}.${n}.to_v.weight`, 320, from], ...pair(`${b}.${n}.to_out.0`, 320, 320)])
    return [...pair(`${k}.norm`, 320), ...pair(`${k}.proj_in`, 320, 320, 1, 1), ...(inner ? [...attn('attn1', 320), ...attn('attn2', 768), ...pair(`${b}.ff.net.0.proj`, 2560, 320), ...pair(`${b}.ff.net.2`, 320, 1280), ...[1, 2, 3].flatMap(n => pair(`${b}.norm${n}`, 320))] : []), ...pair(`${k}.proj_out`, 320, 320, 1, 1)]
  }
  const sd15 = (/** @type {number} */ channels) => [
    ...pair('time_embed.0', 1280, 320), ...pair('time_embed.2', 1280, 1280), ...pair('input_blocks.0.0', 320, channels, 3, 3), ...res('input_blocks.1.0', 320), ...look('input_blocks.1.1'),
    ...res('middle_block.0', 320), ...look('middle_block.1', false), ...res('middle_block.2', 320), ...[0, 1].flatMap(n => [...res(`output_blocks.${n}.0`, 640), ...look(`output_blocks.${n}.1`)]), ...pair('out.0', 320), ...pair('out.2', 4, 320, 3, 3),
  ]
  for (const [name, channels, dice] of /** @type {[string, number, number][]} */ ([['sd15', 4, Infinity], ['fc', 8, Infinity], ['fbc', 12, Infinity], ['fc-zero', 8, 0]])) blankModel(path.join(data, 'models', 'diffusion_models', `prova-${name}.safetensors`), sd15(channels), dice)
  await press(lightRow, 'Instalar')
  await waitFor('aviso', `!!${lightRow}.querySelector('.ext-confirm')`, 5)
  await press(`${lightRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, lightRow)
  await js(`${lightRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-33-luz')
  fail(JSON.stringify(await nodesOf(LIGHT)) === JSON.stringify([...lighter.nodes].sort()) && pip('freeze') === freezeBefore, `Os nós da IC-Light Native não são os da lista, ou as bibliotecas mudaram: ${await nodesOf(LIGHT)}`)
  {
    const node = (/** @type {string} */ class_type, /** @type {Record<string, unknown>} */ inputs) => ({ class_type, inputs })
    const loaded = (/** @type {string} */ name) => node('UNETLoader', { unet_name: `prova-${name}.safetensors`, weight_dtype: 'default' })
    const lit = (/** @type {string} */ ic_model, /** @type {string} */ c_concat) => node('ICLightAppply', { model: ['u', 0], ic_model: [ic_model, 0], c_concat: [c_concat, 0] })
    /** @type {Record<string, Record<string, unknown>>} */
    const tries = { zerada: lit('mz', 'p1'), foto1: lit('m1', 'p1'), foto2: lit('m1', 'p2'), fundo: lit('m2', 'both') }
    const base = {
      u: loaded('sd15'), c: node('CLIPLoader', { clip_name: 'prova-l.safetensors', type: 'stable_diffusion', device: 'cpu' }), e: node('CLIPTextEncode', { clip: ['c', 0], text: 'x' }),
      z: node('EmptyLatentImage', { width: 128, height: 128, batch_size: 1 }), p1: sampled('u', 1), p2: sampled('u', 2),
    }
    const models = { m1: loaded('fc'), m2: loaded('fbc'), mz: loaded('fc-zero'), both: node('LatentBatch', { samples1: ['p1', 0], samples2: ['p2', 0] }) }
    const got = await run({
      ...base, ...models, motor: sampled('u', 5), motor0: see('motor'), ...Object.fromEntries(Object.entries(tries).flatMap(([k, n]) => [[k, n], [`${k}1`, sampled(k, 5)], [`${k}0`, see(`${k}1`)]])),
      i: node('EmptyImage', { width: 16, height: 16, batch_size: 1, color: 0xffffff }), a: node('SolidMask', { value: 0, width: 16, height: 16 }), a1: node('SolidMask', { value: 1, width: 16, height: 16 }), i0: see('i'),
      g: node('ICLightApplyMaskGrey', { image: ['i', 0], alpha: ['a', 0] }), cinza0: see('g'), g1: node('ICLightApplyMaskGrey', { image: ['i', 0], alpha: ['a1', 0] }), branca0: see('g1'),
    })
    const of = (/** @type {string} */ k, from = got) => String(from.texts?.[`${k}0`]?.[0])
    const all = ['motor', ...Object.keys(tries)]
    fail(got.ok && !Object.keys(got.nodeErrors ?? {}).length && all.every(k => of(k).includes('tensor(') && !of(k).includes('nan')), `A IC-Light Native não rodou: ${JSON.stringify(got).slice(0, 900)}`)
    fail(of('zerada') === of('motor'), 'Com o modelo dela em zero, a IC-Light Native não deu o mesmo que o motor.')
    fail(new Set(all.map(k => of(k))).size === all.length - 1, 'A foto ou o fundo da IC-Light Native não mudou nada.')
    fail(of('branca') === of('i') && /0\.5000/.test(of('cinza')) && !/1\./.test(of('cinza')), `O cinza da IC-Light Native saiu errado: ${of('cinza').slice(0, 200)}`)
    // Ela alarga a entrada do modelo já carregado: sem o nó, ele tem de voltar a dar o resultado do motor.
    const after = await run({ ...base, motor: sampled('u', 6), motor0: see('motor') })
    const again = await run({ ...base, motor: sampled('u', 5), motor0: see('motor') })
    fail(of('motor', after) !== of('motor') && of('motor', again) === of('motor'), 'Depois da IC-Light Native, o modelo sem o nó não voltou ao resultado do motor.')
    const wrong = await run({ ...base, ...models, x: lit('m1', 'both'), x1: sampled('x', 5), x0: see('x1') })
    fail(!wrong.ok && /channels/.test(JSON.stringify(wrong)), 'Duas fotos no modelo de uma não pararam com o motivo: a nota do cartão ficou velha.')
    // No editor, o exemplo do autor: abre inteiro, com o aviso dos nós que não são dela.
    const example = JSON.parse(readFileSync(path.join(data, 'custom_nodes', LIGHT, 'examples', 'fg.json'), 'utf8'))
    await js('document.querySelectorAll(".top .tabs button")[2].click()')
    await waitFor('editor', '!!document.querySelector(".flow")', 60)
    await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(example))}], 'luz.json', { type: 'application/json' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
    await waitFor('o fluxo da IC-Light Native no editor', `document.querySelectorAll('.react-flow__node-frames').length === ${example.nodes.length} && [...document.querySelectorAll('.react-flow__node-frames')].some(n => /ICLightAppply/.test(n.innerText))`, 20)
    await sleep(800)
    fail(await js('/easy imageRemBg/.test(document.body.innerText)'), 'O editor não disse quais nós faltam no exemplo da IC-Light Native: a nota do cartão ficou velha.')
    await shot('packs-34-luz-editor')
    console.log(`IC-Light Native: ${lighter.nodes.length} nós, os da lista; bibliotecas iguais; foto e fundo mudam a imagem; modelo dela em zero e o modelo sem o nó, iguais ao motor; duas fotos no modelo de uma param com o motivo; o exemplo do autor abre com os ${example.nodes.length} nós e o aviso dos que faltam`)
  }
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')

  // A Sigmoid Offset Scheduler: além do nó, ela põe uma opção na lista de todo KSampler. As duas têm de dar a mesma imagem.
  await openList()
  const curveRow = `document.getElementById('ext-${CURVE}')`
  const listed = () => js(`window.api.catalog().then(c => JSON.stringify(c.KSampler).includes('sigmoid_offset'))`)
  fail(!(await listed()), 'O sigmoid_offset já estava na lista do KSampler antes de instalar a extensão dele.')
  await press(curveRow, 'Instalar')
  await waitFor('aviso', `!!${curveRow}.querySelector('.ext-confirm')`, 5)
  await press(`${curveRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, curveRow)
  await js(`${curveRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-35-curva')
  fail(JSON.stringify(await nodesOf(CURVE)) === JSON.stringify(curver.nodes) && await listed() && pip('freeze') === freezeBefore, `Os nós da Sigmoid Offset Scheduler não são os da lista, ela não entrou na lista do KSampler, ou as bibliotecas mudaram: ${await nodesOf(CURVE)}`)
  {
    const node = (/** @type {string} */ class_type, /** @type {Record<string, unknown>} */ inputs) => ({ class_type, inputs })
    const curve = (/** @type {number} */ steps, square_k = 1, base_c = 0.5) => node('SigmoidOffsetScheduler', { model: ['u', 0], steps, square_k, base_c, start_sigma: 1 })
    const listing = (/** @type {string} */ scheduler) => ({ class_type: 'KSampler', inputs: { ...sampled('u', 5).inputs, steps: 4, scheduler } })
    const byNode = (/** @type {string} */ sigmas) => node('SamplerCustom', { model: ['u', 0], add_noise: true, noise_seed: 5, cfg: 1, positive: ['e', 0], negative: ['e', 0], sampler: ['s', 0], sigmas: [sigmas, 0], latent_image: ['z', 0] })
    const got = await run({
      u: node('UNETLoader', { unet_name: 'prova-sd15.safetensors', weight_dtype: 'default' }), c: node('CLIPLoader', { clip_name: 'prova-l.safetensors', type: 'stable_diffusion', device: 'cpu' }), e: node('CLIPTextEncode', { clip: ['c', 0], text: 'x' }),
      z: node('EmptyLatentImage', { width: 128, height: 128, batch_size: 1 }), s: node('KSamplerSelect', { sampler_name: 'euler' }),
      k4: curve(4), k4late: curve(4, 1, 0.7), k20: curve(20), k20steep: curve(20, 10), knone: curve(20, 0), k20v: see('k20'), k20steepv: see('k20steep'), knonev: see('knone'),
      a: listing('sigmoid_offset'), av: see('a'), b: byNode('k4'), bv: see('b'), l: byNode('k4late'), lv: see('l'), o: listing('simple'), ov: see('o'),
    })
    const of = (/** @type {string} */ k) => String(got.texts?.[`${k}v`]?.[0])
    const count = (/** @type {string} */ k) => of(k).match(/\d+\.\d*(?:e[+-]\d+)?/g)?.length ?? 0
    fail(got.ok && !Object.keys(got.nodeErrors ?? {}).length && ['a', 'b', 'l', 'o'].every(k => of(k).includes('tensor(') && !of(k).includes('nan')), `A Sigmoid Offset Scheduler não rodou: ${JSON.stringify(got).slice(0, 900)}`)
    fail(of('a') === of('b'), 'O sigmoid_offset da lista do KSampler e o do nó deram imagens diferentes.')
    fail(new Set(['a', 'l', 'o'].map(of)).size === 3, 'A curva da Sigmoid Offset Scheduler não mudou a imagem.')
    fail(count('k20') === 21 && count('k20steep') < 21 && count('knone') === 1, `Os passos da Sigmoid Offset Scheduler não são os que o cartão diz: ${[count('k20'), count('k20steep'), count('knone')]}`)
    // No editor: a opção aparece escolhida no KSampler comum.
    const small = { 1: node('UNETLoader', { unet_name: 'prova-sd15.safetensors', weight_dtype: 'default' }), 2: { class_type: 'KSampler', inputs: { model: ['1', 0], seed: 5, steps: 4, cfg: 1, sampler_name: 'euler', scheduler: 'sigmoid_offset', denoise: 1 } }, 3: node('SigmoidOffsetScheduler', { model: ['1', 0], steps: 30, square_k: 1, base_c: 0.5, start_sigma: 1 }) }
    await js('document.querySelectorAll(".top .tabs button")[2].click()')
    await waitFor('editor', '!!document.querySelector(".flow")', 60)
    await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(small))}], 'curva.json', { type: 'application/json' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
    await waitFor('o sigmoid_offset escolhido no KSampler do editor', `document.querySelectorAll('.react-flow__node-frames').length === 3 && [...document.querySelectorAll('.react-flow__node-frames select')].some(s => s.value === 'sigmoid_offset')`, 20)
    await sleep(800)
    await shot('packs-36-curva-editor')
    console.log(`Sigmoid Offset Scheduler: ${curver.nodes.length} nó, o da lista, e a opção no KSampler; bibliotecas iguais; a opção e o nó dão a mesma imagem; a curva muda a imagem; os passos são os que o cartão diz (${count('k20') - 1} de 20, ${count('k20steep') - 1} com a curva íngreme, ${count('knone') - 1} com square_k 0)`)
  }
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')

  // A Cutoff, num leitor de texto cuja primeira camada mistura as palavras (a prova-l deixa cada uma passar sozinha). O que sai tem de ser o
  // pedido inteiro dentro da região e, fora dela, o pedido com a palavra trocada por "+", a marca que a extensão usa.
  await openList()
  const cutoffRow = `document.getElementById('ext-${CUTOFF}')`
  blankModel(path.join(data, 'models', 'text_encoders', 'prova-mix.safetensors'), clipL, 21)
  await press(cutoffRow, 'Instalar')
  await waitFor('aviso', `!!${cutoffRow}.querySelector('.ext-confirm')`, 5)
  await press(`${cutoffRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, cutoffRow)
  await js(`${cutoffRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-37-corte')
  fail(JSON.stringify(await nodesOf(CUTOFF)) === JSON.stringify([...cutter.nodes].sort()) && pip('freeze') === freezeBefore, `Os nós da Cutoff não são os da lista, ou as bibliotecas mudaram: ${await nodesOf(CUTOFF)}`)
  {
    const node = (/** @type {string} */ class_type, /** @type {Record<string, unknown>} */ inputs) => ({ class_type, inputs })
    const said = (/** @type {string} */ text) => node('CLIPTextEncode', { clip: ['c', 0], text })
    const region = (/** @type {string} */ region_text, /** @type {string} */ target_text) => node('BNK_CutoffSetRegions', { clip_regions: ['b', 0], region_text, target_text, weight: 1 })
    const close = (/** @type {string} */ from, mask_token = '') => node('BNK_CutoffRegionsToConditioning', { clip_regions: [from, 0], mask_token, strict_mask: 1, start_from_masked: 1 })
    const base = { c: node('CLIPLoader', { clip_name: 'prova-mix.safetensors', type: 'stable_diffusion', device: 'cpu' }), b: node('BNK_CutoffBasePrompt', { clip: ['c', 0], text: 'a red cat, a blue dog' }) }
    const got = await run({
      ...base, inteiro: said('a red cat, a blue dog'), inteiro0: see('inteiro'), trocado: said('a + cat, a blue dog'), trocado0: see('trocado'), sem: close('b'), sem0: see('sem'),
      r: region('a red cat', 'red'), corte: close('r'), corte0: see('corte'), r1: region('a red cat', 'green'), fora: close('r1'), fora0: see('fora'),
    })
    /** As linhas que a tela mostra: as seis primeiras palavras e as seis últimas, com doze números cada; a região vai até a quarta. @param {string} k */
    const rows = k => (String(got.texts?.[`${k}0`]?.[0]).match(/\[[^[\]]*\.\d*[^[\]]*\]/g) ?? []).slice(0, 12).map(r => (r.match(/-?\d+\.\d*(?:e[+-]\d+)?/g) ?? []).map(Number))
    const same = (/** @type {number[][]} */ a, /** @type {number[][]} */ b) => a.length > 0 && a.length === b.length && a.every((r, i) => r.length === b[i].length && r.every((v, j) => Math.abs(v - b[i][j]) <= 2e-4 * Math.max(1, Math.abs(v))))
    fail(got.ok && !Object.keys(got.nodeErrors ?? {}).length && ['inteiro', 'trocado', 'sem', 'corte', 'fora'].every(k => rows(k).length === 12 && rows(k).every(r => r.length === 12)), `A Cutoff não rodou: ${JSON.stringify(got).slice(0, 900)}`)
    fail(!same(rows('inteiro').slice(4), rows('trocado').slice(4)), 'O leitor em miniatura não mistura as palavras: a prova da Cutoff não prova nada.')
    fail(same(rows('sem'), rows('inteiro')) && same(rows('fora'), rows('inteiro')), 'Sem região, ou com palavra que não está no pedido, a Cutoff não deu o mesmo que o motor.')
    fail(same(rows('corte').slice(0, 4), rows('inteiro').slice(0, 4)) && same(rows('corte').slice(4), rows('trocado').slice(4)), 'A Cutoff não prendeu a cor na região dela.')
    const empty = await run({ ...base, r: region('a red cat', ''), x: close('r'), x0: see('x') })
    const token = await run({ ...base, r: region('a red cat', 'red'), x: close('r', 'x'), x0: see('x') })
    fail(!empty.ok && !token.ok, 'O campo vazio ou o mask_token da Cutoff não param mais: a nota do cartão ficou velha.')
    // No editor, uma das imagens do autor, com o fluxo dentro dela.
    const png = readFileSync(path.join(data, 'custom_nodes', CUTOFF, 'examples', 'ComfyUI_00671_.png')).toString('base64')
    await js('document.querySelectorAll(".top .tabs button")[2].click()')
    await waitFor('editor', '!!document.querySelector(".flow")', 60)
    await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([Uint8Array.from(atob('${png}'), c => c.charCodeAt(0))], 'corte.png', { type: 'image/png' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
    await waitFor('o fluxo da Cutoff no editor', `document.querySelectorAll('.react-flow__node-frames').length === 17 && /Cutoff/.test(document.querySelector('.flow').innerText)`, 20)
    await sleep(800)
    const has = await js('document.querySelectorAll(".react-flow__edge").length')
    fail(has === 22, `O editor perdeu ligações do fluxo da Cutoff: ${has} de 22`)
    await shot('packs-38-corte-editor')
    console.log(`Cutoff: ${cutter.nodes.length} nós, os da lista; bibliotecas iguais; a cor fica na região dela, igual ao pedido montado à mão; sem região, igual ao motor; campo vazio e mask_token param, como o cartão diz; a imagem do autor abre com as ${has} ligações`)
  }
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')

  // A Wan MoE Scheduler: o shift que ela acha, posto no nó do motor, tem de dar os mesmos passos, com a troca de modelo no passo pedido.
  await openList()
  const moeRow = `document.getElementById('ext-${MOE}')`
  await press(moeRow, 'Instalar')
  await waitFor('aviso', `!!${moeRow}.querySelector('.ext-confirm')`, 5)
  await press(`${moeRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, moeRow)
  await js(`${moeRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-39-troca')
  fail(JSON.stringify(await nodesOf(MOE)) === JSON.stringify(shifter.nodes) && pip('freeze') === freezeBefore, `Os nós da Wan MoE Scheduler não são os da lista, ou as bibliotecas mudaram: ${await nodesOf(MOE)}`)
  {
    const node = (/** @type {string} */ class_type, /** @type {Record<string, unknown>} */ inputs) => ({ class_type, inputs })
    const flow = { u: node('UNETLoader', { unet_name: 'prova-krea.safetensors', weight_dtype: 'default' }), m: node('ModelSamplingSD3', { model: ['u', 0], shift: 5 }) }
    const moe = (/** @type {Record<string, unknown>} */ more = {}) => node('WanMoEScheduler', { model: ['m', 0], scheduler: 'simple', steps_high: 4, steps_low: 6, boundary: 0.875, interval: 0.01, denoise: 1, ...more })
    const got = await run({
      ...flow, w: moe(), shift0: see('w'), todos0: see('w', 4), alto0: see('w', 5), baixo0: see('w', 6),
      n: node('ModelSamplingSD3', { model: ['u', 0], shift: ['w', 0] }), s: node('BasicScheduler', { model: ['n', 0], scheduler: 'simple', steps: ['w', 1], denoise: 1 }), motor0: see('s'),
      p: node('SplitSigmas', { sigmas: ['s', 0], step: ['w', 2] }), motorAlto0: see('p', 0), motorBaixo0: see('p', 1),
      velho: node('BasicScheduler', { model: ['m', 0], scheduler: 'simple', steps: 10, denoise: 1 }), velho0: see('velho'),
      d: node('UNETLoader', { unet_name: 'prova-sd15.safetensors', weight_dtype: 'default' }), z: moe({ model: ['d', 0] }), zero0: see('z', 4),
    })
    /** @param {string} k */
    const nums = k => (String(got.texts?.[`${k}0`]?.[0]).match(/\d+\.\d*(?:e[+-]\d+)?/g) ?? []).map(Number)
    fail(got.ok && !Object.keys(got.nodeErrors ?? {}).length && nums('todos').length === 11 && nums('alto').length === 5 && nums('baixo').length === 7, `A Wan MoE Scheduler não rodou: ${JSON.stringify(got).slice(0, 900)}`)
    fail(['todos:motor', 'alto:motorAlto', 'baixo:motorBaixo'].every(p => JSON.stringify(nums(p.split(':')[0])) === JSON.stringify(nums(p.split(':')[1]))) && JSON.stringify(nums('todos')) !== JSON.stringify(nums('velho')), 'O shift da Wan MoE Scheduler não dá no motor os mesmos passos que ela.')
    fail(nums('todos')[4] >= 0.875 && nums('todos')[4] < 0.88 && nums('todos')[5] < 0.875, `A troca de modelo não caiu no passo pedido: ${nums('todos')}`)
    fail(nums('zero').length === 11 && nums('zero').every(v => v === 0), `Com o Stable Diffusion 1.5 os passos não são mais zero, e a nota do cartão ficou velha: ${nums('zero')}`)
    const lost = await run({ ...flow, w: moe({ boundary: 0.999 }), x0: see('w') })
    fail(!lost.ok && /Could not find shift/.test(String(lost.message)), `A fronteira sem resposta não para mais com o erro do cartão: ${JSON.stringify(lost).slice(0, 300)}`)
    // No editor, o fluxo do autor de imagem para vídeo.
    const file = readFileSync(path.join(data, 'custom_nodes', MOE, 'examples', 'ksampler_I2V.json')).toString('base64')
    await js('document.querySelectorAll(".top .tabs button")[2].click()')
    await waitFor('editor', '!!document.querySelector(".flow")', 60)
    await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([Uint8Array.from(atob('${file}'), c => c.charCodeAt(0))], 'troca.json', { type: 'application/json' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
    await waitFor('o fluxo da Wan MoE Scheduler no editor', `/WanMoEScheduler/.test(document.querySelector('.flow').innerText)`, 20)
    await sleep(800)
    const has = await js('[document.querySelectorAll(".react-flow__node-frames").length, document.querySelectorAll(".react-flow__edge").length]')
    fail(String(has) === '18,27', `O editor perdeu nós ou ligações do fluxo da Wan MoE Scheduler: ${has}, e são 18 e 27`)
    await shot('packs-40-troca-editor')
    console.log(`Wan MoE Scheduler: ${shifter.nodes.length} nó, o da lista; bibliotecas iguais; shift ${nums('shift')[0]}, com os mesmos passos no motor e a troca no passo pedido (${nums('todos')[4]}); os limites são os que o cartão diz; o fluxo do autor abre com os ${has[0]} nós e as ${has[1]} ligações`)
  }
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')

  // A Krea 2 Conditioning Control, no leitor em miniatura da Cutoff, como se o que ele escreve fossem 4 camadas: cada uma tem de sair
  // multiplicada pelo peso dela, e nada mais.
  await openList()
  const layerRow = `document.getElementById('ext-${LAYERS}')`
  await press(layerRow, 'Instalar')
  await waitFor('aviso', `!!${layerRow}.querySelector('.ext-confirm')`, 5)
  await press(`${layerRow}.querySelector('.ext-confirm')`, 'Instalar mesmo assim')
  await state('Ligada', 120, layerRow)
  await js(`${layerRow}.scrollIntoView({ block: 'center' })`)
  await sleep(500)
  await shot('packs-41-camadas')
  fail(JSON.stringify(await nodesOf(LAYERS)) === JSON.stringify(layerer.nodes) && pip('freeze') === freezeBefore, `Os nós da Krea 2 Conditioning Control não são os da lista, ou as bibliotecas mudaram: ${await nodesOf(LAYERS)}`)
  {
    const node = (/** @type {string} */ class_type, /** @type {Record<string, unknown>} */ inputs) => ({ class_type, inputs })
    const tuned = (preset = 'custom', per_layer_weights = '2, 1, 1, 3', renormalize = false, multiplier = 1) => node('ConditioningKrea2Rebalance', { conditioning: ['e', 0], preset, per_layer_weights, multiplier, renormalize })
    const got = await run({
      c: node('CLIPLoader', { clip_name: 'prova-mix.safetensors', type: 'stable_diffusion', device: 'cpu' }), e: node('CLIPTextEncode', { clip: ['c', 0], text: 'a red cat, a blue dog' }),
      e0: see('e'), w: tuned(), w0: see('w'), k: tuned('custom', '2, 1, 1, 3', true), k0: see('k'), s: tuned('uniform', '', true), s0: see('s'), m: tuned('uniform', '', true, 2), m0: see('m'),
    })
    /** Seis números do começo de cada palavra, da primeira camada, e seis do fim, da última. @param {string} k */
    const rows = k => (String(got.texts?.[`${k}0`]?.[0]).match(/\[[^[\]]*\.\d*[^[\]]*\]/g) ?? []).slice(0, 12).map(r => (r.match(/-?\d+\.\d*(?:e[+-]\d+)?/g) ?? []).map(Number))
    /** Cada número multiplicado pelo peso da camada dele. @param {string} k @param {number} first @param {number} last */
    const times = (k, first, last) => rows(k).every((r, i) => r.length === 12 && r.every((v, j) => Math.abs(v - rows('e')[i][j] * (j < 6 ? first : last)) <= 1e-3 * Math.max(1, Math.abs(v))))
    fail(got.ok && !Object.keys(got.nodeErrors ?? {}).length && ['e', 'w', 'k', 's', 'm'].every(k => rows(k).length === 12), `A Krea 2 Conditioning Control não rodou: ${JSON.stringify(got).slice(0, 900)}`)
    fail(times('w', 2, 3) && times('s', 1, 1) && times('m', 2, 2), 'A Krea 2 Conditioning Control não deu a cada camada o peso pedido.')
    const kept = rows('k')[1][0] / rows('w')[1][0]
    fail(kept > 0.3 && kept < 0.9 && times('k', 2 * kept, 3 * kept), `O renormalize não mudou só a força do pedido: ${kept}`)
    const bad = await run({ c: node('CLIPLoader', { clip_name: 'prova-mix.safetensors', type: 'stable_diffusion', device: 'cpu' }), e: node('CLIPTextEncode', { clip: ['c', 0], text: 'x' }), w: tuned('custom', 'a, b'), w0: see('w') })
    fail(!bad.ok, 'A Krea 2 Conditioning Control aceitou letras no lugar dos pesos.')
    // No editor: o nó aberto com o preset e os pesos.
    const small = { 1: node('CLIPLoader', { clip_name: 'prova-mix.safetensors', type: 'krea2', device: 'default' }), 2: node('CLIPTextEncode', { clip: ['1', 0], text: 'a red cat, a blue dog' }), 3: { ...tuned('detail', '', true), inputs: { ...tuned('detail', '1, 1', true).inputs, conditioning: ['2', 0] } } }
    await js('document.querySelectorAll(".top .tabs button")[2].click()')
    await waitFor('editor', '!!document.querySelector(".flow")', 60)
    await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(small))}], 'camadas.json', { type: 'application/json' })); document.querySelector('.flow').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })) })()`)
    await waitFor('o preset detail no editor', `document.querySelectorAll('.react-flow__node-frames').length === 3 && [...document.querySelectorAll('.react-flow__node-frames select')].some(s => s.value === 'detail')`, 20)
    await sleep(800)
    await shot('packs-42-camadas-editor')
    console.log(`Krea 2 Conditioning Control: ${layerer.nodes.length} nó, o da lista; bibliotecas iguais; cada camada sai com o peso pedido; pesos iguais, igual ao motor; renormalize muda só a força (${kept.toFixed(2)}); letras no lugar dos pesos param`)
  }
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')

  // Os 8 idiomas na janela mínima: nada cortado nos cartões das vinte e uma.
  await js('document.querySelector(".nav-item:has([data-icon=settings])").click()')
  await app.cdp('Emulation.setDeviceMetricsOverride', { width: 1120, height: 700, deviceScaleFactor: 1, mobile: false })
  for (const to of Object.keys(LANGS)) {
    await page('settings')
    await waitFor('Ajustes', '!!document.querySelector(".field.lang select")', 20)
    await lang(to)
    await openList()
    await sleep(250)
    const cut = await js(`[${row}, ${cropRow}, ${detailRow}, ${inpaintRow}, ${saverRow}, ${logicRow}, ${selectRow}, ${mathRow}, ${easyRow}, ${promptRow}, ${kreaRow}, ${weightRow}, ${ostrisRow}, ${reduxRow}, ${guideRow}, ${styleRow}, ${lightRow}, ${curveRow}, ${cutoffRow}, ${moeRow}, ${layerRow}].flatMap(r => [...r.querySelectorAll('*')]).filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline').map(e => e.className + ': ' + e.innerText.slice(0, 40))`)
    fail(!cut.length && (await js('document.documentElement.scrollWidth <= innerWidth')), `${to}: texto cortado (${cut})`)
    if (to === 'ru' || to === 'ja') await shot(`packs-4-${to}`)
  }
  await page('settings')
  await waitFor('Ajustes', '!!document.querySelector(".field.lang select")', 20)
  await lang('pt-BR')
  await app.cdp('Emulation.clearDeviceMetricsOverride')
  await openList()
  console.log('8 idiomas: nada cortado')

  await press(layerRow, 'Remover')
  await waitFor('aviso de remover', `!!${layerRow}.querySelector('.ext-confirm')`, 5)
  await press(`${layerRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, layerRow)
  fail(!existsSync(path.join(data, 'custom_nodes', LAYERS)) && pip('freeze') === freezeBefore && !(await nodesOf(LAYERS)).length && (await nodesOf(MOE)).length === shifter.nodes.length, 'Remover a Krea 2 Conditioning Control mexeu em mais do que ela.')

  await press(moeRow, 'Remover')
  await waitFor('aviso de remover', `!!${moeRow}.querySelector('.ext-confirm')`, 5)
  await press(`${moeRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, moeRow)
  fail(!existsSync(path.join(data, 'custom_nodes', MOE)) && pip('freeze') === freezeBefore && !(await nodesOf(MOE)).length && (await nodesOf(CUTOFF)).length === cutter.nodes.length, 'Remover a Wan MoE Scheduler mexeu em mais do que ela.')

  await press(cutoffRow, 'Remover')
  await waitFor('aviso de remover', `!!${cutoffRow}.querySelector('.ext-confirm')`, 5)
  await press(`${cutoffRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, cutoffRow)
  fail(!existsSync(path.join(data, 'custom_nodes', CUTOFF)) && pip('freeze') === freezeBefore && !(await nodesOf(CUTOFF)).length && (await nodesOf(CURVE)).length === curver.nodes.length, 'Remover a Cutoff mexeu em mais do que ela.')

  await press(curveRow, 'Remover')
  await waitFor('aviso de remover', `!!${curveRow}.querySelector('.ext-confirm')`, 5)
  await press(`${curveRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, curveRow)
  fail(!existsSync(path.join(data, 'custom_nodes', CURVE)) && pip('freeze') === freezeBefore && !(await nodesOf(CURVE)).length && !(await listed()) && (await nodesOf(LIGHT)).length === lighter.nodes.length, 'Remover a Sigmoid Offset Scheduler mexeu em mais do que ela, ou deixou a opção na lista.')

  await press(lightRow, 'Remover')
  await waitFor('aviso de remover', `!!${lightRow}.querySelector('.ext-confirm')`, 5)
  await press(`${lightRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, lightRow)
  fail(!existsSync(path.join(data, 'custom_nodes', LIGHT)) && pip('freeze') === freezeBefore && !(await nodesOf(LIGHT)).length && (await nodesOf(STYLE)).length === styler.nodes.length, 'Remover a IC-Light Native mexeu em mais do que ela.')

  await press(styleRow, 'Remover')
  await waitFor('aviso de remover', `!!${styleRow}.querySelector('.ext-confirm')`, 5)
  await press(`${styleRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, styleRow)
  fail(!existsSync(path.join(data, 'custom_nodes', STYLE)) && pip('freeze') === freezeBefore && !(await nodesOf(STYLE)).length && (await nodesOf(GUIDE)).length === guide.nodes.length, 'Remover a Krea 2 Style Transfer mexeu em mais do que ela.')

  await press(guideRow, 'Remover')
  await waitFor('aviso de remover', `!!${guideRow}.querySelector('.ext-confirm')`, 5)
  await press(`${guideRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, guideRow)
  fail(!existsSync(path.join(data, 'custom_nodes', GUIDE)) && pip('freeze') === freezeBefore && !(await nodesOf(GUIDE)).length && (await nodesOf(REDUX)).length === redux.nodes.length, 'Remover a Adaptive Guidance mexeu em mais do que ela.')

  await press(reduxRow, 'Remover')
  await waitFor('aviso de remover', `!!${reduxRow}.querySelector('.ext-confirm')`, 5)
  await press(`${reduxRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, reduxRow)
  fail(!existsSync(path.join(data, 'custom_nodes', REDUX)) && pip('freeze') === freezeBefore && !(await nodesOf(REDUX)).length && (await nodesOf(OSTRIS)).length === ostris.nodes.length, 'Remover a Advanced Redux Control mexeu em mais do que ela.')

  await press(ostrisRow, 'Remover')
  await waitFor('aviso de remover', `!!${ostrisRow}.querySelector('.ext-confirm')`, 5)
  await press(`${ostrisRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, ostrisRow)
  fail(!existsSync(path.join(data, 'custom_nodes', OSTRIS)) && pip('freeze') === freezeBefore && !(await nodesOf(OSTRIS)).length && (await nodesOf(WEIGHT)).length === weigher.nodes.length, 'Remover a Krea 2 Ostris Edit mexeu em mais do que ela.')

  await press(weightRow, 'Remover')
  await waitFor('aviso de remover', `!!${weightRow}.querySelector('.ext-confirm')`, 5)
  await press(`${weightRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, weightRow)
  fail(!existsSync(path.join(data, 'custom_nodes', WEIGHT)) && pip('freeze') === freezeBefore && !(await nodesOf(WEIGHT)).length && (await nodesOf(KREA)).length === krea.nodes.length, 'Remover a Advanced CLIP Text Encode mexeu em mais do que ela.')

  await press(kreaRow, 'Remover')
  await waitFor('aviso de remover', `!!${kreaRow}.querySelector('.ext-confirm')`, 5)
  await press(`${kreaRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, kreaRow)
  fail(!existsSync(path.join(data, 'custom_nodes', KREA)) && pip('freeze') === freezeBefore && !(await nodesOf(KREA)).length && (await nodesOf(PROMPT)).length === prompter.nodes.length, 'Remover a Krea 2 Edit mexeu em mais do que ela.')

  await press(promptRow, 'Remover')
  await waitFor('aviso de remover', `!!${promptRow}.querySelector('.ext-confirm')`, 5)
  await press(`${promptRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, promptRow)
  fail(!existsSync(path.join(data, 'custom_nodes', PROMPT)) && pip('freeze') === freezeBefore && !(await nodesOf(PROMPT)).length && (await nodesOf(EASY)).length === easy.nodes.length, 'Remover a Prompt Control mexeu em mais do que ela.')

  await press(easyRow, 'Remover')
  await waitFor('aviso de remover', `!!${easyRow}.querySelector('.ext-confirm')`, 5)
  await press(`${easyRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, easyRow)
  fail(!existsSync(path.join(data, 'custom_nodes', EASY)) && pip('freeze') === freezeBefore && !(await nodesOf(EASY)).length && (await nodesOf(MATH)).length === maths.nodes.length, 'Remover a InpaintEasy mexeu em mais do que ela.')

  await press(mathRow, 'Remover')
  await waitFor('aviso de remover', `!!${mathRow}.querySelector('.ext-confirm')`, 5)
  await press(`${mathRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, mathRow)
  fail(!existsSync(path.join(data, 'custom_nodes', MATH)) && pip('freeze') === freezeBefore && !(await nodesOf(MATH)).length && (await nodesOf(SELECT)).length === selector.nodes.length, 'Remover a ComfyMath mexeu em mais do que ela.')

  await press(selectRow, 'Remover')
  await waitFor('aviso de remover', `!!${selectRow}.querySelector('.ext-confirm')`, 5)
  await press(`${selectRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, selectRow)
  fail(!existsSync(path.join(data, 'custom_nodes', SELECT)) && pip('freeze') === freezeBefore && !(await nodesOf(SELECT)).length && (await nodesOf(LOGIC)).length === logic.nodes.length, 'Remover a Image Selector mexeu em mais do que ela.')

  await press(logicRow, 'Remover')
  await waitFor('aviso de remover', `!!${logicRow}.querySelector('.ext-confirm')`, 5)
  await press(`${logicRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, logicRow)
  fail(!existsSync(path.join(data, 'custom_nodes', LOGIC)) && pip('freeze') === freezeBefore && !(await nodesOf(LOGIC)).length && (await nodesOf(SAVER)).length === saver.nodes.length, 'Remover a Logic mexeu em mais do que ela.')

  await press(saverRow, 'Remover')
  await waitFor('aviso de remover', `!!${saverRow}.querySelector('.ext-confirm')`, 5)
  await press(`${saverRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, saverRow)
  fail(!existsSync(path.join(data, 'custom_nodes', SAVER)) && pip('freeze') === withDetail && !(await nodesOf(SAVER)).length && (await nodesOf(INPAINT)).length === inpaint.nodes.length, 'Remover a Image Saver mexeu em mais do que ela.')

  await press(inpaintRow, 'Remover')
  await waitFor('aviso de remover', `!!${inpaintRow}.querySelector('.ext-confirm')`, 5)
  await press(`${inpaintRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, inpaintRow)
  fail(!existsSync(path.join(data, 'custom_nodes', INPAINT)) && pip('freeze') === withDetail && !(await nodesOf(INPAINT)).length && (await nodesOf(DETAIL)).length === detail.nodes.length, 'Remover a Inpaint Nodes mexeu em mais do que ela.')

  await press(detailRow, 'Remover')
  await waitFor('aviso de remover', `!!${detailRow}.querySelector('.ext-confirm')`, 5)
  await press(`${detailRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 240, detailRow)
  fail(!existsSync(path.join(data, 'custom_nodes', DETAIL)) && pip('freeze') === libs && !(await nodesOf(DETAIL)).length && (await loaded()).length === ext.nodes.length && (await nodesOf(CROP)).length === crop.nodes.length, 'Remover a Detail Daemon mexeu em mais do que ela.')

  await press(cropRow, 'Remover')
  await waitFor('aviso de remover', `!!${cropRow}.querySelector('.ext-confirm')`, 5)
  await press(`${cropRow}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada', 120, cropRow)
  fail(!existsSync(path.join(data, 'custom_nodes', CROP)) && pip('freeze') === libs && !(await nodesOf(CROP)).length && (await loaded()).length === ext.nodes.length, 'Remover a Inpaint Crop and Stitch mexeu em mais do que ela.')

  await press(row, 'Desligar')
  await state('Desligada')
  fail(!(await loaded()).length, 'Desligada, os nós continuam no motor.')
  await press(row, 'Ligar')
  await state('Ligada')
  fail((await loaded()).length === ext.nodes.length, 'Ligada de novo, os nós não voltaram.')

  // Remover volta as bibliotecas à foto: antes, a conta sem mexer em nada tem de dizer que não há o que mudar no Python de verdade.
  const base = path.join(extensions, 'base.txt')
  fail(readFileSync(base, 'utf8') === libs, 'A foto das bibliotecas não é a de antes da extensão.')
  const dry = execFileSync(uv, ['pip', 'sync', '--dry-run', '--python', python, base], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true })
  fail(!/^ [-+~] /m.test(dry), `Remover mudaria o Python do motor: ${dry}`)
  await press(row, 'Remover')
  await waitFor('aviso de remover', `!!${row}.querySelector('.ext-confirm')`, 5)
  await press(`${row}.querySelector('.ext-confirm')`, 'Remover')
  await state('Não instalada')
  fail(!existsSync(path.join(data, 'custom_nodes', ID)) && pip('freeze') === libs && !(await loaded()).length, 'Remover não deixou o motor como antes.')
  fail(realLibs() === before, 'A prova mexeu nas bibliotecas do motor de verdade.')
  console.log('desligar, ligar e remover: ok; bibliotecas iguais\nverify-packs: ok')
} catch (err) {
  await app?.shot('falha-packs').catch(() => {})
  console.error('verify-packs: FALHOU -', /** @type {Error} */ (err).message)
  process.exitCode = 1
} finally {
  app?.close()
  await sleep(1500)
  clean()
}
