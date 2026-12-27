// @ts-check
// Fazer um subgrafo dos nós escolhidos e desfazer um: o fluxo que roda continua o mesmo nos dois. Puro, para rodar nos testes.
import { isPass, nodeHeight, SWITCH } from './graph.mjs'
import { endsOf, settleNames } from './import.mjs'
import { IN, isEnd, OUT, unfold } from './subgraph.mjs'

/** @typedef {import('./graph.mjs').FlowEdge} FlowEdge */
/** @typedef {import('./subgraph.mjs').Graph} Graph */
/** @typedef {import('./subgraph.mjs').Sub} Sub */
/** @typedef {import('./subgraph.mjs').Port} Port */

/** A largura de um nó na tela. */
const WIDTH = 300
const slot = (/** @type {string} */ handle) => Number(handle.slice(1))

/** A porta desta origem na lista; cada saída de fora (ou de dentro) vira uma porta só, mesmo indo a vários lugares. @param {Port[]} ports @param {Map<string, number>} at */
const portOf = (ports, at) => (/** @type {FlowEdge} */ e, /** @type {string} */ type, /** @type {string} */ want) => {
  const from = `${e.source} ${e.sourceHandle}`
  const known = at.get(from)
  if (known !== undefined) return known
  let name = want
  for (let k = 1; ports.some(p => p.name === name); k++) name = `${want}_${k}`
  at.set(from, ports.length)
  return ports.push({ name, type }) - 1
}

/**
 * Dobra os nós escolhidos num subgrafo novo, no lugar deles. As ligações que cruzavam a seleção viram as portas dele.
 * @param {Graph} plane @param {Set<string>} picked ids dos nós e grupos @param {import('./graph.mjs').Catalog} catalog
 * @param {(e: FlowEdge) => string} typeOf o tipo do que passa numa ligação @param {{ id: string, name: string, host: string }} as
 * @returns {{ plane: Graph, sub: Sub }}
 */
export function makeSub(plane, picked, catalog, typeOf, as) {
  const inside = (/** @type {string} */ id) => picked.has(id) && !isEnd(id)
  const nodes = plane.nodes.filter(n => inside(n.id))
  const groups = plane.groups.filter(g => picked.has(g.id))
  const typeAt = new Map(plane.nodes.map(n => [n.id, n.type]))
  /** @type {Port[]} */
  const inputs = []
  /** @type {Port[]} */
  const outputs = []
  const [into, out] = [portOf(inputs, new Map()), portOf(outputs, new Map())]
  /** @type {FlowEdge[]} */
  const inner = []
  /** @type {Map<string, FlowEdge>} */
  const outer = new Map()
  const add = (/** @type {Omit<FlowEdge, 'id'>} */ e) => {
    const id = `${e.source}:${slot(e.sourceHandle)}-${e.target}:${e.targetHandle.slice(2)}`
    outer.set(id, { ...e, id })
  }
  for (const e of plane.edges) {
    const [from, to] = [inside(e.source), inside(e.target)]
    if (from === to) from ? inner.push(e) : outer.set(e.id, e)
    else {
      const type = typeOf(e) || '*'
      const plain = type === '*' ? 'value' : type
      const kind = typeAt.get(from ? e.source : e.target) ?? ''
      if (to) {
        // Reroute, Set e Primeiro disponível não dizem o que entra neles: o nome é o do tipo.
        const k = into(e, type, isPass(kind) || kind === SWITCH ? plain.toLowerCase() : e.targetHandle.slice(2))
        inner.push({ ...e, id: `${IN}:${k}-${e.target}:${e.targetHandle.slice(2)}`, source: IN, sourceHandle: `o${k}` })
        add({ source: e.source, sourceHandle: e.sourceHandle, target: as.host, targetHandle: `i:${inputs[k].name}` })
      } else {
        const name = catalog[kind]?.outputs[slot(e.sourceHandle)]?.name
        const k = out(e, type, name && name !== '*' ? name : plain)
        const id = `${e.source}:${slot(e.sourceHandle)}-${OUT}:${outputs[k].name}`
        if (!inner.some(i => i.id === id)) inner.push({ ...e, id, target: OUT, targetHandle: `i:${outputs[k].name}` })
        add({ source: as.host, sourceHandle: `o${k}`, target: e.target, targetHandle: e.targetHandle })
      }
    }
  }
  return {
    sub: { id: as.id, name: as.name, inputs, outputs, nodes: [...endsOf({}, nodes), ...nodes], edges: inner, groups },
    plane: {
      nodes: [...plane.nodes.filter(n => !inside(n.id)), { id: as.host, type: as.id, position: cornerOf(nodes, groups), values: {} }],
      edges: [...outer.values()],
      groups: plane.groups.filter(g => !picked.has(g.id)),
    },
  }
}

/** O canto de cima à esquerda. @param {Graph['nodes']} nodes @param {Graph['groups']} groups */
const cornerOf = (nodes, groups) => ({ x: Math.min(...nodes.map(n => n.position.x), ...groups.map(g => g.x)), y: Math.min(...nodes.map(n => n.position.y), ...groups.map(g => g.y)) })

/**
 * Desfaz um subgrafo: os nós de dentro voltam para o plano, no lugar do nó dobrado e com os valores dele. Os outros nós do mesmo
 * subgrafo ficam como estão. Se não cabem ali, o que está à direita e abaixo dele abre espaço.
 * @param {Graph} plane @param {string} host @param {Sub} sub @param {import('./graph.mjs').Catalog} catalog com os subgrafos (`withSubs`)
 * @returns {{ plane: Graph, ids: Map<string, string> }} ids: de cada nó e grupo de dentro, o id que ele tem agora
 */
export function openSub(plane, host, sub, catalog) {
  const at = plane.nodes.find(n => n.id === host)?.position ?? { x: 0, y: 0 }
  const taken = new Set([...plane.nodes, ...plane.groups].map(n => n.id))
  taken.delete(host)
  const real = sub.nodes.filter(n => !isEnd(n.id))
  const ids = new Map([...real, ...sub.groups].map(({ id }) => {
    let now = id
    for (let k = 2; taken.has(now); k++) now = `${id}_${k}`
    taken.add(now)
    return [id, now]
  }))
  const open = unfold(plane.nodes, plane.edges, [sub], 0, host)
  // Os nomes de Set e Get se acertam enquanto o id ainda diz quem era de dentro.
  const { nodes, edges } = settleNames(open.nodes, open.edges)
  const now = new Map(real.map(n => [`${host}:${n.id}`, /** @type {string} */ (ids.get(n.id))]))
  const idOf = (/** @type {string} */ id) => now.get(id) ?? id
  const from = cornerOf(real, sub.groups)
  const shift = (/** @type {{ x: number, y: number }} */ p) => ({ x: p.x - from.x + at.x, y: p.y - from.y + at.y })
  const boxOf = (/** @type {Graph['nodes'][number]} */ n) => ({ ...n.position, w: WIDTH, h: nodeHeight(catalog[n.type]) })
  const mine = [...real.map(n => ({ ...boxOf(n), ...shift(n.position) })), ...sub.groups.map(g => ({ ...g, ...shift(g) }))]
  const hit = plane.nodes.some(n => n.id !== host && mine.some(m => ((b = boxOf(n)) => m.x < b.x + b.w && b.x < m.x + m.w && m.y < b.y + b.h && b.y < m.y + m.h)()))
  const right = at.x + WIDTH
  const below = at.y + nodeHeight(catalog[sub.id])
  const away = { x: Math.max(0, ...mine.map(m => m.x + m.w - right)), y: Math.max(0, ...mine.map(m => m.y + m.h - below)) }
  const clear = (/** @type {{ x: number, y: number }} */ { x, y }) => (!hit ? { x, y } : x >= right ? { x: x + away.x, y } : y >= below ? { x, y: y + away.y } : { x, y })
  return {
    ids,
    plane: {
      nodes: nodes.map(n => (now.has(n.id) ? { ...n, id: idOf(n.id), position: shift(n.position) } : { ...n, position: clear(n.position) })),
      edges: edges.map(e => ({ ...e, id: `${idOf(e.source)}:${slot(e.sourceHandle)}-${idOf(e.target)}:${e.targetHandle.slice(2)}`, source: idOf(e.source), target: idOf(e.target) })),
      groups: [...plane.groups.map(g => ({ ...g, ...clear(g) })), ...sub.groups.map(g => ({ ...g, id: /** @type {string} */ (ids.get(g.id)), ...shift(g) }))],
    },
  }
}
