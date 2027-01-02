import { useEffect } from 'react'
import { router } from 'expo-router'
import { useApp } from '../context/AppContext'
import Drawer from '../shell/Drawer'
import MenuHandle from '../shell/MenuHandle'
import { useShell } from '../shell/ShellContext'
import CaseFormHost from './cases/CaseForm'
import CaseSheets from './cases/CaseSheets'
import Chat from './chat/Chat'
import AddClient from './clients/AddClient'
import UploadSheets from './documents/UploadSheets'

export default function Windows() {
  const { chat, setChat } = useShell()
  const { selectedClient, activeNav } = useApp()
  useEffect(() => {
    if (selectedClient && activeNav !== 'clients') router.push(`/clients/${selectedClient.id}`)
  }, [selectedClient])
  return (
    <>
      <MenuHandle />
      <CaseFormHost />
      <AddClient />
      <UploadSheets />
      <CaseSheets />
      <Chat open={chat} onClose={() => setChat(false)} />
      <Drawer />
    </>
  )
}
