import { agendaOf, dropAgenda, saveAgenda } from './agenda'
import { clearReminders, scheduleReminders } from './reminders'
import { drawWidget } from './widget'

export async function syncDevice(cases) {
  const agenda = agendaOf(cases)
  saveAgenda(agenda)
  await Promise.all([scheduleReminders(agenda), drawWidget()])
}

export async function clearDevice() {
  dropAgenda()
  await Promise.all([clearReminders(), drawWidget()])
}
