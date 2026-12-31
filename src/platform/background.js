import * as BackgroundTask from 'expo-background-task'
import * as TaskManager from 'expo-task-manager'
import { loadCourts } from '../constants/courts'
import { cases } from '../services/api'
import { syncDevice } from './deviceSync'

const TASK = 'internyay-hearings'
const EVERY_MINUTES = 180

TaskManager.defineTask(TASK, async () => {
  if (!localStorage.getItem('internyay_token')) return BackgroundTask.BackgroundTaskResult.Success
  try {
    await loadCourts()
    let all = []
    for (let page = 0; page < 100; page++) {
      const res = await cases.list({ page, size: 200 })
      if (Array.isArray(res)) { all = res; break }
      all = all.concat(res?.content || [])
      if (res?.last || !res?.content?.length || page + 1 >= (res?.totalPages ?? 1)) break
    }
    await syncDevice(all)
    return BackgroundTask.BackgroundTaskResult.Success
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed
  }
})

export const startBackground = () => BackgroundTask.registerTaskAsync(TASK, { minimumInterval: EVERY_MINUTES }).catch(() => {})
export async function stopBackground() {
  if (await TaskManager.isTaskRegisteredAsync(TASK)) await BackgroundTask.unregisterTaskAsync(TASK)
}
