const fs = require('fs')
const path = require('path')
const { withFinalizedMod } = require('expo/config-plugins')

const NAME = 'internyay_branding'
const STYLE = /<style name="Theme\.App\.SplashScreen"[^>]*>[\s\S]*?<\/style>/

module.exports = (config, { light, dark }) => withFinalizedMod(config, ['android', async mod => {
  const { projectRoot, platformProjectRoot } = mod.modRequest
  const res = path.join(platformProjectRoot, 'app/src/main/res')
  const found = fs.readFileSync(path.join(res, 'values/styles.xml'), 'utf8').match(STYLE)
  if (!found) throw new Error('Theme.App.SplashScreen style not found')
  const style = found[0].replace('</style>', `  <item name="android:windowSplashScreenBrandingImage">@drawable/${NAME}</item>\n  </style>`)
  fs.mkdirSync(path.join(res, 'values-v31'), { recursive: true })
  fs.writeFileSync(path.join(res, 'values-v31/internyay_splash.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  ${style}\n</resources>\n`)
  const art = { 'drawable-xxxhdpi': light, 'drawable-night-xxxhdpi': dark }
  Object.entries(art).filter(([, file]) => file).forEach(([folder, file]) => {
    fs.mkdirSync(path.join(res, folder), { recursive: true })
    fs.copyFileSync(path.join(projectRoot, file), path.join(res, folder, `${NAME}.png`))
  })
  return mod
}])
