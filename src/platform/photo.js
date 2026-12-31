import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'

const SIDE = 640

export async function toDataUrl(file) {
  const context = ImageManipulator.manipulate(file.uri)
  if (Math.max(file.width || 0, file.height || 0) > SIDE || !file.width) context.resize((file.width || 1) >= (file.height || 1) ? { width: SIDE } : { height: SIDE })
  const image = await context.renderAsync()
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.88, base64: true })
  return `data:image/jpeg;base64,${saved.base64}`
}

export async function toPortrait(file) {
  const width = file.width || 360
  const height = file.height || 450
  const context = ImageManipulator.manipulate(file.uri)
  if (file.width && Math.abs(width / height - 0.8) > 0.01) {
    const w = Math.min(width, Math.round(height * 0.8))
    const h = Math.min(height, Math.round(width / 0.8))
    context.crop({ originX: Math.round((width - w) / 2), originY: Math.round((height - h) / 2), width: w, height: h })
  }
  const image = await context.resize({ width: 360 }).renderAsync()
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.88, base64: true })
  return `data:image/jpeg;base64,${saved.base64}`
}
