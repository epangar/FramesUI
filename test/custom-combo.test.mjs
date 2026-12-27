import assert from 'node:assert/strict'
import test from 'node:test'
import { toWorkflow } from '../src/renderer/flow/export.mjs'
import { activeInputs, defaultValues, fromPrompt, keepChoice, parseCatalog, toPrompt } from '../src/renderer/flow/graph.mjs'
import { importFlow, toFramesFile } from '../src/renderer/flow/import.mjs'

// O nó como o motor o descreve: a lista vem vazia, porque quem a escreve é a pessoa.
const catalog = parseCatalog({
  CustomCombo: { input: { required: { choice: ['COMBO', { multiselect: false, options: [] }] } }, output: ['STRING', 'INT'], output_name: ['STRING', 'INDEX'], display_name: 'Custom Combo' },
  PreviewAny: { input: { required: { source: ['*', {}] } }, output: [], output_node: true },
})
const file = (widgets_values, more = {}) => ({
  nodes: [
    { id: 1, type: 'CustomCombo', pos: [0, 0], inputs: [{ name: 'choice', type: 'COMBO', widget: { name: 'choice' }, link: null }], outputs: [{ name: 'STRING', type: 'STRING' }, { name: 'INDEX', type: 'INT', links: [1] }], widgets_values, ...more },
    { id: 2, type: 'PreviewAny', pos: [400, 0], inputs: [{ name: 'source', type: '*', link: 1 }] },
  ],
  links: [[1, 1, 1, 2, 0, 'INT']],
})
const sent = flow => {
  const { prompt, errors } = toPrompt(flow.nodes, flow.edges, catalog)
  assert.deepEqual(errors, {})
  return Object.values(prompt).find(n => n.class_type === 'CustomCombo').inputs
}
const WANT = { choice: 'c', index: 2, option1: 'a', option2: 'b', option3: 'c', option4: '' }

test('Custom Combo: a lista do arquivo e a posição da escolha chegam ao motor, com e sem os nomes', () => {
  const list = ['c', 2, 'a', 'b', 'c', '']
  const flow = importFlow(file(list), catalog)
  assert.deepEqual(sent(flow), WANT)
  assert.deepEqual(sent(importFlow(file(list, { widgets_values_named: { choice: 'c', index: 2, option1: 'a', option2: 'b', option3: 'c', option4: '' } }), catalog)), WANT)
  // A primeira versão do nó não guardava a posição.
  assert.deepEqual(sent(importFlow(file(['c', 'a', 'b', 'c', '']), catalog)), WANT)
  // A tela vê a lista pronta, e a posição não é campo.
  const inputs = activeInputs(catalog.CustomCombo.inputs, flow.nodes[0].values)
  assert.deepEqual(inputs[0].widget.options, ['a', 'b', 'c'])
  assert.deepEqual(inputs.filter(i => !i.computed).map(i => i.name), ['choice', 'option1', 'option2', 'option3', 'option4'])
})

test('Custom Combo: salvar e exportar guardam a lista', () => {
  const flow = importFlow(file(['c', 2, 'a', 'b', 'c', '']), catalog)
  const wf = toWorkflow(flow.nodes, flow.edges, [], catalog)
  assert.deepEqual(wf.nodes[0].widgets_values, ['c', 2, 'a', 'b', 'c', ''])
  for (const f of [wf, toFramesFile('x', flow.nodes, flow.edges), toPrompt(flow.nodes, flow.edges, catalog).prompt]) assert.deepEqual(sent(importFlow(JSON.parse(JSON.stringify(f)), catalog)), WANT)
})

test('Custom Combo: a posição segue a escolha, e não a que estava no arquivo', () => {
  const flow = importFlow(file(['c', 0, 'a', '', 'c', '']), catalog)
  assert.equal(sent(flow).index, 2, 'o campo vazio do meio conta, como no ComfyUI')
  flow.nodes[0].values.choice = 'a'
  assert.equal(sent(flow).index, 0)
  flow.nodes[0].values.choice = 'não está'
  assert.equal(sent(flow).index, -1)
  // Fluxo guardado antes de a lista ser lida: segue com o 0 de sempre.
  assert.deepEqual(sent(importFlow(file(['c']), catalog)), { choice: 'c', index: 0, option1: '' })
  const api = fromPrompt({ 1: { class_type: 'CustomCombo', inputs: { choice: 'b', index: 9, option1: 'a', option2: 'b' } } }, catalog)
  assert.equal(toPrompt(api.nodes, [], catalog, ['1']).prompt[1].inputs.index, 1)
})

test('Custom Combo: mudar a lista mantém a escolha que ainda existe; senão, vale a primeira', () => {
  const values = { ...defaultValues(catalog.CustomCombo), option1: 'a' }
  assert.equal(keepChoice(values).choice, 'a')
  const kept = { choice: 'b', option1: 'a', option2: 'b' }
  assert.equal(keepChoice(kept), kept)
  assert.equal(keepChoice({ ...kept, option2: 'B' }).choice, 'a')
  assert.equal(keepChoice({ choice: 'b', option1: '' }).choice, '')
})
