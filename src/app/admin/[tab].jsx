import { useLocalSearchParams } from 'expo-router'
import { AdminPage } from '../../features/admin/AdminShell'

export default function AdminTab() {
  const { tab } = useLocalSearchParams()
  return <AdminPage id={tab} />
}
