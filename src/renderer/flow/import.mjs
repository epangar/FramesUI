// @ts-check
// Abrir fluxos: formato do Frames, fluxo do editor do ComfyUI (.json, com subgrafos) e pedido de API do ComfyUI,
// inclusive embutidos numa imagem .png. Puro e sem Buffer, para rodar no navegador e nos testes.
import { defaultValues, fromPrompt, layout } from './graph.mjs'
import { lookOf } from './look.mjs'
import { onlySends, VALUES, wireEverywhere } from './everywhere.mjs'
import { tr, trn } from '../../i18n.mjs'

/** @typedef {import('./graph.mjs').Catalog} Catalog */
/** @typedef {import('./graph.mjs').FlowNode} FlowNode */
/** @typedef {import('./graph.mjs').FlowEdge} FlowEdge */
/** Grupo: retângulo com nome e cor que junta nós (não vai ao motor). @typedef {{ id: string, title: string, color: string, x: number, y: number, w: number, h: number }} FlowGroup */
/** @typedef {{ nodes: FlowNode[], edges: FlowEdge[], groups: FlowGroup[], warnings: string[], kind: 'frames' | 'comfy' | 'comfy-api' }} Imported */

export const FRAMES_FORMAT = 'frames-flow'

/**
 * Conteúdo do arquivo de fluxo do Frames.
 * @param {string} name @param {FlowNode[]} nodes @param {FlowEdge[]} edges @param {FlowGroup[]} [groups]
 */
export const toFramesFile = (name, nodes, edges, groups = []) => ({ format: FRAMES_FORMAT, version: 1, name, nodes, edges, groups })

/** Grupos que vieram num arquivo: só os de forma válida. @param {unknown} list @returns {FlowGroup[]} */
const cleanGroups = list =>
  (Array.isArray(list) ? list : [])
    .filter(g => g && [g.x, g.y, g.w, g.h].every(n => Number.isFinite(n)))
    .map((g, i) => ({ id: String(g.id ?? `g${i}`), title: String(g.title ?? tr('Group')).replace(/ComfyUI/g, 'FramesUI'), color: /^#[0-9a-f]{3,8}$/i.test(g.color) ? g.color : '#8a8a94', x: g.x, y: g.y, w: g.w, h: g.h }))

/**
 * Textos guardados num PNG (blocos tEXt e iTXt sem compressão), por palavra-chave.
 * @param {Uint8Array} bytes
 * @returns {Record<string, string>}
 */
export function pngText(bytes) {
  /** @type {Record<string, string>} */
  const out = {}
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (bytes.length < 8 || sig.some((b, i) => bytes[i] !== b)) return out
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const latin1 = new TextDecoder('latin1')
  const utf8 = new TextDecoder('utf-8')
  let at = 8
  while (at + 12 <= bytes.length) {
    const size = view.getUint32(at)
    const type = latin1.decode(bytes.subarray(at + 4, at + 8))
    const data = bytes.subarray(at + 8, Math.min(at + 8 + size, bytes.length))
    if (type === 'tEXt' || type === 'iTXt') {
      const zero = data.indexOf(0)
      if (zero > 0) {
        const key = latin1.decode(data.subarray(0, zero))
        if (type === 'tEXt') out[key] = latin1.decode(data.subarray(zero + 1))
        else if (data[zero + 1] === 0) {
          // iTXt: palavra\0, compressão, método, idioma\0, palavra traduzida\0, texto UTF-8
          const lang = data.indexOf(0, zero + 3)
          const trans = lang < 0 ? -1 : data.indexOf(0, lang + 1)
          if (trans > 0) out[key] = utf8.decode(data.subarray(trans + 1))
        }
      }
    }
    if (type === 'IEND') break
    at += 12 + size
  }
  return out
}

/**
 * Lê o JSON de um arquivo de fluxo. Numa imagem, prefere o fluxo do editor e cai no pedido de API.
 * @param {string} name @param {Uint8Array} bytes
 * @returns {unknown}
 */
export function readFlowFile(name, bytes) {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) {
    const text = pngText(bytes)
    const raw = text.workflow ?? text.prompt
    if (!raw) throw new Error(tr('The image "{0}" does not contain a workflow.', name))
    return JSON.parse(raw)
  }
  try {
    return JSON.parse(new TextDecoder('utf-8').decode(bytes).replace(/^﻿/, ''))
  } catch {
    throw new Error(tr('"{0}" is not a valid workflow file.', name))
  }
}

/**
 * @typedef {{ id: string, origin_id: string, origin_slot: number, target_id: string, target_slot: number, type?: string }} Link
 * @typedef {{ id: string, type: string, title?: string, color?: string, flags?: { collapsed?: boolean }, pos?: any, size?: any, mode?: number, inputs?: { name: string, label?: string, localized_name?: string, type?: string, link?: unknown, widget?: unknown }[],
 *   outputs?: { name: string, label?: string, type?: string }[], widgets_values?: unknown, widgets_values_named?: unknown, properties?: any, overrides?: Record<string, unknown> }} UiNode
 */

/** @param {any[] | undefined} links @param {string} prefix @returns {Link[]} */
const normalizeLinks = (links, prefix) =>
  (links ?? []).map(l => {
    const [id, origin_id, origin_slot, target_id, target_slot, type] = Array.isArray(l) ? l : [l.id, l.origin_id, l.origin_slot, l.target_id, l.target_slot, l.type]
    return {
      id: `${prefix}${id}`,
      // -10 e -20 são a entrada e a saída de um subgrafo.
      origin_id: origin_id === -10 ? 'IN' : `${prefix}${origin_id}`,
      origin_slot: Number(origin_slot),
      target_id: target_id === -20 ? 'OUT' : `${prefix}${target_id}`,
      target_slot: Number(target_slot),
      type,
    }
  })

/**
 * Abre os subgrafos em nós normais, recursivamente.
 * @param {any} graph @param {Map<string, any>} subgraphs @param {string} prefix @param {string[]} warnings @param {Catalog} catalog @param {number} depth
 * @returns {{ nodes: UiNode[], links: Link[] }}
 */
function flatten(graph, subgraphs, prefix, warnings, catalog, depth = 0) {
  // Cada transmissão só alcança o subgrafo em que está.
  let { nodes, links } = wireEverywhere(graph, (graph.nodes ?? []).map((/** @type {any} */ n) => ({ ...n, id: `${prefix}${n.id}` })), normalizeLinks(graph.links, prefix), prefix, catalog)
  for (const host of [...nodes]) {
    const def = subgraphs.get(host.type)
    if (!def) continue
    if (depth > 8) {
      warnings.push(tr('Subgraphs nested too deep were ignored.'))
      continue
    }
    const inner = flatten(def, subgraphs, `${host.id}:`, warnings, catalog, depth + 1)
    // Campos promovidos para o nó do subgrafo: o valor de fora vence o de dentro.
    const proxy = host.properties?.proxyWidgets
    if (Array.isArray(proxy) && Array.isArray(host.widgets_values) && host.widgets_values.length === proxy.length) {
      proxy.forEach(([innerId, name], i) => {
        const target = inner.nodes.find(n => n.id === `${host.id}:${innerId}`)
        if (target) target.overrides = { ...target.overrides, [name]: /** @type {unknown[]} */ (host.widgets_values)[i] }
      })
    }
    const into = links.filter(l => l.target_id === host.id)
    const from = links.filter(l => l.origin_id === host.id)
    /** @type {Link[]} */
    const added = []
    // O nó do subgrafo pode mostrar só parte das entradas do subgrafo: o casamento é pelo nome, não pela posição.
    /** @param {any[]} list @param {any[] | undefined} shown @param {number} k */
    const slotOf = (list, shown, k) => {
      const name = list?.[k]?.name
      const at = (shown ?? []).findIndex(s => s.name === name)
      if (at >= 0) return at
      // Pela posição só quando o nó mostra todas as entradas; uma entrada escondida não tem ligação de fora.
      return !shown || shown.length === (list ?? []).length ? k : -1
    }
    // Quem alimenta, de fora, a entrada k do subgrafo.
    const outer = (/** @type {number} */ k) => into.find(l => l.target_slot === slotOf(def.inputs, host.inputs, k))
    for (const l of inner.links) {
      if (l.origin_id === 'IN' && l.target_id !== 'OUT') {
        const src = outer(l.origin_slot)
        if (src) added.push({ ...l, id: `${l.id}<`, origin_id: src.origin_id, origin_slot: src.origin_slot })
      }
    }
    for (const l of from) {
      // Saída do nó (pela posição mostrada) -> saída do subgrafo com o mesmo nome.
      const name = host.outputs?.[l.origin_slot]?.name
      const k = (def.outputs ?? []).findIndex((/** @type {any} */ o) => o.name === name)
      const src = inner.links.find(i => i.target_id === 'OUT' && i.target_slot === (k >= 0 ? k : l.origin_slot))
      if (!src) continue
      const origin = src.origin_id === 'IN' ? outer(src.origin_slot) : { origin_id: src.origin_id, origin_slot: src.origin_slot }
      if (origin) added.push({ ...l, id: `${l.id}>`, origin_id: origin.origin_id, origin_slot: origin.origin_slot })
    }
    links = [...links.filter(l => l.target_id !== host.id && l.origin_id !== host.id), ...inner.links.filter(l => l.origin_id !== 'IN' && l.target_id !== 'OUT'), ...added]
    nodes = [...nodes.filter(n => n !== host), ...inner.nodes]
  }
  return { nodes, links }
}

/** Botões da rgthree que só existem na tela: ligam e desligam outros nós, e o estado já está salvo em cada um deles. */
const CONTROLS = /^(Fast (Groups )?(Muter|Bypasser)|Fast Actions Button|Mute \/ Bypass (Relay|Repeater)|Random Unmuter|Node Collector|Bookmark|Label) \(rgthree\)$/

/**
 * O Power Lora Loader da rgthree vira os carregadores de LoRA do motor, em fila: a LoRA desligada fica pulada. Como lá, sem CLIP
 * ligado só o modelo muda, sem modelo ligado nenhuma entra, e o nome do arquivo vale também sem a pasta.
 * @param {UiNode} node @param {Link[]} links @param {Catalog} catalog @returns {{ nodes: UiNode[], links: Link[] }}
 */
function powerLoras(node, links, catalog) {
  /** @param {string} name */
  const into = name => links.find(l => l.target_id === node.id && node.inputs?.[l.target_slot]?.name === name)
  const model = into('model')
  const clip = into('clip')
  const rest = links.filter(l => l.target_id !== node.id && l.origin_id !== node.id)
  const outs = links.filter(l => l.origin_id === node.id)
  const type = clip ? 'LoraLoader' : 'LoraLoaderModelOnly'
  const files = catalog[type]?.inputs.find(i => i.name === 'lora_name')?.widget?.options ?? []
  const bare = (/** @type {string} */ f) => (f.split(/[\\/]/).pop() ?? f).replace(/\.[^.]+$/, '')
  const rows = Object.values(node.widgets_values ?? {})
    .filter(v => v && typeof v === 'object' && 'lora' in v)
    .map((v, k) => /** @type {any} */ ({ ...v, .../** @type {any} */ (node.overrides?.[`lora_${k + 1}`]) }))
    .filter(v => typeof v.lora === 'string' && v.lora && v.lora !== 'None')
  const nodes = !model ? [] : rows.map((v, k) => {
    const file = files.includes(v.lora) ? v.lora : files.find(f => bare(f) === bare(v.lora)) ?? v.lora
    const strength = Number(v.strength ?? 1)
    return /** @type {UiNode} */ ({
      id: k ? `${node.id}~${k + 1}` : node.id,
      type,
      title: bare(v.lora),
      color: node.color,
      // Recolhidas, uma debaixo da outra: cabem no lugar do nó de antes.
      flags: { collapsed: rows.length > 1 },
      pos: [Number(node.pos?.[0]) || 0, (Number(node.pos?.[1]) || 0) + k * 48],
      mode: node.mode === 2 || node.mode === 4 ? node.mode : v.on ? 0 : 4,
      inputs: [{ name: 'model' }, { name: 'clip' }],
      widgets_values: [file, strength, ...(clip ? [Number(v.strengthTwo ?? strength)] : [])],
    })
  })
  const last = nodes[nodes.length - 1]?.id
  const source = [model, clip]
  return {
    nodes,
    links: [
      ...rest,
      ...nodes.flatMap((n, k) => source.flatMap((src, slot) => (src ? [k ? { ...src, id: `${src.id}~${k + 1}`, origin_id: nodes[k - 1].id, origin_slot: slot, target_id: n.id, target_slot: slot } : { ...src, target_id: n.id, target_slot: slot }] : []))),
      // Sem nenhuma LoRA para aplicar, o que entra passa direto.
      ...outs.flatMap(o => { const src = source[o.origin_slot]; return !src ? [] : [last ? { ...o, origin_id: last } : { ...o, origin_id: src.origin_id, origin_slot: src.origin_slot }] }),
    ],
  }
}

/** Os números da mxToolkit: a ordem em que o arquivo guarda os campos e, por saída, o inteiro, o decimal e a chave que diz qual vale. */
const MX = /** @type {Record<string, { fields: string[], outs: string[][] }>} */ ({
  mxSeed: { fields: ['X'], outs: [['X']] },
  mxSlider: { fields: ['Xi', 'Xf', 'isfloatX'], outs: [['Xi', 'Xf', 'isfloatX']] },
  mxSlider2D: { fields: ['Xi', 'Xf', 'Yi', 'Yf', 'isfloatX', 'isfloatY'], outs: [['Xi', 'Xf', 'isfloatX'], ['Yi', 'Yf', 'isfloatY']] },
})

/**
 * Seed e sliders da mxToolkit viram números do motor, um para cada saída. A seed dela só muda no clique: fica fixa.
 * @param {UiNode} node @param {Link[]} links @returns {{ nodes: UiNode[], links: Link[] }}
 */
function mxNumbers(node, links) {
  const { fields, outs } = MX[node.type]
  const read = (/** @type {string} */ f) => Number(node.overrides?.[f] ?? /** @type {any} */ (node.widgets_values)?.[fields.indexOf(f)]) || 0
  const used = outs.map(([int, float, isFloat]) => (isFloat && read(isFloat) > 0 ? float : int))
  const title = node.title && node.title !== node.type ? node.title : node.type === 'mxSeed' ? 'Seed' : ''
  const nodes = used.map((field, k) => {
    const float = field === outs[k][1]
    return /** @type {UiNode} */ ({
      ...node,
      id: k ? `${node.id}~${k + 1}` : node.id,
      type: float ? 'PrimitiveFloat' : 'PrimitiveInt',
      title: outs.length < 2 ? title || undefined : title ? `${title} (${'XY'[k]})` : 'XY'[k],
      pos: [Number(node.pos?.[0]) || 0, (Number(node.pos?.[1]) || 0) + k * 150],
      inputs: [{ name: 'value' }],
      overrides: undefined,
      widgets_values: float ? [read(field)] : [read(field), 'fixed'],
    })
  })
  return {
    nodes,
    links: links.flatMap(l => {
      if (l.origin_id === node.id) return nodes[l.origin_slot] ? [{ ...l, origin_id: nodes[l.origin_slot].id, origin_slot: 0 }] : []
      if (l.target_id !== node.id) return [l]
      const k = used.indexOf(node.inputs?.[l.target_slot]?.name ?? '')
      return k < 0 ? [] : [{ ...l, target_id: nodes[k].id, target_slot: 0 }]
    }),
  }
}

/**
 * Remove o que o editor do Frames não tem como nó, refazendo as ligações em volta. Notas, reroutes e nós pulados ou
 * silenciados ficam como estão (o editor mostra; `runnable` resolve ao rodar).
 * @param {UiNode[]} nodes @param {Link[]} links @param {Catalog} catalog @param {string[]} warnings
 */
function simplify(nodes, links, catalog, warnings) {
  let notes = 0
  let controls = 0
  let stops = 0
  // Os PrimitiveNode primeiro: o valor deles precisa estar no nó de destino antes de ele virar outro.
  // O Combo Clone da Use Everywhere é a mesma coisa para um campo de lista.
  const spreads = (/** @type {UiNode} */ n) => n.type === 'PrimitiveNode' || (n.type === 'Combo Clone' && !links.some(l => l.target_id === n.id))
  for (const node of [...nodes].sort((a, b) => Number(spreads(b)) - Number(spreads(a)))) {
    const drop = () => {
      nodes = nodes.filter(n => n !== node)
      links = links.filter(l => l.origin_id !== node.id && l.target_id !== node.id)
    }
    const outs = links.filter(l => l.origin_id === node.id)
    if (spreads(node)) {
      // Valor que o editor do ComfyUI espalha em campos de outros nós.
      const value = Array.isArray(node.widgets_values) ? node.widgets_values[0] : undefined
      for (const o of outs) {
        const target = nodes.find(n => n.id === o.target_id)
        const name = target?.inputs?.[o.target_slot]?.name
        if (target && name) target.overrides = { ...target.overrides, [name]: value }
      }
      drop()
    } else if (!(node.type in catalog) && /Note$/.test(node.type)) {
      notes++
      drop()
    } else if (node.type === 'Reroute (rgthree)' || node.type === 'mxReroute') {
      node.type = 'Reroute'
    } else if (node.type === 'mxStop') {
      // Lá ele para a execução até a pessoa mandar continuar; pulado, só passa.
      if (node.mode !== 4) stops++
      node.type = 'Reroute'
    } else if (Object.hasOwn(MX, node.type) && 'PrimitiveInt' in catalog && 'PrimitiveFloat' in catalog) {
      const made = mxNumbers(node, links)
      nodes = nodes.flatMap(n => (n === node ? made.nodes : [n]))
      links = made.links
    } else if (Object.hasOwn(VALUES, node.type) && VALUES[node.type].type in catalog) {
      const { type, field, title } = VALUES[node.type]
      if (!node.title || node.title === node.type) node.title = title
      const { [field]: value, ...overrides } = node.overrides ?? {}
      Object.assign(node, { type, overrides: value === undefined ? overrides : { ...overrides, value }, inputs: node.inputs?.map(i => (i.name === field ? { ...i, name: 'value' } : i)) })
    } else if (node.type === 'Seed (rgthree)' && 'PrimitiveInt' in catalog) {
      // -1 é "sorteie a cada execução"; -2 e -3 (somar e tirar 1 da última) também mudam a cada vez, e a última não vem no arquivo.
      const seed = Number(node.overrides?.seed ?? /** @type {any} */ (node.widgets_values)?.[0] ?? 0) || 0
      const draw = seed < 0 && seed >= -3
      const { seed: _, ...overrides } = node.overrides ?? {}
      Object.assign(node, { type: 'PrimitiveInt', overrides, widgets_values: [draw ? 0 : seed, draw ? 'randomize' : 'fixed'], inputs: node.inputs?.map(i => (i.name === 'seed' ? { ...i, name: 'value' } : i)) })
      if (!node.title || node.title === 'Seed (rgthree)') node.title = 'Seed'
    } else if (node.type === 'Power Lora Loader (rgthree)' && 'LoraLoader' in catalog) {
      const made = powerLoras(node, links, catalog)
      nodes = nodes.flatMap(n => (n === node ? made.nodes : [n]))
      links = made.links
    } else if (CONTROLS.test(node.type)) {
      controls++
      drop()
    }
  }
  if (controls) warnings.push(trn(controls, '{0} control that skips or mutes other nodes was left out; those nodes stay as they were saved.', '{0} controls that skip or mute other nodes were left out; those nodes stay as they were saved.'))
  if (stops) warnings.push(trn(stops, '{0} pause was left out; the workflow runs to the end without stopping there.', '{0} pauses were left out; the workflow runs to the end without stopping there.'))
  if (notes) warnings.push(trn(notes, '{0} note was left out.', '{0} notes were left out.'))
  return { nodes, links }
}

const CONTROL = 'control_after_generate'
const CONTROL_WORDS = ['fixed', 'increment', 'decrement', 'randomize']

/**
 * De que campo é cada valor de widgets_values, quando o arquivo diz: a lista só tem a ordem, e a extensão pode ter mudado os campos desde
 * que o fluxo foi salvo. Do arquivo com nomes sai só a ordem: ferramenta que troca um valor costuma trocar só o da lista.
 * @param {UiNode} n @returns {string[] | undefined}
 */
function namesOf({ widgets_values: wv, widgets_values_named: named, inputs }) {
  if (!Array.isArray(wv)) return
  const keys = named && typeof named === 'object' ? Object.keys(named) : []
  if (keys.length && keys.length === wv.length) return keys
  // Sem os nomes, as entradas do nó, que nos arquivos de antes disso já listam todos os campos. Só quando a conta fecha: nos mais antigos
  // aparecem só alguns, e a lista fora de ordem (o campo revelado antes do combo dele) não serve.
  const fields = (inputs ?? []).filter(i => i.widget).map(i => i.name)
  let extra = wv.length - fields.length
  /** @type {string[]} */
  const names = []
  for (const f of fields) {
    if (fields.indexOf(f.slice(0, f.lastIndexOf('.'))) > fields.indexOf(f)) return
    names.push(f)
    if (extra > 0 && /(^|[._])seed$/.test(f) && CONTROL_WORDS.includes(wv[names.length])) {
      names.push(CONTROL)
      extra--
    }
  }
  return fields.length && !extra ? names : undefined
}

/** Todos os campos que um nó pode ter, com os de cada opção. @param {import('./graph.mjs').InputDef[]} inputs @returns {string[]} */
const fieldNames = inputs => inputs.flatMap(i => [i.name, ...Object.values(i.dynamic ?? {}).flatMap(fieldNames)])

/**
 * Os campos de um nó a partir do que o ComfyUI guarda (widgets_values), e as seeds que ele sorteia a cada execução.
 * @param {import('./graph.mjs').NodeDef} def @param {unknown} wv @param {string[]} [names] de quem é cada valor (`namesOf`)
 * @returns {{ values: Record<string, unknown>, random: string[] }}
 */
function readWidgets(def, wv, names) {
  const values = defaultValues(def)
  /** @type {string[]} */
  const random = []
  if (Array.isArray(wv)) {
    // Na ordem dos campos, entrando nos campos revelados por cada combo dinâmico logo depois dele.
    // Depois de uma seed vem o "controle após gerar" ("randomize"), que não vai ao motor.
    // Com os nomes, cada campo pega o valor dele. O que não está no arquivo pega o da vez se ninguém mais é dono (campo que mudou de nome);
    // senão é campo novo, e fica no padrão.
    const known = names && new Set(fieldNames(def.inputs))
    const taken = (/** @type {number} */ k) => !!names && (known?.has(names[k]) || names[k].includes(CONTROL))
    // Fluxo salvo sem esse valor depois da seed (pelo FramesUI de antes ou por outra ferramenta): o que vem ali já é do campo seguinte.
    // No começo do ComfyUI ele era sim ou não: vale quando o campo seguinte não é desse tipo.
    const control = (/** @type {number} */ k, /** @type {import('./graph.mjs').InputDef | undefined} */ next) =>
      !(names && known?.has(names[k])) && (CONTROL_WORDS.includes(wv[k]) || (typeof wv[k] === 'boolean' && next?.widget?.kind !== 'bool'))
    let i = 0
    /** @param {import('./graph.mjs').InputDef[]} list */
    const walk = list => {
      for (const [n, input] of list.entries()) {
        const at = names?.indexOf(input.name) ?? -1
        if (input.widget && (at >= 0 || (i < wv.length && !taken(i)))) {
          if (at >= 0) i = at
          values[input.name] = wv[i++]
          if (input.widget.control && control(i, list.slice(n + 1).find(f => f.widget)) && wv[i++] === 'randomize') random.push(input.name)
        }
        if (input.dynamic) walk(input.dynamic[String(values[input.name] ?? input.widget?.default)] ?? [])
      }
    }
    walk(def.inputs)
  } else if (wv && typeof wv === 'object') Object.assign(values, wv)
  return { values, random }
}

/** @param {Record<string, unknown>} values */
function cleanPrefix(values) {
  // Sem subpasta nem o nome do motor nos arquivos gerados ("video/ComfyUI"): a tela e o histórico leem direto da pasta de
  // saída. Prompts e nomes de modelo ficam como estão.
  if (typeof values.filename_prefix === 'string') values.filename_prefix = (values.filename_prefix.split(/[\\/]/).pop() || 'Frames').replace(/ComfyUI/g, 'Frames')
  return values
}

/**
 * O nó que faltava quando o fluxo foi aberto e que o motor agora tem (a extensão foi instalada): os valores guardados do arquivo
 * entram nos campos. @param {FlowNode} n @param {Catalog} catalog @returns {FlowNode}
 */
export function revive(n, catalog) {
  const def = catalog[n.type]
  if (!def || !n.io) return n
  const { io, ...rest } = n
  const { values, random } = readWidgets(def, io.widgets, io.names)
  return { ...rest, values: cleanPrefix({ ...values, ...n.values }), ...(random.length ? { random } : {}) }
}

/** O subgrafo de onde um nó veio (`flatten` põe o caminho dele no id: "12:7"), ou vazio. @param {string} id */
const scopeOf = id => id.slice(0, id.lastIndexOf(':') + 1)

/**
 * Acerta os Set e Get de um fluxo aberto. O nome de um Set só é único dentro do subgrafo dele, e aqui tudo fica num plano só: o repetido ganha
 * um número, e cada Get segue o Set que lia (o do próprio subgrafo, senão o do mais perto entre os de fora). A entrada do Set se chama
 * `value`; num arquivo de antes de o editor ter o Set, ela tinha o nome do tipo.
 * @param {FlowNode[]} nodes @param {FlowEdge[]} edges @returns {{ nodes: FlowNode[], edges: FlowEdge[] }}
 */
export function settleNames(nodes, edges) {
  const sets = nodes.filter(n => n.type === 'SetNode')
  if (!sets.length) return { nodes, edges }
  const used = new Set(sets.map(n => n.values.name))
  const seen = new Set()
  /** @type {Map<string, unknown>} */
  const names = new Map()
  for (const { id, values } of sets) {
    let name = values.name
    if (name && seen.has(name)) for (let k = 2; used.has(name); k++) name = `${values.name} ${k}`
    seen.add(name)
    used.add(name)
    names.set(id, name)
  }
  for (const g of nodes.filter(n => n.type === 'GetNode' && n.values.name)) {
    const near = (/** @type {FlowNode} */ n) => (g.id.startsWith(scopeOf(n.id)) ? scopeOf(n.id).length : -1)
    const set = sets.filter(n => n.values.name === g.values.name).sort((a, b) => near(b) - near(a))[0]
    if (set) names.set(g.id, names.get(set.id))
  }
  return {
    nodes: nodes.map(n => (names.has(n.id) && names.get(n.id) !== n.values.name ? { ...n, values: { ...n.values, name: names.get(n.id) } } : n)),
    edges: edges.map(e => (e.targetHandle !== 'i:value' && names.has(e.target) ? { ...e, targetHandle: 'i:value' } : e)),
  }
}

/**
 * Converte um fluxo do editor do ComfyUI (o .json que ele salva) no grafo do Frames.
 * @param {any} workflow @param {Catalog} catalog
 * @returns {Imported}
 */
export function fromWorkflow(workflow, catalog) {
  /** @type {string[]} */
  const warnings = []
  const subgraphs = new Map((workflow.definitions?.subgraphs ?? []).map((/** @type {any} */ s) => [s.id, s]))
  const flat = flatten(workflow, subgraphs, '', warnings, catalog)
  const { nodes: ui, links } = simplify(flat.nodes, flat.links, catalog, warnings)

  const missing = new Set()
  /** @type {FlowNode[]} */
  const nodes = ui.map(n => {
    const def = catalog[n.type]
    if (!def) missing.add(n.type)
    const names = namesOf(n)
    const { values, random } = def ? readWidgets(def, n.widgets_values, names) : { values: {}, random: [] }
    Object.assign(values, n.overrides)
    cleanPrefix(values)
    const pos = Array.isArray(n.pos) ? n.pos : n.pos ? [n.pos[0], n.pos[1]] : [0, 0]
    // O nome só quando a pessoa trocou: o padrão aparece traduzido.
    const plain = n.type === 'Reroute' || (!!def?.virtual && !def.outputs.length)
    const named = typeof n.title === 'string' && n.title !== n.type && n.title !== def?.title && !plain ? n.title.replace(/ComfyUI/g, 'FramesUI') : undefined
    const look = lookOf({ title: named, color: n.color, collapsed: !!n.flags?.collapsed && !plain, random })
    // Lá também: Set pulado ou silenciado e Get pulado entregam o valor do mesmo jeito.
    const mode = (n.mode === 2 && n.type !== 'SetNode') || (n.mode === 4 && n.type !== 'SetNode' && n.type !== 'GetNode') ? { mode: n.mode } : {}
    // Nó que o motor não tem: guarda o que o arquivo diz dele (`io` em graph.mjs).
    const ins = (n.inputs ?? []).filter(i => i.name)
    const io = def ? {} : { io: { inputs: Object.fromEntries(ins.map(i => [i.name, String(i.type ?? '*')])), outputs: (n.outputs ?? []).map(o => String(o.type ?? '*')), fields: ins.filter(i => i.widget).map(i => i.name), widgets: n.widgets_values, ...(names ? { names } : {}), properties: n.properties } }
    return { id: String(n.id), type: n.type, position: { x: Number(pos[0]) || 0, y: Number(pos[1]) || 0 }, values, ...mode, ...io, ...look }
  })

  const byId = new Map(ui.map(n => [n.id, n]))
  /** @type {FlowEdge[]} */
  const edges = []
  let lost = 0
  for (const l of links) {
    // A entrada do reroute não tem nome no ComfyUI, e a do Set tem o nome do tipo.
    const target = byId.get(l.target_id)
    const name = target?.type === 'Reroute' ? 'in' : target?.type === 'SetNode' ? 'value' : target?.inputs?.[l.target_slot]?.name
    if (!name || !byId.has(l.origin_id)) {
      lost++
      continue
    }
    edges.push({ id: `${l.origin_id}:${l.origin_slot}-${l.target_id}:${name}`, source: l.origin_id, sourceHandle: `o${l.origin_slot}`, target: l.target_id, targetHandle: `i:${name}` })
  }
  if (lost) warnings.push(trn(lost, '{0} connection could not be restored.', '{0} connections could not be restored.'))
  if (missing.size) warnings.push(tr('The installed engine does not have: {0}.', [...missing].join(', ')))

  // Subgrafo aberto traz posições de outro plano: reorganiza tudo para não sobrepor (e aí os grupos não batem mais).
  const named = settleNames(nodes, edges)
  const placed = subgraphs.size ? layout(named.nodes, named.edges, catalog) : named.nodes
  /** @type {any[]} */
  const comfyGroups = subgraphs.size ? [] : workflow.groups ?? []
  const groups = cleanGroups(
    comfyGroups.map(g => {
      const [x, y, w, h] = Array.isArray(g?.bounding) ? g.bounding.map(Number) : []
      return { id: `g${g?.id ?? ''}`, title: g?.title, color: g?.color, x, y, w, h }
    }),
  ).map((g, i) => ({ ...g, id: `g${i}` }))
  return { nodes: placed, edges: named.edges, groups, warnings, kind: 'comfy' }
}

/** O pedido de API sem a Use Everywhere: nele as ligações já estão prontas. @param {Record<string, any>} prompt @param {Catalog} catalog */
const withoutEverywhere = (prompt, catalog) =>
  Object.fromEntries(
    Object.entries(prompt).flatMap(([id, n]) => {
      if (onlySends(n.class_type)) return []
      const to = Object.hasOwn(VALUES, n.class_type) ? VALUES[n.class_type] : undefined
      return [[id, to && to.type in catalog ? { ...n, class_type: to.type, inputs: { value: n.inputs?.[to.field] } } : n]]
    }),
  )

/**
 * Reconhece o formato e monta o grafo do editor.
 * @param {unknown} json @param {Catalog} catalog
 * @returns {Imported}
 */
export function importFlow(json, catalog) {
  const data = /** @type {any} */ (json)
  if (data?.format === FRAMES_FORMAT && Array.isArray(data.nodes) && Array.isArray(data.edges)) {
    const missing = [...new Set(data.nodes.map((/** @type {FlowNode} */ n) => n.type).filter((/** @type {string} */ t) => !(t in catalog)))]
    const nodes = data.nodes.map((/** @type {any} */ { title, color, collapsed, random, ...n }) => revive({ ...n, ...lookOf({ title, color, collapsed, random }) }, catalog))
    return { ...settleNames(nodes, data.edges), groups: cleanGroups(data.groups), warnings: missing.length ? [tr('The installed engine does not have: {0}.', missing.join(', '))] : [], kind: 'frames' }
  }
  if (Array.isArray(data?.nodes)) return fromWorkflow(data, catalog)
  const values = data && typeof data === 'object' ? Object.values(data) : []
  if (values.length && values.every(v => v && typeof v === 'object' && typeof v.class_type === 'string')) {
    const { nodes, edges } = fromPrompt(withoutEverywhere(data, catalog), catalog)
    const missing = [...new Set(nodes.map(n => n.type).filter(t => !(t in catalog)))]
    return { nodes, edges, groups: [], warnings: missing.length ? [tr('The installed engine does not have: {0}.', missing.join(', '))] : [], kind: 'comfy-api' }
  }
  throw new Error(tr('This file is not a workflow that FramesUI recognizes.'))
}
