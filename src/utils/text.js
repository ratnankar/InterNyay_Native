export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export const pad2 = n => String(n).padStart(2, '0')

export const naturalOrder = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })

export const cleanCnr = text => String(text || '').toUpperCase().replace(/[\s-]/g, '')

export const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
