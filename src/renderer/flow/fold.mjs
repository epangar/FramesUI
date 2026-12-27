// @ts-check
// Fazer um subgrafo dos nós escolhidos e desfazer um: o fluxo que roda continua o mesmo nos dois. Puro, para rodar nos testes.
import { isPass, nodeHeight, SWITCH } from './graph.mjs'
import { endsOf } from './import.mjs'
import { IN, isEnd, OUT, subAt, unfold, usedSubs } from './subgraph.mjs'

/** @typedef {import('./graph.mjs').FlowEdge} FlowEdge */
/** @typedef {import('./graph.mjs').FlowNode} FlowNode */
/** @typedef {import('./subgraph.mjs').Flow} Flow */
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

/** Os nomes que os Set destes nós dão. @param {FlowNode[]} nodes @returns {Set<unknown>} */
const setsIn = nodes => new Set(nodes.filter(n => n.type === 'SetNode' && n.values.name).map(n => n.values.name))

/**
 * Troca nomes de Set, com os Get que os leem, também os que estão em subgrafos mais para dentro (a não ser que um Set de lá tenha o
 * mesmo nome). A definição que muda é copiada: outros nós podem usar a mesma.
 * @param {FlowNode[]} nodes @param {Sub[]} subs @param {Map<unknown, string>} names @param {() => string} newId @returns {{ nodes: FlowNode[], subs: Sub[] }} subs: as cópias
 */
function renamed(nodes, subs, names, newId) {
  /** @type {Map<string, Sub>} */
  const copies = new Map()
  /** @type {(list: FlowNode[], to: Map<unknown, string>, sets?: boolean) => FlowNode[]} */
  const swap = (list, to, sets = false) =>
    list.map(n => {
      if (n.type === 'GetNode' || (sets && n.type === 'SetNode')) return to.has(n.values.name) ? { ...n, values: { ...n.values, name: to.get(n.values.name) } } : n
      const sub = subs.find(s => s.id === n.type)
      if (!sub) return n
      const own = setsIn(sub.nodes)
      const left = new Map([...to].filter(([name]) => !own.has(name)))
      const key = `${sub.id} ${JSON.stringify([...left.keys()])}`
      let copy = copies.get(key)
      if (!copy) {
        const inside = swap(sub.nodes, left)
        if (inside.every((x, k) => x === sub.nodes[k])) return n
        copies.set(key, (copy = { ...sub, id: newId(), nodes: inside }))
      }
      return { ...n, type: copy.id }
    })
  return { nodes: swap(nodes, names, true), subs: [...copies.values()] }
}

/** Um nome novo para cada um destes, que ninguém no fluxo usa. @param {unknown[]} names @param {Flow} flow @returns {Map<unknown, string>} */
function freshNames(names, flow) {
  const used = new Set([flow, ...flow.subs].flatMap(g => g.nodes).filter(n => n.type === 'SetNode' || n.type === 'GetNode').map(n => n.values.name))
  return new Map(names.map(name => {
    let next = `${name} 2`
    for (let k = 3; used.has(next); k++) next = `${name} ${k}`
    used.add(next)
    return [name, next]
  }))
}

/**
 * Dobra os nós escolhidos num subgrafo novo, no lugar deles. As ligações que cruzavam a seleção viram as portas dele.
 * @param {Flow} flow @param {string[]} path onde se está nele @param {Set<string>} picked ids dos nós e grupos @param {import('./graph.mjs').Catalog} catalog
 * @param {(e: FlowEdge) => string} typeOf o tipo do que passa numa ligação @param {{ name: string, host: string, newId: () => string }} as
 * @returns {{ plane: Graph, subs: Sub[] }} o plano de agora e todas as definições
 */
export function makeSub(flow, path, picked, catalog, typeOf, as) {
  const here = subAt(flow, path)
  const id = as.newId()
  const at = here ?? flow
  // O Set que entra deixa de ser o mais perto para quem ficou fora: se outro no fluxo tem o nome dele, ele ganha um só dele.
  const elsewhere = setsIn([flow, ...flow.subs].filter(g => g !== at).flatMap(g => g.nodes))
  const clash = [...setsIn(at.nodes.filter(n => picked.has(n.id)))].filter(name => elsewhere.has(name))
  const { nodes: all, subs } = renamed(at.nodes, flow.subs, freshNames(clash, flow), as.newId)
  const plane = { nodes: all, edges: at.edges, groups: at.groups }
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
    const edge = `${e.source}:${slot(e.sourceHandle)}-${e.target}:${e.targetHandle.slice(2)}`
    outer.set(edge, { ...e, id: edge })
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
        const edge = `${e.source}:${slot(e.sourceHandle)}-${OUT}:${outputs[k].name}`
        if (!inner.some(i => i.id === edge)) inner.push({ ...e, id: edge, target: OUT, targetHandle: `i:${outputs[k].name}` })
        add({ source: as.host, sourceHandle: `o${k}`, target: e.target, targetHandle: e.targetHandle })
      }
    }
  }
  return {
    subs: [...flow.subs, ...subs, { id, name: as.name, inputs, outputs, nodes: [...endsOf({}, nodes), ...nodes], edges: inner, groups }],
    plane: {
      nodes: [...plane.nodes.filter(n => !inside(n.id)), { id: as.host, type: id, position: cornerOf(nodes, groups), values: {} }],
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
 * @param {Flow} flow @param {string[]} path onde se está nele @param {string} host @param {import('./graph.mjs').Catalog} catalog com os subgrafos (`withSubs`)
 * @param {() => string} newId
 * @returns {{ plane: Graph, subs: Sub[], ids: Map<string, string> } | null} ids: de cada nó e grupo de dentro, o id que ele tem agora
 */
export function openSub(flow, path, host, catalog, newId) {
  const here = subAt(flow, path)
  const plane = here ?? flow
  const was = flow.subs.find(s => s.id === plane.nodes.find(n => n.id === host)?.type)
  if (!was) return null
  // O Set que sai passa a valer para o plano todo: se este plano, ou um por fora dele, já tem o nome, o que sai muda o dele.
  const around = here ? [flow, ...flow.subs.filter(s => usedSubs(s.nodes, flow.subs).includes(here))] : []
  const taken = setsIn([plane, ...around].flatMap(g => g.nodes))
  const inside = renamed(was.nodes, flow.subs, freshNames([...setsIn(was.nodes)].filter(name => taken.has(name)), flow), newId)
  const sub = { ...was, nodes: inside.nodes }
  const at = plane.nodes.find(n => n.id === host)?.position ?? { x: 0, y: 0 }
  const ours = new Set([...plane.nodes, ...plane.groups].map(n => n.id))
  ours.delete(host)
  const real = sub.nodes.filter(n => !isEnd(n.id))
  const ids = new Map([...real, ...sub.groups].map(({ id }) => {
    let now = id
    for (let k = 2; ours.has(now); k++) now = `${id}_${k}`
    ours.add(now)
    return [id, now]
  }))
  const { nodes, edges } = unfold(plane.nodes, plane.edges, [sub], 0, host)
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
    subs: [...flow.subs, ...inside.subs],
    plane: {
      nodes: nodes.map(n => (now.has(n.id) ? { ...n, id: idOf(n.id), position: shift(n.position) } : { ...n, position: clear(n.position) })),
      edges: edges.map(e => ({ ...e, id: `${idOf(e.source)}:${slot(e.sourceHandle)}-${idOf(e.target)}:${e.targetHandle.slice(2)}`, source: idOf(e.source), target: idOf(e.target) })),
      groups: [...plane.groups.map(g => ({ ...g, ...clear(g) })), ...sub.groups.map(g => ({ ...g, id: /** @type {string} */ (ids.get(g.id)), ...shift(g) }))],
    },
  }
}
