/**
 * Use Everywhere (cg-use-everywhere): nós que transmitem um valor a toda entrada livre do mesmo tipo, sem fio. A extensão só existe na tela
 * do ComfyUI, e na hora de rodar ela põe ligações normais. Aqui elas entram ao abrir o arquivo, pelas mesmas regras: título, entrada,
 * grupo, cor, prioridade e nomes. Duas transmissões empatadas não ligam nada, como lá.
 * @typedef {import('./import.mjs').UiNode} UiNode
 * @typedef {import('./import.mjs').Link} Link
 * @typedef {import('./graph.mjs').Catalog} Catalog
 * @typedef {{ type: string, from: Pick<Link, 'origin_id' | 'origin_slot'>, priority: number, fits: (node: UiNode, input: any) => boolean }} Sender
 */

const isSender = (/** @type {string} */ type) => /^(Anything Everywhere|(Seed|Prompts) Everywhere$)/.test(type)

/** Só transmite: com as ligações prontas, sai do fluxo. @param {string} type */
export const onlySends = type => /^(Anything|Prompts) Everywhere/.test(type)

/** Os nós da extensão que guardam um valor: o do motor que faz o mesmo, o nome do campo lá e o nome que aparece. */
export const VALUES = /** @type {Record<string, { type: string, field: string, title?: string }>} */ ({
  'Seed Everywhere': { type: 'PrimitiveInt', field: 'seed', title: 'Seed' },
  'Simple String': { type: 'PrimitiveString', field: 'string' },
})

/** Uma regra de texto do nó; vazia ou inválida não filtra, como lá. @param {any} rules @param {string} key @returns {((text: string) => boolean) | null} */
function pattern(rules, key) {
  const text = rules[`${key}_regex`]
  if (!text || text === '.*') return null
  try {
    const re = new RegExp(text)
    return s => re.test(s) !== !!rules[`${key}_regex_invert`]
  } catch {
    return null
  }
}

/** Os grupos em que o centro do nó está. @param {UiNode} node @param {any[]} groups */
function groupsOf(node, groups) {
  const [w, h] = node.flags?.collapsed ? [80, 0] : [Number(node.size?.[0]) || 0, Number(node.size?.[1]) || 0]
  // A posição é a do corpo do nó: o título fica 30 acima.
  const x = Number(node.pos?.[0]) + w / 2
  const y = Number(node.pos?.[1]) + (h - 30) / 2
  return groups.filter(g => x >= g.bounding?.[0] && x < g.bounding[0] + g.bounding[2] && y >= g.bounding[1] && y < g.bounding[1] + g.bounding[3])
}

/** Como a entrada de um nó e a que transmite precisam combinar no nome, quando o mesmo nó transmite duas do mesmo tipo. @type {((mine: string, theirs: string, node: UiNode) => boolean)[]} */
const NAMES = [
  (a, b) => a === b,
  (a, b) => a.startsWith(b) || b.startsWith(a),
  (a, b) => a.endsWith(b) || b.endsWith(a),
  (a, _, node) => node.title === a,
  (a, b) => !!pattern({ name_regex: a }, 'name')?.(b),
]

/**
 * Liga o que as transmissões alcançam num fluxo (ou num subgrafo) e tira os nós que só transmitem.
 * @param {any} graph o fluxo do arquivo, pelos grupos e pelas saídas do subgrafo @param {UiNode[]} nodes @param {Link[]} links @param {string} prefix @param {Catalog} catalog
 * @returns {{ nodes: UiNode[], links: Link[] }}
 */
export function wireEverywhere(graph, nodes, links, prefix, catalog) {
  if (!nodes.some(n => isSender(n.type) || n.properties?.ue_convert)) return { nodes, links }
  const byId = new Map(nodes.map(n => [n.id, n]))
  // Versões antigas dela deixavam no arquivo as ligações que punham para rodar: nenhuma entrada aponta para elas.
  links = links.filter(l => {
    const input = byId.get(l.target_id)?.inputs?.[l.target_slot]
    return (l.origin_id === 'IN' || byId.has(l.origin_id)) && (l.target_id === 'OUT' || (!!input && (input.link === undefined || `${prefix}${input.link}` === l.id)))
  })
  const groups = graph.groups ?? []

  /** De onde o valor vem de verdade, passando pelos nós pulados; nada, se a origem está desligada. @param {Link | undefined} link */
  const origin = link => {
    for (let hops = 0; link && hops <= nodes.length; hops++) {
      const at = byId.get(link.origin_id)
      if (link.origin_id === 'IN' || at?.mode === 0 || (at && at.mode === undefined)) return link
      if (at?.mode !== 4) return undefined
      const { type, origin_slot } = link
      const slot = at.inputs?.[origin_slot]?.type === type ? origin_slot : (at.inputs ?? []).findIndex(i => i.type === type)
      link = links.find(l => l.target_id === at.id && l.target_slot === slot)
    }
    return undefined
  }

  /** O tipo que passa numa ligação; em arquivo antigo ela só diz "*", e quem sabe é a saída. @param {Link} link */
  const typeOf = link => String((!link.type || link.type === '*' ? (link.origin_id === 'IN' ? graph.inputs : byId.get(link.origin_id)?.outputs)?.[link.origin_slot]?.type : link.type) ?? '*')

  /** @type {Sender[]} */
  const senders = []
  for (const node of nodes) {
    const props = node.properties ?? {}
    if (!(isSender(node.type) || props.ue_convert) || node.mode) continue
    // Antes da versão 7 as regras ficavam nos campos do nó.
    const wv = node.type === 'Anything Everywhere?' && Array.isArray(node.widgets_values) ? node.widgets_values : []
    const rules = props.ue_properties?.version ? { ...props.ue_properties } : { group_restricted: props.group_restricted, color_restricted: props.color_restricted, title_regex: wv[0], input_regex: wv[1], group_regex: wv[2] }
    const seed = node.type === 'Seed Everywhere' || rules.seed_inputs
    if (seed) rules.input_regex ||= 'seed'
    /** @type {{ type: string, name: string, from: Sender['from'], slot: number }[]} */
    const sent = []
    if (seed) sent.push({ type: 'INT', name: '', from: { origin_id: node.id, origin_slot: 0 }, slot: 0 })
    else if (props.ue_convert) {
      node.outputs?.forEach((o, slot) => {
        if (!rules.output_not_broadcasting?.[o.name]) sent.push({ type: String(o.type), name: o.label || o.name, from: { origin_id: node.id, origin_slot: slot }, slot })
      })
    } else {
      for (const l of links.filter(l => l.target_id === node.id)) {
        const from = origin(l)
        const input = node.inputs?.[l.target_slot]
        if (from) sent.push({ type: typeOf(from), name: input?.label || input?.name || '', from, slot: l.target_slot })
      }
    }
    const repeated = (/** @type {string} */ type) => sent.filter(s => s.type === type).length > 1
    const [title, field, group] = ['title', 'input', 'group'].map(k => pattern(rules, k))
    const mine = groupsOf(node, groups)
    const together = Number(rules.group_restricted) || 0
    const color = Number(rules.color_restricted) || 0
    const priority = Number(rules.priority) || 10 + (node.type === 'Prompts Everywhere' ? 10 : 0) + (title || field || group || sent.some(s => repeated(s.type)) ? 20 : 0) + (together ? 3 : 0) + (color ? 6 : 0)
    for (const { type, name, from, slot } of sent) {
      senders.push({
        type,
        from,
        priority,
        fits(to, input) {
          const want = String(input.type)
          if (from.origin_id === to.id) return false
          // A saída do subgrafo não está em grupo nenhum nem tem cor.
          if (to.id === 'OUT' && (together || color || group)) return false
          if (want !== type && !want.split(',').includes(type) && !(want === '*' && rules.send_to_any > 0) && !(want === 'COMBO' && type === 'STRING' && rules.string_to_combo > 0)) return false
          if (together && groupsOf(to, groups).some(g => mine.includes(g)) !== (together === 1)) return false
          if (color && (to.color === node.color) !== (color === 1)) return false
          if (group && !groupsOf(to, groups).some(g => group(String(g.title)))) return false
          // O nome padrão não vem no arquivo.
          if (title && !title(to.title || catalog[to.type]?.title || to.type)) return false
          if (field && !field(input.label || input.localized_name || input.name || '')) return false
          const theirs = input.label || input.name || ''
          if (node.type === 'Prompts Everywhere') return (slot ? /(_|\b)neg(ative|_|\b)/ : /(_|\b)pos(itive|_|\b)/).test(theirs)
          return seed || !(repeated(type) || rules.apply_to_unrepeated) || (NAMES[Number(rules.repeated_type_rule) || 0] ?? NAMES[0])(name, theirs, to)
        },
      })
    }
  }

  const busy = new Set(links.map(l => `${l.target_id}|${l.target_slot}`))
  /** @type {Link[]} */
  const made = []
  // A saída de um subgrafo também recebe.
  for (const to of [...nodes, /** @type {UiNode} */ ({ id: 'OUT', type: '', inputs: graph.outputs })]) {
    if (isSender(to.type) || to.properties?.rejects_ue_links) continue
    const ue = to.properties?.ue_properties
    const open = ue?.widget_ue_connectable ?? to.properties?.widget_ue_connectable
    to.inputs?.forEach((input, slot) => {
      if (!input || busy.has(`${to.id}|${slot}`)) return
      // Os nós da VideoHelperSuite recusam a transmissão no `vae`: com ele ligado, passam a tratar a imagem como latente.
      if (input.name === 'vae' && to.type.startsWith('VHS_')) return
      // Um campo só recebe se a pessoa deixou; em arquivo antigo, só aparece na lista o campo que virou entrada.
      if (input.widget ? open && !open[input.name] : ue?.input_ue_unconnectable?.[input.name]) return
      const [best, next] = senders.filter(s => s.fits(to, input)).sort((a, b) => b.priority - a.priority)
      if (!best || best.priority === next?.priority) return
      made.push({ id: `${prefix}ue${made.length}`, origin_id: best.from.origin_id, origin_slot: best.from.origin_slot, target_id: to.id, target_slot: slot, type: best.type })
    })
  }
  const gone = new Set(nodes.filter(n => onlySends(n.type)).map(n => n.id))
  return { nodes: nodes.filter(n => !gone.has(n.id)), links: [...links.filter(l => !gone.has(l.target_id)), ...made] }
}
