import { useState } from 'react'
import { joinSpecializations, parseSpecializations, SPEC_MAX_LENGTH, SPECIALIZATION_OTHER, SPECIALIZATIONS } from '../../constants/specializations'
import { useOptionsVersion } from '../../constants/optionsStore'
import { Button, Input, MultiSelect, Row } from '../../ui'

export default function SpecializationField({ value, onChange }) {
  useOptionsVersion()
  const [custom, setCustom] = useState('')
  const [other, setOther] = useState(false)
  const chosen = parseSpecializations(value)
  const options = [...new Set([...SPECIALIZATIONS, ...chosen]), SPECIALIZATION_OTHER].map(v => ({ value: v, label: v === SPECIALIZATION_OTHER ? 'Other (type your own)' : v }))
  function change(next) {
    if (next.includes(SPECIALIZATION_OTHER)) { setOther(true); return }
    const text = joinSpecializations(next)
    if (text.length <= SPEC_MAX_LENGTH) onChange(text)
  }
  function add() {
    if (!custom.trim()) return
    change([...chosen, custom.trim()])
    setCustom('')
    setOther(false)
  }
  return (
    <>
      <MultiSelect label="Specialization" value={chosen} onChange={change} options={options} placeholder="Select one or more" summary={chosen.join(', ')} />
      {other && (
        <Row>
          <Input value={custom} onChange={setCustom} placeholder="Type a specialization" autoFocus onSubmitEditing={add} style={{ flex: 1, minWidth: 220 }} />
          <Button title="Add" small kind="gold" onPress={add} />
        </Row>
      )}
    </>
  )
}
