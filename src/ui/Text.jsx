import { Fragment } from 'react'
import { Linking, Text as RNText } from 'react-native'
import { FONT, makeStyles, useColors } from './theme'

const useStyles = makeStyles(c => ({
  display: { fontFamily: FONT.headingBold, fontVariant: ['lining-nums'], fontSize: 27, lineHeight: 34, color: c.text },
  title: { fontFamily: FONT.headingBold, fontVariant: ['lining-nums'], fontSize: 21, lineHeight: 28, color: c.text },
  heading: { fontFamily: FONT.heading, fontVariant: ['lining-nums'], fontSize: 17, lineHeight: 23, color: c.text },
  subheading: { fontFamily: FONT.semi, fontSize: 16, lineHeight: 22, color: c.text },
  body: { fontFamily: FONT.body, fontSize: 15.5, lineHeight: 22, color: c.textMid },
  strong: { fontFamily: FONT.semi, fontSize: 15.5, lineHeight: 22, color: c.text },
  label: { fontFamily: FONT.semi, fontSize: 14, lineHeight: 19, color: c.textMid },
  small: { fontFamily: FONT.body, fontSize: 13.5, lineHeight: 19, color: c.muted },
  smallStrong: { fontFamily: FONT.semi, fontSize: 13.5, lineHeight: 19, color: c.textMid },
  error: { fontFamily: FONT.semi, fontSize: 13.5, lineHeight: 19, color: c.critical },
}))

export default function Text({ variant = 'body', color, center, style, children, ...rest }) {
  const s = useStyles()
  return (
    <RNText maxFontSizeMultiplier={1.4} {...rest} style={[s[variant], color && { color }, center && { textAlign: 'center' }, style]}>
      {children}
    </RNText>
  )
}

const LINK = /\b(?:https?:\/\/|www\.)[^\s<>"']+|[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}\b/gi
const BARE = /\b(?:https?:\/\/|www\.)[^\s<>"']+|\b(?:[a-z0-9-]+\.)+(?:gov\.in|nic\.in|co\.in|ac\.in|org\.in|in|com|org|net|edu)(?:\/[^\s<>"']*)?(?![a-z0-9@-])|[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}\b/gi
const TRAILING = /[.,;:!?)\]}]+$/

export function LinkText({ text, bare = false, ...rest }) {
  const c = useColors()
  const value = String(text ?? '')
  const parts = []
  let last = 0
  for (const match of value.matchAll(bare ? BARE : LINK)) {
    let found = match[0]
    const mail = /^[^\s/]+@[^\s/]+$/.test(found)
    if (!mail) found = found.replace(TRAILING, '')
    if (!found) continue
    if (match.index > last) parts.push(value.slice(last, match.index))
    const href = mail ? `mailto:${found}` : /^https?:\/\//i.test(found) ? found : `https://${found}`
    parts.push(<RNText key={match.index} style={{ color: c.onhold, textDecorationLine: 'underline' }} onPress={() => Linking.openURL(href)}>{found}</RNText>)
    last = match.index + found.length
  }
  if (last < value.length) parts.push(value.slice(last))
  return <Text {...rest}>{parts.map((p, i) => <Fragment key={i}>{p}</Fragment>)}</Text>
}
