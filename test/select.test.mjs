import assert from 'node:assert/strict'
import test from 'node:test'
import { findPrompt, PICK_MODEL, pickPrompt, subjectPrompt } from '../src/engine/select.mjs'

const image = 'photo with spaces.png'

// Selection produces a grayscale preview, not a file in the results library.
function preview(graph, mask) {
  assert.deepEqual(graph.gray, { class_type: 'MaskToImage', inputs: { mask } })
  assert.deepEqual(graph.out, { class_type: 'PreviewImage', inputs: { images: ['gray', 0] } })
  assert.ok(!Object.values(graph).some(node => node.class_type === 'SaveImage'))
}

test('subject: use the foreground mask from the input image', () => {
  const graph = subjectPrompt(image, 'subject')
  assert.deepEqual(graph.in, { class_type: 'LoadImage', inputs: { image } })
  assert.deepEqual(graph.model, { class_type: 'LoadBackgroundRemovalModel', inputs: { bg_removal_name: 'birefnet.safetensors' } })
  assert.deepEqual(graph.subject, {
    class_type: 'RemoveBackground',
    inputs: { bg_removal_model: ['model', 0], image: ['in', 0], resolution: 1024 },
  })
  assert.ok(!Object.values(graph).some(node => node.class_type === 'InvertMask'))
  preview(graph, ['subject', 0])
})

test('background: invert the same foreground mask before previewing it', () => {
  const graph = subjectPrompt(image, 'background')
  const subject = subjectPrompt(image, 'subject')
  for (const id of ['in', 'model', 'subject']) assert.deepEqual(graph[id], subject[id])
  assert.deepEqual(graph.other, { class_type: 'InvertMask', inputs: { mask: ['subject', 0] } })
  preview(graph, ['other', 0])
})

test('pick: send the rounded image coordinates as JSON to SAM', () => {
  for (const [x, y, expected] of [
    [12.7, 34.2, { x: 13, y: 34 }],
    [0, 0, { x: 0, y: 0 }],
    [4.5, 9.5, { x: 5, y: 10 }],
  ]) {
    const graph = pickPrompt(image, x, y)
    assert.deepEqual(graph.in, { class_type: 'LoadImage', inputs: { image } })
    assert.deepEqual(graph.model, { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: PICK_MODEL.name } })
    assert.equal(graph.point.class_type, 'PrimitiveString')
    assert.deepEqual(JSON.parse(graph.point.inputs.value), [expected])
    assert.deepEqual(graph.find, {
      class_type: 'SAM3_Detect',
      inputs: { model: ['model', 0], image: ['in', 0], positive_coords: ['point', 0], threshold: 0.5, refine_iterations: 2, individual_masks: false },
    })
    preview(graph, ['find', 0])
  }
})

test('find: pass the description verbatim through the checkpoint text encoder', () => {
  for (const text of ['the cup', 'the "blue" cup — near the window']) {
    const graph = findPrompt(image, text)
    assert.deepEqual(graph.in, { class_type: 'LoadImage', inputs: { image } })
    assert.deepEqual(graph.model, { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: PICK_MODEL.name } })
    assert.deepEqual(graph.what, { class_type: 'CLIPTextEncode', inputs: { clip: ['model', 1], text } })
    assert.deepEqual(graph.find, {
      class_type: 'SAM3_Detect',
      inputs: { model: ['model', 0], image: ['in', 0], conditioning: ['what', 0], threshold: 0.5, refine_iterations: 2, individual_masks: false },
    })
    assert.ok(!('positive_coords' in graph.find.inputs))
    preview(graph, ['find', 0])
  }
})
