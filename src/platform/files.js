import { Platform } from 'react-native'
import { Directory, File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'

const known = new Map()
let serial = 0

const EXTENSIONS = {
  'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp',
  'application/msword': '.doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.ms-excel': '.xls', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'text/plain': '.txt', 'text/csv': '.csv', 'video/mp4': '.mp4', 'audio/mpeg': '.mp3',
}

const safeName = name => String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(-120) || 'document'

function nameFrom(res, mime, wanted) {
  const header = res.headers.get('content-disposition') || ''
  const encoded = header.match(/filename\*=(?:UTF-8'')?([^;]+)/i)
  const plain = header.match(/filename="?([^";]+)"?/i)
  let name = wanted
  if (!name && encoded) { try { name = decodeURIComponent(encoded[1].trim()) } catch {} }
  name = safeName(name || plain?.[1])
  return /\.[A-Za-z0-9]{2,5}$/.test(name) ? name : `${name}${EXTENSIONS[mime] || ''}`
}

function folder() {
  const root = new Directory(Paths.cache, 'internyay-files')
  if (!root.exists) root.create({ intermediates: true, idempotent: true })
  const dir = new Directory(root, `${Date.now()}-${++serial}`)
  dir.create({ intermediates: true, idempotent: true })
  return dir
}

export async function saveResponse(res, wantedName) {
  const type = (res.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim().toLowerCase()
  const file = new File(folder(), nameFrom(res, type, wantedName))
  await file.write(new Uint8Array(await res.arrayBuffer()))
  known.set(file.uri, { type, name: file.name })
  return file.uri
}

export async function saveBase64(base64, name, type) {
  const file = new File(folder(), safeName(name))
  await file.write(base64, { encoding: 'base64' })
  known.set(file.uri, { type, name: file.name })
  return file.uri
}

export async function saveText(text, name, type) {
  const file = new File(folder(), safeName(name))
  await file.write(text)
  known.set(file.uri, { type, name: file.name })
  return file.uri
}

export function fileInfo(uri) {
  const info = known.get(uri)
  const name = info?.name || decodeURIComponent(String(uri || '').split('/').pop() || 'document')
  return { name, type: info?.type || typeOfName(name) }
}

export function typeOfName(name) {
  const ext = String(name || '').toLowerCase().match(/\.[a-z0-9]+$/)?.[0]
  if (ext === '.jpeg') return 'image/jpeg'
  return Object.keys(EXTENSIONS).find(t => EXTENSIONS[t] === ext) || 'application/octet-stream'
}

export const readBytes = file => new File(file.uri).bytes()
export const readBase64 = uri => new File(uri).base64()
export const readText = uri => new File(uri).text()

export function releaseFile(uri) {
  if (!uri || !known.has(uri)) return
  known.delete(uri)
  try { new File(uri).parentDirectory.delete() } catch {}
}

export async function shareFile(uri) {
  const { type, name } = fileInfo(uri)
  await Sharing.shareAsync(uri, { mimeType: type, dialogTitle: name })
  return true
}

export async function downloadFile(uri, wantedName) {
  if (Platform.OS !== 'android') return shareFile(uri)
  const { type, name } = fileInfo(uri)
  let target
  try {
    target = await Directory.pickDirectoryAsync()
  } catch {
    return false
  }
  const copy = target.createFile(safeName(wantedName || name), type)
  await copy.write(await new File(uri).bytes())
  return true
}
