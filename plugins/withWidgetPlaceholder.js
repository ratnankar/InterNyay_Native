const fs = require('fs')
const path = require('path')
const { withDangerousMod } = require('expo/config-plugins')

const HEAD = '<?xml version="1.0" encoding="utf-8"?>'

const picture = (name, visibility) => `    <ImageView
        android:id="@+id/rn_widget_image_${name}"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:background="@android:color/transparent"
        android:scaleType="fitCenter"
        android:visibility="${visibility}" />`

const layer = name => `    <FrameLayout
        android:id="@+id/rn_widget_${name}_container"
        android:layout_width="match_parent"
        android:layout_height="match_parent" />`

const layout = night => `${HEAD}
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@android:id/background"
    android:layout_width="match_parent"
    android:layout_height="match_parent">

    <TextView
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:background="@drawable/internyay_widget_card"
        android:gravity="center"
        android:padding="16dp"
        android:text="@string/internyay_widget_waiting"
        android:textColor="@color/internyay_widget_text"
        android:textSize="14sp" />

${picture('light', night ? 'gone' : 'visible')}

${picture('dark', night ? 'visible' : 'gone')}

${layer('clickable')}

${layer('collection')}
</FrameLayout>
`

const colors = (back, text) => `${HEAD}
<resources>
    <color name="internyay_widget_back">${back}</color>
    <color name="internyay_widget_text">${text}</color>
</resources>
`

const FILES = {
  'layout/rn_widget.xml': layout(false),
  'layout-night/rn_widget.xml': layout(true),
  'drawable/internyay_widget_card.xml': `${HEAD}
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="@color/internyay_widget_back" />
    <corners android:radius="22dp" />
</shape>
`,
  'values/internyay_widget_colors.xml': colors('#ffffff', '#0a1628'),
  'values-night/internyay_widget_colors.xml': colors('#101b30', '#ffffff'),
  'values/internyay_widget_text.xml': `${HEAD}
<resources>
    <string name="internyay_widget_waiting" translatable="false">InterNyay hearings\\nOpen the app to load them</string>
</resources>
`,
}

module.exports = config => withDangerousMod(config, ['android', async dangerous => {
  const res = path.join(dangerous.modRequest.platformProjectRoot, 'app/src/main/res')
  Object.entries(FILES).forEach(([name, text]) => {
    const file = path.join(res, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, text)
  })
  return dangerous
}])
