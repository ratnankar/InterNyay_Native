import { useApp } from '../../context/AppContext'
import api from '../../services/api'
import { getErrorMessage } from '../../utils/errorMessages'

export default function useRefreshHearing() {
  const { syncCaseNextHearing, syncCaseDisposal, bumpHearings, addToast } = useApp()
  return async c => {
    try {
      const res = await api.cases.refreshHearing(c.id)
      const dateChanged = res && res.nextHearing !== undefined && (res.nextHearing || null) !== (c.nextHearing || null)
      const statusChanged = res && res.status && res.status !== c.status
      if (dateChanged || statusChanged) syncCaseNextHearing(c.id, res.nextHearing, statusChanged ? { status: res.status, decisionDate: res.decisionDate || null } : {})
      syncCaseDisposal(c.id, res)
      bumpHearings(c.id)
      addToast(res?.message || 'Refreshed from eCourts')
    } catch (e) {
      addToast(getErrorMessage(e, 'Could not refresh from eCourts'), 'error')
    }
  }
}
