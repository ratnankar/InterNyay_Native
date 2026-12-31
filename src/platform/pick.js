import * as DocumentPicker from 'expo-document-picker'
import * as ImagePicker from 'expo-image-picker'
import { typeOfName } from './files'

const crop = (square, portrait) => ({ allowsEditing: square || portrait, aspect: square ? [1, 1] : portrait ? [4, 5] : undefined })

const fromImage = a => {
  const name = a.fileName || `photo-${Date.now()}.jpg`
  return { uri: a.uri, name, type: a.mimeType || typeOfName(name), size: a.fileSize || 0, width: a.width, height: a.height }
}

export async function pickDocuments({ type = '*/*', multiple = false } = {}) {
  const res = await DocumentPicker.getDocumentAsync({ type, multiple, copyToCacheDirectory: true })
  if (res.canceled) return []
  return res.assets.map(a => ({ uri: a.uri, name: a.name, type: a.mimeType || typeOfName(a.name), size: a.size || 0 }))
}

export async function pickPhotos({ multiple = false, square = false, portrait = false } = {}) {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], allowsMultipleSelection: multiple, ...crop(square, portrait), quality: 0.85,
  })
  return res.canceled ? [] : res.assets.map(fromImage)
}

export async function takePhoto({ square = false, portrait = false } = {}) {
  const permission = await ImagePicker.requestCameraPermissionsAsync()
  if (!permission.granted) throw new Error('Allow the camera for InterNyay in your phone settings to take a photo.')
  const res = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'], ...crop(square, portrait), quality: 0.85, cameraType: ImagePicker.CameraType.back,
  })
  return res.canceled ? null : fromImage(res.assets[0])
}
