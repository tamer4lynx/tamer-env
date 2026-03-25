import { pluginTamerEnv } from './src/plugin.js'

export default {
  tamerEnv: pluginTamerEnv({
    defineFromEnv: {
      __GOOGLE_CLIENT_ID__: 'GOOGLE_CLIENT_ID',
      __GOOGLE_CLIENT_SECRET__: 'GOOGLE_CLIENT_SECRET',
    },
  }),
}
