const known = new Map()

const TYPES = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', txt: 'text/plain' }

export async function saveResponse(res, wantedName) {
  const blob = await res.blob()
  const uri = URL.createObjectURL(blob)
  const plain = (res.headers.get('content-disposition') || '').match(/filename="?([^";]+)"?/i)
  known.set(uri, { type: blob.type, name: wantedName || plain?.[1] || 'document' })
  return uri
}

export async function saveText(text, name, type) {
  const uri = URL.createObjectURL(new Blob([text], { type }))
  known.set(uri, { type, name })
  return uri
}

export async function saveBase64(base64, name, type) {
  const uri = `data:${type};base64,${base64}`
  known.set(uri, { type, name })
  return uri
}

export const typeOfName = name => TYPES[String(name || '').toLowerCase().split('.').pop()] || 'application/octet-stream'
export const fileInfo = uri => known.get(uri) || { name: 'document', type: typeOfName(uri) }
export const readBytes = async file => new Uint8Array(await (await fetch(file.uri)).arrayBuffer())
export const readText = async uri => (await fetch(uri)).text()

export async function readBase64(uri) {
  const bytes = await readBytes({ uri })
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

export function releaseFile(uri) {
  if (!known.delete(uri)) return
  URL.revokeObjectURL(uri)
}

export async function downloadFile(uri, wantedName) {
  const a = document.createElement('a')
  a.href = uri
  a.download = wantedName || fileInfo(uri).name
  a.click()
  return true
}

export const shareFile = downloadFile
