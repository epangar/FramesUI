// @ts-check
// Backup, o lado do app (backup.mjs, src/renderer/Backup.tsx): fazer e restaurar, um de cada vez, com o andamento em frames:backup-step.
// Só pela janela (ui: true): a pasta sai do seletor do Windows. O processo principal (main.mjs) entrega aqui a janela e os ajustes.
import { existsSync } from 'node:fs'
import path from 'node:path'
import { app, dialog, shell } from 'electron'
import { getLang, LANGS, tr } from '../i18n.mjs'
import { obj } from './actions.mjs'
import { MAX_CHATS, MAX_MEMORY } from './agent.mjs'
import { makeBackup, readBackup, restoreBackup } from './backup.mjs'
import { MAX_ELEMENTS } from './director.mjs'
import { parseSettings } from './settings.mjs'

/**
 * Registra as ações do backup.
 * @param {{
 *   data: string, getWin: () => import('electron').BrowserWindow | undefined,
 *   writeLog: (line: string) => void, send: (channel: string, payload: unknown) => void,
 *   readSettings: () => import('./settings.mjs').Settings, writeSettings: (s: import('./settings.mjs').Settings) => void, onLang: (setting: string) => void,
 *   action: (channel: string, def: any, fn: (input: any) => any) => void,
 * }} deps onLang: o backup restaurado trouxe outro idioma
 */
export function backupHost({ data, getWin, writeLog, send, readSettings, writeSettings, onLang, action }) {
  /** @type {AbortController | null} */
  let backingUp = null
  /** @template T @param {(job: { step: import('./backup.mjs').Step, signal: AbortSignal }) => Promise<T>} work @returns {Promise<T | null>} null: a pessoa parou */
  async function backupJob(work) {
    if (backingUp) throw new Error(tr('A backup is already running.'))
    const job = (backingUp = new AbortController())
    let told = 0
    try {
      return await work({
        signal: job.signal,
        step: (done, total) => {
          if (done < total && Date.now() - told < 150) return
          told = Date.now()
          send('frames:backup-step', { done, total })
        },
      })
    } catch (err) {
      const e = /** @type {any} */ (err)
      if (e?.stopped) return null
      writeLog(`Backup: ${e?.message}`)
      if (e?.needs !== undefined) throw new Error(tr('Not enough free space: {0} GB needed.', (e.needs / 1e9).toFixed(1)))
      throw new Error(tr('The backup could not be finished: {0}', String(e?.message ?? e)))
    } finally {
      backingUp = null
    }
  }
  /** Escolhe a pasta; nas provas, a de FRAMES_TEST_BACKUP. @param {string} title */
  async function backupFolder(title) {
    if (process.env.FRAMES_TEST_BACKUP) return process.env.FRAMES_TEST_BACKUP
    const pick = await dialog.showOpenDialog(/** @type {import('electron').BrowserWindow} */ (getWin()), { title, properties: ['openDirectory', 'createDirectory'] })
    return pick.canceled ? null : pick.filePaths[0] ?? null
  }
  action('frames:backup-make', { name: 'backup.make', description: 'Copy the history, chats, carousels, films and settings to a folder the person chooses.', risk: 'create', ui: true, input: obj() }, async () => {
    const folder = await backupFolder(tr('Choose where to put the backup'))
    if (!folder) return null
    // Dentro da pasta de dados, o backup iria embora junto com ela.
    const inside = path.relative(data, folder)
    if (!inside.startsWith('..') && !path.isAbsolute(inside)) throw new Error(tr('Choose a folder outside the FramesUI data folder.'))
    const now = new Date()
    const two = (/** @type {number} */ n) => String(n).padStart(2, '0')
    const name = `FramesUI backup ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}-${two(now.getMinutes())}`
    let to = path.join(folder, name)
    for (let n = 2; existsSync(to); n++) to = path.join(folder, `${name} (${n})`)
    const made = await backupJob(job => makeBackup({ data, to, version: app.getVersion(), ...job }))
    if (made) backupMade = made.folder
    return made
  })
  /** O último backup feito, para o Abrir pasta. @type {string | null} */
  let backupMade = null
  action('frames:backup-open', { name: 'backup.open', description: 'Open the folder of the backup just made.', risk: 'read', ui: true, input: obj() }, async () => {
    if (backupMade) await shell.openPath(backupMade)
  })
  // A pasta escolhida fica aqui: a tela confirma o que há nela, mas nunca manda um caminho.
  /** @type {string | null} */
  let backupPicked = null
  action('frames:backup-pick', { name: 'backup.pick', description: 'Choose a backup folder and say what is in it.', risk: 'read', ui: true, input: obj() }, async () => {
    const folder = await backupFolder(tr('Choose the backup folder'))
    if (!folder) return null
    const found = readBackup(folder)
    if (!found) throw new Error(tr('This folder is not a FramesUI backup. Choose the folder whose name starts with "FramesUI backup".'))
    backupPicked = folder
    return found
  })
  action('frames:backup-restore', { name: 'backup.restore', description: 'Add what is in the chosen backup to this computer, without replacing anything.', risk: 'system', ui: true, input: obj() }, async () => {
    const from = backupPicked
    if (!from) throw new Error(tr('Invalid request.'))
    const r = await backupJob(job => restoreBackup({ data, from, maxChats: MAX_CHATS, maxMemory: MAX_MEMORY, maxElements: MAX_ELEMENTS, ...job }))
    if (!r) return null
    const before = readSettings().lang
    writeSettings(parseSettings(JSON.stringify({ ...readSettings(), ...r.settings }), LANGS))
    if (readSettings().lang !== before) onLang(readSettings().lang)
    writeLog(`Backup: restored ${r.results} results, ${r.chats} chats and ${r.documents} documents.`)
    return { results: r.results, chats: r.chats, documents: r.documents, lang: getLang(), setting: readSettings().lang }
  })
  action('frames:backup-stop', { name: 'backup.stop', description: 'Stop the backup or the restore that is running.', risk: 'create', ui: true, input: obj() }, () => backingUp?.abort())
}
