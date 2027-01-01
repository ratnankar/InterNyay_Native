import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'

const SIDE = 640

export async function toDataUrl(file) {
  const context = ImageManipulator.manipulate(file.uri)
  if (Math.max(file.width || 0, file.height || 0) > SIDE || !file.width) context.resize((file.width || 1) >= (file.height || 1) ? { width: SIDE } : { height: SIDE })
  const image = await context.renderAsync()
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.88, base64: true })
  return `data:image/jpeg;base64,${saved.base64}`
}
