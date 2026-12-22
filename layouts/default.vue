<template>
  <div class="w-full layout-wrapper bg-bg">
    <app-appbar />
    <div id="content" class="overflow-hidden relative" :class="isPlayerOpen ? 'playerOpen' : ''">
      <Nuxt :key="`${currentLang}_${activeProfileKey}`" />
    </div>
    <app-audio-player-container ref="streamContainer" />
    <modals-libraries-modal />
    <modals-profile-switcher-modal />
    <modals-playlists-add-create-modal />
    <modals-select-local-folder-modal />
    <modals-rssfeeds-rss-feed-modal />
    <app-side-drawer :key="currentLang" />
    <readers-reader />
  </div>
</template>

<script>
import { CapacitorHttp } from '@capacitor/core'
import { AbsDatabase, AbsLogger } from '@/plugins/capacitor'
import { saveMobileProfileMeta } from '@/plugins/profiles'

export default {
  data() {
    return {
      inittingLibraries: false,
      initLibrariesSeq: 0,
      hasMounted: false,
      disconnectTime: 0,
      socketDisconnectedTime: 0,
      timeLostFocus: 0,
      currentLang: null,
      onProfileSwitchedListener: null
    }
  },
  watch: {
    networkConnected: {
      handler(newVal, oldVal) {
        if (!this.hasMounted) {
          // watcher runs before mount, handling libraries/connection should be handled in mount
          return
        }
        if (newVal) {
          console.log(`[default] network connected changed ${oldVal} -> ${newVal}`)
          if (!this.user) {
            this.attemptConnection()
          } else if (!this.currentLibraryId) {
            this.initLibraries()
          } else {
            var timeSinceDisconnect = Date.now() - this.disconnectTime
            if (timeSinceDisconnect > 5000) {
              console.log('[default] Time since disconnect was', timeSinceDisconnect, 'sync with server')
              setTimeout(() => {
                this.syncLocalSessions(false)
              }, 4000)
            }
          }
        } else {
          console.log(`[default] lost network connection`)
          this.disconnectTime = Date.now()
        }
      }
    },
    networkConnectionType: {
      handler(newVal, oldVal) {
        if (!this.hasMounted || !oldVal || !newVal || oldVal === newVal || newVal === 'none' || oldVal === 'none') {
          return
        }
        // LTE<->Wi-Fi swaps keep networkConnected=true, so the boolean watcher above
        // never fires. Recover explicitly after the new route has had a moment to settle.
        console.log(`[default] network type changed ${oldVal} -> ${newVal}, recovering connection`)
        setTimeout(() => {
          if (!this.networkConnected) return
          if (!this.user) {
            this.attemptConnection()
          } else {
            this.$socket.reconnect()
            setTimeout(() => {
              this.syncLocalSessions(false)
            }, 4000)
          }
        }, 1500)
      }
    },
    socketConnected: {
      handler(newVal, oldVal) {
        if (!this.hasMounted) {
          // watcher runs before mount, handling libraries/connection should be handled in mount
          return
        }
        if (newVal) {
          // if we havent been receiving socket events then external progress updates may have been missed
          const timeSinceDisconnect = Date.now() - this.socketDisconnectedTime
          if (timeSinceDisconnect > 30000 && this.isPlayerOpen) {
            console.log('[default] socket reconnected after ' + timeSinceDisconnect + 'ms and player is open, triggering server media progress sync')
            // used for triggering a server media progress sync if local media item is open in player
            this.$eventBus.$emit('socket-reconnected')
          } else {
            console.log('[default] socket reconnected after ' + timeSinceDisconnect + 'ms')
          }
        } else {
          console.log('[default] socket disconnected')
          this.socketDisconnectedTime = Date.now()
        }
      }
    },
    user(newVal, oldVal) {
      if (!newVal && oldVal) {
        this.$branding.reset()
      }
    }
  },
  computed: {
    isPlayerOpen() {
      return this.$store.getters['getIsPlayerOpen']
    },
    routeName() {
      return this.$route.name
    },
    networkConnected() {
      return this.$store.state.networkConnected
    },
    networkConnectionType() {
      return this.$store.state.networkConnectionType
    },
    socketConnected() {
      return this.$store.state.socketConnected
    },
    user() {
      return this.$store.state.user.user
    },
    activeUserId() {
      return this.user?.id || ''
    },
    activeProfileKey() {
      const cfgId = this.$store.state.user.serverConnectionConfig?.id || ''
      return `${this.activeUserId}_${cfgId}`
    },
    currentLibraryId() {
      return this.$store.state.libraries.currentLibraryId
    },
    currentLibraryName() {
      return this.$store.getters['libraries/getCurrentLibraryName']
    },
    attemptingConnection: {
      get() {
        return this.$store.state.attemptingConnection
      },
      set(val) {
        this.$store.commit('setAttemptingConnection', val)
      }
    }
  },
  methods: {
    initialStream(stream) {
      if (this.$refs.streamContainer?.audioPlayerReady) {
        this.$refs.streamContainer.streamOpen(stream)
      }
    },
    async loadSavedSettings() {
      const userSavedServerSettings = await this.$localStore.getServerSettings()
      if (userSavedServerSettings) {
        this.$store.commit('setServerSettings', userSavedServerSettings)
      }

      await this.$store.dispatch('user/loadUserSettings')
    },
    async attemptConnection() {
      console.warn('[default] attemptConnection')
      if (!this.networkConnected) {
        console.warn('[default] No network connection')
        AbsLogger.info({ tag: 'default', message: 'attemptConnection: No network connection' })
        return
      }
      if (this.attemptingConnection) {
        return
      }
      this.attemptingConnection = true

      const deviceData = await this.$db.getDeviceData()
      let serverConfig = null
      if (deviceData) {
        this.$store.commit('globals/setHapticFeedback', deviceData.deviceSettings?.hapticFeedback)

        if (deviceData.lastServerConnectionConfigId && deviceData.serverConnectionConfigs.length) {
          serverConfig = deviceData.serverConnectionConfigs.find((scc) => scc.id == deviceData.lastServerConnectionConfigId)
        }
      }

      if (!serverConfig) {
        // No last server config set
        this.attemptingConnection = false
        AbsLogger.info({ tag: 'default', message: 'attemptConnection: No last server config set' })
        return
      }

      AbsLogger.info({ tag: 'default', message: `attemptConnection: Got server config, attempt authorize (${serverConfig.name})` })

      const nativeHttpOptions = {
        headers: {
          Authorization: `Bearer ${serverConfig.token}`
        },
        connectTimeout: 6000,
        serverConnectionConfig: serverConfig
      }
      // Retry briefly: an authorize issued during an LTE/Wi-Fi swap can fail while
      // DNS/routes are still settling even though the server is reachable moments later.
      let authRes = false
      const authRetryDelays = [0, 1000, 2500, 5000]
      for (let attempt = 0; attempt < authRetryDelays.length; attempt++) {
        if (authRetryDelays[attempt]) {
          await new Promise((resolve) => setTimeout(resolve, authRetryDelays[attempt]))
        }
        if (!this.networkConnected) break
        authRes = await this.$nativeHttp.post(`${serverConfig.address}/api/authorize`, null, nativeHttpOptions).catch((error) => {
          AbsLogger.error({ tag: 'default', message: `attemptConnection: Server auth failed (${serverConfig.name}) attempt ${attempt + 1}` })
          return false
        })
        if (authRes) break
      }

      if (!authRes) {
        this.attemptingConnection = false
        return
      }

      const { user, userDefaultLibraryId, serverSettings, ereaderDevices } = authRes
      this.$store.commit('setServerSettings', serverSettings)
      this.$store.commit('libraries/setEReaderDevices', ereaderDevices)

      if (this.$isValidVersion(serverSettings.version, '2.26.0')) {
        // Check if the server is using the new JWT auth and is still using an old token in the server config
        // If so, redirect to /connect and request to re-login
        if (serverConfig.token === user.token || user.isOldToken) {
          this.attemptingConnection = false
          AbsLogger.info({ tag: 'default', message: `attemptConnection: Server is using new JWT auth but config is still using an old token (server version: ${serverSettings.version}) (${serverConfig.name})` })
          // Clear last server config
          await this.$store.dispatch('user/logout')
          this.$router.push(`/connect?error=oldAuthToken&serverConnectionConfigId=${serverConfig.id}`)
          return
        }

        // Token may have been refreshed during the authorize call so refetch from store
        serverConfig.token = this.$store.getters['user/getToken'] || serverConfig.token
      }

      // Set library - Use last library if set and available to this user, fallback to default user library
      const lastLibraryId = await this.$localStore.getLastLibraryId()
      const canAccessLastLibrary = lastLibraryId && (user.permissions?.accessAllLibraries || (user.librariesAccessible || []).includes(lastLibraryId))
      if (canAccessLastLibrary) {
        this.$store.commit('libraries/setCurrentLibrary', lastLibraryId)
      } else if (userDefaultLibraryId) {
        this.$store.commit('libraries/setCurrentLibrary', userDefaultLibraryId)
      }
      serverConfig.version = serverSettings.version
      const serverConnectionConfig = await this.$db.setServerConnectionConfig(serverConfig)

      this.$store.commit('user/setUser', user)
      this.$store.commit('user/setAccessToken', serverConnectionConfig.token)
      this.$store.commit('user/setServerConnectionConfig', serverConnectionConfig)
      saveMobileProfileMeta(serverConnectionConfig.id, user)
      this.$branding.applyFromServerSettings(serverSettings, serverConnectionConfig.address, user)

      this.$socket.connect(serverConnectionConfig.address, serverConnectionConfig.token)

      AbsLogger.info({ tag: 'default', message: `attemptConnection: Successful connection to last saved server config (${serverConnectionConfig.name})` })
      await this.initLibraries()
      this.attemptingConnection = false
    },
    itemRemoved(libraryItem) {
      if (this.$route.name.startsWith('item')) {
        if (this.$route.params.id === libraryItem.id) {
          this.$router.replace(`/bookshelf`)
        }
      }
    },
    socketConnectionFailed(err) {
      this.$toast.error('Socket connection error: ' + err.message)
    },
    async initLibraries() {
      const seq = ++this.initLibrariesSeq
      this.inittingLibraries = true
      try {
        await this.$store.dispatch('libraries/load')
        if (seq !== this.initLibrariesSeq) return

        if (this.currentLibraryId) {
          AbsLogger.info({ tag: 'default', message: `initLibraries loading library ${this.currentLibraryName || this.currentLibraryId}` })
          await this.$store.dispatch('libraries/fetch', this.currentLibraryId)
          if (seq !== this.initLibrariesSeq) return
        }
        this.$eventBus.$emit('library-changed', this.currentLibraryId)
      } catch (error) {
        console.error('[default] initLibraries failed', error)
      } finally {
        if (seq === this.initLibrariesSeq) {
          this.inittingLibraries = false
        }
      }
    },
    async syncLocalSessions(isFirstSync) {
      if (!this.user) {
        console.log('[default] No need to sync local sessions - not connected to server')
        return
      }

      AbsLogger.info({ tag: 'default', message: 'Calling syncLocalSessions' })
      const response = await this.$db.syncLocalSessionsWithServer(isFirstSync)
      if (response?.error) {
        await AbsLogger.error({ tag: 'default', message: `syncLocalSessions: Failed to sync local sessions: ${response.error}` })
      } else {
        await AbsLogger.info({ tag: 'default', message: 'syncLocalSessions: Successfully synced local sessions' })
        // Reload local media progresses
        await this.$store.dispatch('globals/loadLocalMediaProgress')
      }
    },
    userUpdated(user) {
      if (this.user?.id == user.id) {
        this.$store.commit('user/setUser', user)
        if (this.$store.state.serverSettings) {
          this.$branding.reapplyFromStore()
        }
      }
    },
    async userMediaProgressUpdated(payload) {
      const prog = payload.data // MediaProgress
      await AbsLogger.info({ tag: 'default', message: `userMediaProgressUpdate: Received updated media progress for current user from socket event. Media item id ${payload.id}` })
      const mediaProgressId = payload.id
      const itemLabel = `${prog.libraryItemId}${prog.episodeId ? ` episodeId: ${prog.episodeId}` : ''}`

      // Check if this media item is currently open in the player, paused, and this progress update is coming from a different session
      const isMediaOpenInPlayer = this.$store.getters['getIsMediaStreaming'](prog.libraryItemId, prog.episodeId)
      if (isMediaOpenInPlayer && this.$store.getters['getCurrentPlaybackSessionId'] !== payload.sessionId && !this.$store.state.playerIsPlaying) {
        await AbsLogger.info({ tag: 'default', message: `userMediaProgressUpdate: Updating paused player playback time to ${payload.data.currentTime} (${itemLabel}, mediaProgressId: ${mediaProgressId})` })
        this.$eventBus.$emit('playback-time-update', payload.data.currentTime)
      }

      // Get local media progress if exists
      const localProg = await this.$db.getLocalMediaProgressForServerItem({ libraryItemId: prog.libraryItemId, episodeId: prog.episodeId })

      let newLocalMediaProgress = null
      // Progress update is more recent then local progress
      if (localProg && localProg.lastUpdate < prog.lastUpdate) {
        if (localProg.currentTime == prog.currentTime && localProg.isFinished == prog.isFinished) {
          await AbsLogger.info({ tag: 'default', message: `userMediaProgressUpdate: server lastUpdate is more recent but progress is up-to-date (${itemLabel}, mediaProgressId: ${mediaProgressId}, server lastUpdate=${prog.lastUpdate} > local lastUpdate=${localProg.lastUpdate})` })
          return
        }

        // Server progress is more up-to-date
        await AbsLogger.info({ tag: 'default', message: `userMediaProgressUpdate: Syncing server progress to local (${itemLabel}, mediaProgressId: ${mediaProgressId}, server lastUpdate=${prog.lastUpdate} > local lastUpdate=${localProg.lastUpdate})` })
        const syncPayload = {
          localMediaProgressId: localProg.id,
          mediaProgress: prog
        }
        newLocalMediaProgress = await this.$db.syncServerMediaProgressWithLocalMediaProgress(syncPayload)
      } else if (!localProg) {
        // Check if local library item exists
        //   local media progress may not exist yet if it hasn't been played
        const localLibraryItem = await this.$db.getLocalLibraryItemByLId(prog.libraryItemId)
        if (localLibraryItem) {
          if (prog.episodeId) {
            // If episode check if local episode exists
            const lliEpisodes = localLibraryItem.media.episodes || []
            const localEpisode = lliEpisodes.find((ep) => ep.serverEpisodeId === prog.episodeId)
            if (localEpisode) {
              // Add new local media progress
              const syncPayload = {
                localLibraryItemId: localLibraryItem.id,
                localEpisodeId: localEpisode.id,
                mediaProgress: prog
              }
              newLocalMediaProgress = await this.$db.syncServerMediaProgressWithLocalMediaProgress(syncPayload)
            }
          } else {
            // Add new local media progress
            const syncPayload = {
              localLibraryItemId: localLibraryItem.id,
              mediaProgress: prog
            }
            newLocalMediaProgress = await this.$db.syncServerMediaProgressWithLocalMediaProgress(syncPayload)
          }
        } else {
          console.log(`[default] userMediaProgressUpdate no local media progress or lli found for this server item ${prog.id}`)
        }
      }

      if (newLocalMediaProgress?.id) {
        await AbsLogger.info({ tag: 'default', message: `userMediaProgressUpdate: Local media progress updated (${itemLabel}, localId: ${newLocalMediaProgress.id})` })
        this.$store.commit('globals/updateLocalMediaProgress', newLocalMediaProgress)
      }
    },
    async visibilityChanged() {
      if (document.visibilityState === 'visible') {
        const elapsedTimeOutOfFocus = Date.now() - this.timeLostFocus
        console.log(`✅ [default] device visibility: has focus (${elapsedTimeOutOfFocus}ms out of focus)`)
        // If device out of focus for more than 30s then reload local media progress
        if (elapsedTimeOutOfFocus > 30000) {
          console.log(`✅ [default] device visibility: reloading local media progress`)
          // Reload local media progresses
          await this.$store.dispatch('globals/loadLocalMediaProgress')
        }
        if (document.visibilityState === 'visible') {
          this.$eventBus.$emit('device-focus-update', true)
        }
      } else {
        console.log('⛔️ [default] device visibility: does NOT have focus')
        this.timeLostFocus = Date.now()
        this.$eventBus.$emit('device-focus-update', false)
      }
    },
    changeLanguage(code) {
      console.log('Changed lang', code)
      this.currentLang = code
      document.documentElement.lang = code
    },
    async onProfileSwitched() {
      // Navigate back to Home first so item/library views from the previous profile don't fire forbidden fetches
      if (this.$route.path !== '/bookshelf') {
        await this.$router.replace('/bookshelf').catch(() => {})
      }
      await this.initLibraries()
      await this.syncLocalSessions(false)
    },
    async onNativeProfileSwitched(payload) {
      const targetConfigId = payload?.serverConnectionConfigId
      if (!targetConfigId) return
      if (this.$store.state.user.serverConnectionConfig?.id === targetConfigId) return
      AbsLogger.info({ tag: 'default', message: `onNativeProfileSwitched: Syncing UI to profile ${targetConfigId}` })
      const dd = await this.$db.getDeviceData()
      if (!dd) return
      this.$store.commit('setDeviceData', dd)
      const targetConfig = (dd.serverConnectionConfigs || []).find((c) => c.id === targetConfigId)
      if (!targetConfig) return
      try {
        await this.$store.dispatch('user/switchProfile', { config: targetConfig, fromNativeSwitch: true })
      } catch (err) {
        AbsLogger.error({ tag: 'default', message: `onNativeProfileSwitched failed: ${err?.message || err}` })
      }
    }
  },
  async mounted() {
    this.$eventBus.$on('change-lang', this.changeLanguage)
    this.$eventBus.$on('profile-switched', this.onProfileSwitched)
    document.addEventListener('visibilitychange', this.visibilityChanged)
    if (AbsDatabase?.addListener) {
      this.onProfileSwitchedListener = await AbsDatabase.addListener('onProfileSwitched', this.onNativeProfileSwitched)
    }

    this.$socket.on('user_updated', this.userUpdated)
    this.$socket.on('user_media_progress_updated', this.userMediaProgressUpdated)

    if (this.$store.state.isFirstLoad) {
      AbsLogger.info({ tag: 'default', message: `mounted: initializing first load (${this.$platform} v${this.$config.version})` })
      this.$store.commit('setIsFirstLoad', false)

      this.loadSavedSettings()

      const deviceData = await this.$db.getDeviceData()
      this.$store.commit('setDeviceData', deviceData)

      this.$setOrientationLock(this.$store.getters['getOrientationLockSetting'])

      await this.$store.dispatch('setupNetworkListener')

      if (this.$store.state.user.serverConnectionConfig) {
        AbsLogger.info({ tag: 'default', message: `mounted: Server connected, init libraries (${this.$store.getters['user/getServerConfigName']})` })
        this.$branding.applyFromServerSettings(this.$store.state.serverSettings, this.$store.state.user.serverConnectionConfig.address, this.$store.state.user.user)
        await this.initLibraries()
      } else {
        AbsLogger.info({ tag: 'default', message: `mounted: Server not connected, attempt connection` })
        await this.attemptConnection()
      }

      await this.syncLocalSessions(true)

      this.hasMounted = true

      AbsLogger.info({ tag: 'default', message: 'mounted: fully initialized' })
      this.$eventBus.$emit('abs-ui-ready')
    }
  },
  beforeDestroy() {
    this.$eventBus.$off('change-lang', this.changeLanguage)
    this.$eventBus.$off('profile-switched', this.onProfileSwitched)
    this.onProfileSwitchedListener?.remove()
    document.removeEventListener('visibilitychange', this.visibilityChanged)
    this.$socket.off('user_updated', this.userUpdated)
    this.$socket.off('user_media_progress_updated', this.userMediaProgressUpdated)
  }
}
</script>
