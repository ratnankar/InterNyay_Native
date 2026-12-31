import { readBytes } from './files'

export class UploadForm {
  parts = []

  append(name, value) {
    this.parts.push([name, value !== null && typeof value === 'object' ? value : String(value)])
  }

  set(name, value) {
    this.parts = this.parts.filter(([key]) => key !== name)
    this.append(name, value)
  }
}

const quote = text => String(text).replace(/"/g, '%22').replace(/[\r\n]+/g, ' ')

export async function encodeMultipart(form) {
  const boundary = `----InterNyay${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
  const encoder = new TextEncoder()
  const chunks = []
  const text = value => chunks.push(encoder.encode(value))

  for (const [name, value] of form.parts) {
    if (typeof value === 'string') {
      text(`--${boundary}\r\nContent-Disposition: form-data; name="${quote(name)}"\r\n\r\n${value}\r\n`)
    } else if (value.json !== undefined) {
      text(`--${boundary}\r\nContent-Disposition: form-data; name="${quote(name)}"; filename="blob"\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(value.json)}\r\n`)
    } else {
      text(`--${boundary}\r\nContent-Disposition: form-data; name="${quote(name)}"; filename="${quote(value.name || 'file')}"\r\nContent-Type: ${value.type || 'application/octet-stream'}\r\n\r\n`)
      chunks.push(await readBytes(value))
      text('\r\n')
    }
  }
  text(`--${boundary}--\r\n`)

  const body = new Uint8Array(chunks.reduce((sum, c) => sum + c.length, 0))
  let at = 0
  chunks.forEach(c => { body.set(c, at); at += c.length })
  return { body, contentType: `multipart/form-data; boundary=${boundary}` }
}
