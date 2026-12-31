import { useState } from 'react'
import { useApp } from '../../context/AppContext'
import { pickDocuments, pickPhotos, takePhoto } from '../../platform/pick'
import { Button, Sheet } from '../../ui'

export default function useFilePicker({ onPick, types = '*/*', title = 'Choose a file', multiple = false, photos = true, square = false, portrait = false, filesToo = true }) {
  const { addToast } = useApp()
  const [open, setOpen] = useState(false)
  async function run(work) {
    setOpen(false)
    try {
      const files = await work()
      if (files.length) await onPick(files)
    } catch (e) {
      addToast(e?.message || 'Could not open the file', 'error')
    }
  }
  const sheet = open ? (
    <Sheet title={title} onClose={() => setOpen(false)}>
      {photos && <Button icon="camera-photo" title="Take photo" onPress={() => run(async () => { const p = await takePhoto({ square, portrait }); return p ? [p] : [] })} />}
      {photos && <Button icon="image" title="Choose from photos" onPress={() => run(() => pickPhotos({ multiple, square, portrait }))} />}
      {filesToo && <Button icon="file" title="Choose file" onPress={() => run(() => pickDocuments({ type: types, multiple }))} />}
    </Sheet>
  ) : null
  return { open: () => (photos ? setOpen(true) : run(() => pickDocuments({ type: types, multiple }))), sheet }
}
