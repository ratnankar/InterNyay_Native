import { forwardRef, useMemo, useRef, useState } from 'react'
import { FlatList, Pressable, ScrollView, Switch, TextInput, View } from 'react-native'
import { haptic } from '../utils/haptics'
import Button, { IconButton, Press } from './Button'
import Icon from './Icon'
import { Sheet } from './overlay'
import Text from './Text'
import { alpha, FONT, makeStyles, PAGE_PAD, radius, useColors, useLayout } from './theme'

const useStyles = makeStyles(c => ({
  field: { gap: 5 },
  labelRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 6 },
  box: { minHeight: 38, borderRadius: radius.md, borderWidth: 1, borderColor: c.input, backgroundColor: c.surfaceAlt, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 11, gap: 8 },
  boxCompact: { minHeight: 34, paddingHorizontal: 10, backgroundColor: c.surface, borderColor: c.line },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  inlineBox: { flex: 1 },
  opener: { flex: 1, minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 8 },
  openerCompact: { minHeight: 32 },
  valueCompact: { fontSize: 13.5, lineHeight: 18 },
  boxFocus: { borderColor: c.gold },
  boxError: { borderColor: c.critical },
  boxOff: { backgroundColor: c.surface2, opacity: 0.75 },
  boxTall: { alignItems: 'flex-start', paddingVertical: 4 },
  input: { flex: 1, fontFamily: FONT.body, fontSize: 14.5, color: c.text, paddingVertical: 4, minHeight: 36, outlineStyle: 'none' },
  value: { flex: 1, fontFamily: FONT.body, fontSize: 14.5, lineHeight: 20, color: c.text },
  placeholder: { color: c.faint },
  search: { minHeight: 36 },
  option: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: c.lineSoft },
  optionOn: { backgroundColor: c.goldTint },
  optionText: { flex: 1, gap: 1 },
  group: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6, backgroundColor: c.bg },
  sheetSearch: { paddingHorizontal: 16, paddingBottom: 10 },
  chip: { minHeight: 30, borderRadius: radius.pill, borderWidth: 1, borderColor: 'transparent', backgroundColor: c.surface2, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipTile: { minHeight: 28, paddingHorizontal: 10, borderColor: c.line, backgroundColor: c.surface },
  chipOn: { borderColor: c.dark ? c.gold : c.ink, backgroundColor: c.ink },
  chipGold: { backgroundColor: c.gold, borderColor: c.gold },
  chipDot: { width: 7, height: 7, borderRadius: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  strip: { marginHorizontal: -PAGE_PAD, flexGrow: 0 },
  stripBody: { paddingHorizontal: PAGE_PAD, gap: 6 },
  stripCard: { marginHorizontal: -13 },
  segments: { flexDirection: 'row', backgroundColor: c.surface2, borderRadius: radius.pill, padding: 3, gap: 3 },
  segment: { flex: 1, minHeight: 32, borderRadius: radius.pill, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segmentTight: { paddingHorizontal: 2 },
  segmentOn: { backgroundColor: c.ink },
  segmentsGold: { borderRadius: 10, borderWidth: 1, borderColor: c.line },
  segmentGold: { borderRadius: 8 },
  segmentGoldOn: { backgroundColor: '#d8b856' },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c.line },
  tab: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  tabOn: { borderBottomColor: c.gold },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  check: { width: 18, height: 18, borderRadius: 5, borderWidth: 1.4, borderColor: c.input, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface },
  checkOn: { backgroundColor: c.gold, borderColor: c.gold },
  round: { borderRadius: 12 },
  pins: { flexDirection: 'row', gap: 12, alignItems: 'center', alignSelf: 'center' },
  pin: { width: 44, height: 50, borderRadius: 12, borderWidth: 1.2, borderColor: c.input, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  pinOn: { borderColor: c.gold },
  hidden: { position: 'absolute', opacity: 0.01, top: 0, left: 0, right: 0, bottom: 0 },
}))

export function Field({ label, required, hint, error, side, children }) {
  const s = useStyles()
  const c = useColors()
  return (
    <View style={s.field}>
      {!!label && (
        <View style={s.labelRow}>
          <Text variant="label">{label}{required && <Text variant="label" color={c.critical}> *</Text>}</Text>
          {!!side && <Text variant="small">{side}</Text>}
        </View>
      )}
      {children}
      {error ? <Text variant="error" accessibilityLiveRegion="polite">{error}</Text> : hint ? <Text variant="small">{hint}</Text> : null}
    </View>
  )
}

export const Input = forwardRef(function Input({ label, required, hint, error, side, icon, prefix, right, multiline, rows = 3, secret, disabled, style, value, onChange, onChangeText, ...rest }, ref) {
  const s = useStyles()
  const c = useColors()
  const [focus, setFocus] = useState(false)
  const [shown, setShown] = useState(false)
  return (
    <Field label={label} required={required} hint={hint} error={error} side={side}>
      <View style={[s.box, multiline && s.boxTall, focus && s.boxFocus, !!error && s.boxError, disabled && s.boxOff, style]}>
        {icon && <Icon name={icon} size={16} color={c.muted} />}
        {prefix && <Text variant="strong">{prefix}</Text>}
        <TextInput
          ref={ref}
          accessibilityLabel={rest.accessibilityLabel || label || rest.placeholder}
          placeholderTextColor={c.faint}
          selectionColor={c.gold}
          value={value == null ? '' : String(value)}
          onChangeText={onChange || onChangeText}
          editable={!disabled}
          multiline={multiline}
          secureTextEntry={secret && !shown}
          autoCapitalize={secret ? 'none' : undefined}
          autoCorrect={secret ? false : undefined}
          textAlignVertical={multiline ? 'top' : 'center'}
          maxFontSizeMultiplier={1.3}
          {...rest}
          onFocus={e => { setFocus(true); rest.onFocus?.(e) }}
          onBlur={e => { setFocus(false); rest.onBlur?.(e) }}
          style={[s.input, multiline && { minHeight: rows * 20 + 16 }]}
        />
        {secret && <IconButton small icon={shown ? 'eye-off' : 'eye'} label={shown ? 'Hide password' : 'Show password'} onPress={() => setShown(v => !v)} />}
        {right}
      </View>
    </Field>
  )
})

export function SearchBar({ value, onChange, placeholder = 'Search…', autoFocus }) {
  const s = useStyles()
  return (
    <Input icon="search" value={value} onChange={onChange} placeholder={placeholder} autoCorrect={false} autoCapitalize="none" returnKeyType="search" autoFocus={autoFocus} style={s.search}
      right={value ? <IconButton small icon="close" label="Clear search" onPress={() => onChange('')} /> : null} />
  )
}

const toOptions = list => (list || []).map(o => (typeof o === 'object' && o !== null ? { ...o, value: o.value ?? o.label } : { value: o, label: String(o) }))

function OptionList({ title, options, value, onPick, onClose, searchable, multiple, allowCustom }) {
  const s = useStyles()
  const c = useColors()
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const rows = useMemo(() => {
    const shown = q ? options.filter(o => `${o.label} ${o.note || ''}`.toLowerCase().includes(q)) : options
    const out = []
    let last = null
    shown.forEach(o => {
      if (o.group && o.group !== last) out.push({ header: o.group })
      last = o.group
      out.push(o)
    })
    return out
  }, [options, q])
  const isOn = o => (multiple ? value.includes(o.value) : String(o.value) === String(value ?? ''))
  const withSearch = allowCustom || (searchable ?? options.length > 8)
  const custom = query.trim()
  return (
    <Sheet title={title} onClose={onClose} scroll={false} tall={withSearch}>
      {!!withSearch && <View style={s.sheetSearch}><SearchBar value={query} onChange={setQuery} placeholder={allowCustom ? 'Search or type your own' : 'Type to search'} /></View>}
      {allowCustom && !!custom && !options.some(o => o.label.toLowerCase() === q) && (
        <Pressable style={s.option} onPress={() => onPick({ value: custom, label: custom })}>
          <Icon name="plus" color={c.goldText} />
          <Text variant="strong">Use “{custom}”</Text>
        </Pressable>
      )}
      <FlatList
        data={rows}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(o, i) => (o.header ? `h-${o.header}-${i}` : `${o.group || ''}-${o.value}-${i}`)}
        initialNumToRender={20}
        style={{ flexShrink: 1 }}
        ListEmptyComponent={custom && allowCustom ? null : <Text center style={{ padding: 28 }}>No matches</Text>}
        renderItem={({ item: o }) => (o.header
          ? <View style={s.group}><Text variant="smallStrong" color={c.muted}>{o.header}</Text></View>
          : (
            <Pressable accessibilityRole={multiple ? 'checkbox' : 'radio'} accessibilityState={{ checked: isOn(o), disabled: !!o.disabled }} disabled={o.disabled}
              style={({ pressed }) => [s.option, (pressed || isOn(o)) && s.optionOn, o.disabled && { opacity: 0.45 }]} onPress={() => { haptic('snap'); onPick(o) }}>
              {!!o.icon && <Icon name={o.icon} color={c.muted} />}
              {!!o.color && <View style={[s.chipDot, { backgroundColor: o.color }]} />}
              <View style={s.optionText}>
                <Text variant={isOn(o) ? 'strong' : 'body'} color={c.text}>{o.label}</Text>
                {!!o.note && <Text variant="small">{o.note}</Text>}
              </View>
              {!!isOn(o) && <Icon name="check" color={c.goldText} />}
            </Pressable>
          ))}
      />
    </Sheet>
  )
}

export function Select({ label, required, hint, error, side, value, onChange, options, placeholder = 'Select', title, disabled, searchable, allowCustom, icon, compact, clearable, inline }) {
  const s = useStyles()
  const c = useColors()
  const { narrow } = useLayout()
  const [open, setOpen] = useState(false)
  const list = useMemo(() => toOptions(options), [options])
  const chosen = list.find(o => String(o.value) === String(value ?? ''))
  const text = chosen?.label ?? (value === '' || value == null ? '' : String(value))
  const canClear = clearable && !!text && !disabled
  const body = (
    <>
      <View style={[s.box, (compact || inline) && s.boxCompact, inline && s.inlineBox, !!error && s.boxError, disabled && s.boxOff]}>
        <Press onPress={() => setOpen(true)} disabled={disabled} scale={0.985} label={`${label || title || placeholder}${text ? `, ${text}` : ''}`} style={[s.opener, (compact || inline) && s.openerCompact]}>
          {!!(chosen?.icon || icon) && !(inline && narrow) && <Icon name={chosen?.icon || icon} size={15} color={c.muted} />}
          <Text style={[s.value, (compact || inline) && s.valueCompact, !text && s.placeholder]} numberOfLines={1}>{text || placeholder}</Text>
          {!canClear && <Icon name="chevron-down" size={17} color={c.muted} />}
        </Press>
        {!!canClear && <IconButton small icon="close" label={`Clear ${label || title || ''}`.trim()} onPress={() => onChange('')} />}
      </View>
      {open && (
        <OptionList title={title || label || placeholder} options={list} value={value} searchable={searchable} allowCustom={allowCustom}
          onClose={() => setOpen(false)} onPick={o => { setOpen(false); onChange(o.value) }} />
      )}
    </>
  )
  if (inline) return <View style={s.inline}><Text variant="smallStrong" color={c.text} style={{ fontSize: 12 }}>{label}:</Text>{body}</View>
  return <Field label={label} required={required} hint={hint} error={error} side={side}>{body}</Field>
}

export function MultiSelect({ label, value, onChange, options, placeholder = 'Select', summary }) {
  const s = useStyles()
  const c = useColors()
  const [open, setOpen] = useState(false)
  const list = useMemo(() => toOptions(options), [options])
  const text = summary || list.filter(o => value.includes(o.value)).map(o => o.label).join(', ')
  return (
    <Field label={label}>
      <Press onPress={() => setOpen(true)} scale={0.985} style={s.box} label={`${label}, ${text || placeholder}`}>
        <Text style={[s.value, !text && s.placeholder]} numberOfLines={2}>{text || placeholder}</Text>
        <Icon name="chevron-down" color={c.muted} />
      </Press>
      {open && (
        <OptionList title={label} multiple options={list} value={value} onClose={() => setOpen(false)}
          onPick={o => onChange(value.includes(o.value) ? value.filter(v => v !== o.value) : [...value, o.value])} />
      )}
    </Field>
  )
}

export function Chip({ label, count, active, color, icon, onPress, onRemove, filter, gold }) {
  const s = useStyles()
  const c = useColors()
  const tinted = active && color && !filter
  const solid = active && !tinted
  const ink = gold ? c.navy : c.onInk
  return (
    <Press onPress={onPress || onRemove} label={count == null ? label : `${label}, ${count}`} state={{ selected: !!active }} hitSlop={7}
      style={[s.chip, count != null && s.chipTile, solid && (gold ? s.chipGold : s.chipOn), tinted && { borderColor: color, backgroundColor: alpha(color, c.dark ? 0.24 : 0.1) }]}>
      {color && <View style={[s.chipDot, { backgroundColor: color }]} />}
      {icon && <Icon name={icon} size={14} color={solid ? (gold ? c.navy : c.goldLight) : c.muted} />}
      <Text variant="value" color={solid ? ink : active ? c.text : count != null ? c.muted : c.textMid} style={count != null && { fontSize: 12 }}>{label}</Text>
      {count != null && <Text variant="smallStrong" color={solid ? ink : c.text} style={{ fontFamily: FONT.bold, fontSize: 12 }}>{count}</Text>}
      {onRemove && <Icon name="close" size={13} color={solid ? c.onInk : c.muted} />}
    </Press>
  )
}

export function Chips({ options, value, onChange, filter, inCard, gold }) {
  const s = useStyles()
  const { wide } = useLayout()
  const chips = toOptions(options).map(o => <Chip key={String(o.value)} filter={filter} gold={gold} label={o.label} count={o.count} color={o.color} icon={o.icon} active={o.value === value} onPress={() => { haptic('snap'); onChange(o.value) }} />)
  if (filter && !wide) return <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={[s.strip, inCard && s.stripCard]} contentContainerStyle={s.stripBody}>{chips}</ScrollView>
  return <View style={s.chips}>{chips}</View>
}

export function Choices({ options, value, onChange, soft }) {
  const c = useColors()
  const picked = { borderColor: c.gold, backgroundColor: c.goldTint }
  return (
    <View style={{ flexDirection: 'row', gap: 7 }} accessibilityRole="tablist">
      {options.map(o => <Button key={o.value} fill role="tab" selected={o.value === value} kind={o.value === value && !soft ? 'gold' : 'outline'} style={o.value === value && soft ? picked : undefined} title={o.label} onPress={() => onChange(o.value)} />)}
    </View>
  )
}

export function Segmented({ options, value, onChange, disabled, label, clearable, gold }) {
  const s = useStyles()
  const c = useColors()
  const { narrow } = useLayout()
  const tight = options.length > 3
  return (
    <Field label={label}>
      <View style={[s.segments, gold && s.segmentsGold]} accessibilityRole="tablist">
        {toOptions(options).map(o => {
          const on = o.value === value
          return (
            <Pressable key={String(o.value)} accessibilityRole="tab" accessibilityState={{ selected: on, disabled: !!disabled }} disabled={disabled}
              onPress={() => { if (!on || clearable) { haptic('snap'); onChange(o.value) } }} style={[s.segment, tight && s.segmentTight, on && s.segmentOn, gold && s.segmentGold, gold && on && s.segmentGoldOn, on && o.color && { backgroundColor: alpha(o.color, c.dark ? 0.28 : 0.14) }]}>
              {!!o.icon && <Icon name={o.icon} size={15} color={on ? c.goldLight : c.muted} />}
              <Text variant="value" center numberOfLines={tight ? 1 : 2} adjustsFontSizeToFit={tight} minimumFontScale={0.8} color={on ? o.color || (gold ? c.navy : c.onInk) : c.textMid} style={{ fontSize: tight && narrow ? 12 : 13 }}>{o.label.replace(/\//g, '/\u200b')}</Text>
            </Pressable>
          )
        })}
      </View>
    </Field>
  )
}

export function Tabs({ options, value, onChange }) {
  const s = useStyles()
  const c = useColors()
  return (
    <View style={s.tabs} accessibilityRole="tablist">
      {toOptions(options).map(o => {
        const on = o.value === value
        return (
          <Pressable key={String(o.value)} accessibilityRole="tab" accessibilityState={{ selected: on }} hitSlop={{ top: 4, bottom: 4 }}
            onPress={() => { if (!on) { haptic('snap'); onChange(o.value) } }} style={[s.tab, on && s.tabOn]}>
            <Text variant={on ? 'label' : 'value'} color={on ? c.text : c.muted}>{o.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

export function Toggle({ label, note, checked, onChange, disabled }) {
  const s = useStyles()
  const c = useColors()
  return (
    <Pressable style={s.toggle} disabled={disabled} onPress={() => { haptic('snap'); onChange(!checked) }} accessibilityRole="switch" accessibilityState={{ checked, disabled: !!disabled }} accessibilityLabel={label}>
      <View style={{ flex: 1 }}>
        <Text variant="strong">{label}</Text>
        {!!note && <Text variant="small">{note}</Text>}
      </View>
      <View pointerEvents="none">
        <Switch value={!!checked} disabled={disabled} trackColor={{ false: c.input, true: c.gold }} thumbColor="#ffffff" ios_backgroundColor={c.input} activeThumbColor="#ffffff" />
      </View>
    </Pressable>
  )
}

export function Check({ label, checked, onChange, round, children }) {
  const s = useStyles()
  return (
    <Pressable style={s.toggle} hitSlop={4} onPress={() => { haptic('snap'); onChange(!checked) }}
      accessibilityRole={round ? 'radio' : 'checkbox'} accessibilityState={{ checked: !!checked }} accessibilityLabel={label}>
      <View style={[s.check, round && s.round, checked && s.checkOn]}>{checked && <Icon name="check" size={13} color="#0a1628" />}</View>
      {children || (!!label && <Text style={{ flex: 1 }}>{label}</Text>)}
    </Pressable>
  )
}

const PIN_LENGTH = 4

export function PinInput({ value = '', onChange, onComplete, disabled, autoFocus, label = 'PIN' }) {
  const s = useStyles()
  const c = useColors()
  const ref = useRef(null)
  const [focus, setFocus] = useState(false)
  const [shown, setShown] = useState(false)
  function change(text) {
    const next = text.replace(/\D/g, '').slice(0, PIN_LENGTH)
    onChange(next)
    if (next.length === PIN_LENGTH && next !== value) onComplete?.(next)
  }
  return (
    <View style={s.pins}>
      <View style={s.pins}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <View key={i} style={[s.pin, focus && i === Math.min(value.length, PIN_LENGTH - 1) && s.pinOn]}>
            <Text variant="title">{value[i] ? (shown ? value[i] : '•') : ''}</Text>
          </View>
        ))}
        <TextInput ref={ref} style={s.hidden} value={value} onChangeText={change} keyboardType="number-pad" maxLength={PIN_LENGTH} editable={!disabled} autoFocus={autoFocus}
          accessibilityLabel={label} caretHidden secureTextEntry autoComplete="off" onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} />
      </View>
      <IconButton small icon={shown ? 'eye-off' : 'eye'} label={shown ? 'Hide PIN' : 'Show PIN'} onPress={() => setShown(v => !v)} color={c.muted} />
    </View>
  )
}
