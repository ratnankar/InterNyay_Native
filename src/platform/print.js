import * as Print from 'expo-print'
import { fileInfo, readBase64 } from './files'

const cancelled = e => /did not complete|cancel/i.test(String(e?.message || ''))

async function print(options) {
  try {
    await Print.printAsync(options)
  } catch (e) {
    if (!cancelled(e)) throw e
  }
}

export async function printFile(uri) {
  const { type } = fileInfo(uri)
  if (!type.startsWith('image/')) return print({ uri })
  const data = await readBase64(uri)
  return print({ html: `<html><body style="margin:0"><img src="data:${type};base64,${data}" style="width:100%"/></body></html>` })
}

export const printHtml = html => print({ html })

export async function htmlToPdf(html) {
  const { uri } = await Print.printToFileAsync({ html })
  return uri
}
