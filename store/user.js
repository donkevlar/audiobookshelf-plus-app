import { Browser } from '@capacitor/browser'
import { AbsLogger } from '@/plugins/capacitor'
import { CapacitorHttp } from '@capacitor/core'
import { saveMobileProfileMeta } from '@/plugins/profiles'

export const state = () => ({
  user: null,
  accessToken: null,
  serverConnectionConfig: null,
  settings: {
    mobileOrderBy: 'addedAt',
    mobileOrderDesc: true,
    mobileFilterBy: 'all',
    playbackRate: 1,
    collapseSeries: false,
    collapseBookSeries: false,
    podcastEpisodesOrderBy: 'publishedAt',
    podcastEpisodesOrderDesc: null,
    podcastEpisodesFilterBy: 'incomplete'
  }
})

export const getters = {
  getIsRoot: (state) => state.user && state.user.type === 'root',
  getIsAdminOrUp: (state) => state.user && (state.user.type === 'admin' || state.user.type === 'root'),
  getToken: (state) => {
    return state.accessToken || null
  },
  getServerConnectionConfigId: (state) => {
    return state.serverConnectionConfig?.id || null
  },
  getServerAddress: (state) => {
    return state.serverConnectionConfig?.address || null
  },
  getServerConfigName: (state) => {
    return state.serverConnectionConfig?.name || null
  },
  getUserMediaProgress:
    (state) =>
    (libraryItemId, episodeId = null) => {
      if (!state.user?.mediaProgress) return null
      return state.user.mediaProgress.find((li) => {
        if (episodeId && li.episodeId !== episodeId) return false
        return li.libraryItemId == libraryItemId
      })
    },
  getUserBookmarksForItem: (state) => (libraryItemId) => {
    if (!state?.user?.bookmarks) return []
    return state.user.bookmarks.filter((bm) => bm.libraryItemId === libraryItemId)
  },
  getUserSetting: (state) => (key) => {
    return state.settings?.[key] ?? null
  },
  getUserCanUpdate: (state) => {
    return !!state.user?.permissions?.update
  },
  getUserCanDelete: (state) => {
    return !!state.user?.permissions?.delete
  },
  getUserCanDownload: (state) => {
    return !!state.user?.permissions?.download
  },
  getUserCanAccessExplicitContent: (state) => {
    return !!state.user?.permissions?.accessExplicitContent
  },
  getUserCanAccessEpub3ReadAlong: (state) => {
    if (!state.user) return true
    if (state.user.type === 'root') return true
    return state.user.permissions?.epub3ReadAlong !== false
  }
}

export const actions = {
  // When changing libraries make sure sort and filter is still valid
  checkUpdateLibrarySortFilter({ state, dispatch, commit }, mediaType) {
    const settingsUpdate = {}
    if (mediaType == 'podcast') {
      if (state.settings.mobileOrderBy == 'media.metadata.authorName' || state.settings.mobileOrderBy == 'media.metadata.authorNameLF') {
        settingsUpdate.mobileOrderBy = 'media.metadata.author'
      }
      if (state.settings.mobileOrderBy == 'media.duration') {
        settingsUpdate.mobileOrderBy = 'media.numTracks'
      }
      if (state.settings.mobileOrderBy == 'media.metadata.publishedYear') {
        settingsUpdate.mobileOrderBy = 'media.metadata.title'
      }
      const invalidFilters = ['series', 'authors', 'narrators', 'languages', 'progress', 'issues', 'ebooks', 'read-along']
      const filterByFirstPart = (state.settings.mobileFilterBy || '').split('.').shift()
      if (invalidFilters.includes(filterByFirstPart)) {
        settingsUpdate.mobileFilterBy = 'all'
      }
    } else {
      if (state.settings.mobileOrderBy == 'media.metadata.author') {
        settingsUpdate.mobileOrderBy = 'media.metadata.authorName'
      }
      if (state.settings.mobileOrderBy == 'media.numTracks') {
        settingsUpdate.mobileOrderBy = 'media.duration'
      }
    }
    if (Object.keys(settingsUpdate).length) {
      dispatch('updateUserSettings', settingsUpdate)
    }
  },
  async updateUserSettings({ state, commit }, payload) {
    if (!payload) return false

    let hasChanges = false
    const existingSettings = { ...state.settings }
    for (const key in existingSettings) {
      if (payload[key] !== undefined && existingSettings[key] !== payload[key]) {
        hasChanges = true
        existingSettings[key] = payload[key]
      }
    }
    if (hasChanges) {
      commit('setSettings', existingSettings)
      await this.$localStore.setUserSettings(existingSettings)
      this.$eventBus.$emit('user-settings', state.settings)
    }
  },
  async loadUserSettings({ state, commit }) {
    const userSettingsFromLocal = await this.$localStore.getUserSettings()

    if (userSettingsFromLocal) {
      const userSettings = { ...state.settings }
      for (const key in userSettings) {
        if (userSettingsFromLocal[key] !== undefined) {
          userSettings[key] = userSettingsFromLocal[key]
        }
      }
      commit('setSettings', userSettings)
      this.$eventBus.$emit('user-settings', state.settings)
    }
  },
  async openWebClient({ getters }, path = null) {
    const serverAddress = getters.getServerAddress
    if (!serverAddress) {
      console.error('openWebClient: No server address')
      return
    }
    try {
      let url = serverAddress.replace(/\/$/, '') // Remove trailing slash
      if (path?.startsWith('/')) url += path

      await Browser.open({ url })
    } catch (error) {
      console.error('Error opening browser', error)
    }
  },
  async logout({ state, commit }, logoutFromServer = false) {
    // Logging out from server deletes the session so the refresh token is no longer valid
    // Currently this is not being used to support switching servers without logging back in (assuming refresh token is still valid)
    // We may want to make this change in the future
    if (state.serverConnectionConfig && logoutFromServer) {
      const refreshToken = await this.$db.getRefreshToken(state.serverConnectionConfig.id)
      const options = {}
      if (refreshToken) {
        // Refresh token is used to delete the session on the server
        options.headers = {
          'x-refresh-token': refreshToken
        }
      }
      // Logout from server
      await this.$nativeHttp.post('/logout', null, options).catch((error) => {
        console.error('Failed to logout', error)
      })
    }

    await this.$db.logout()
    this.$socket.logout()
    this.$localStore.removeLastLibraryId()
    commit('logout')
    commit('libraries/setCurrentLibrary', null, { root: true })
    await AbsLogger.info({ tag: 'user', message: `Logged out from server ${state.serverConnectionConfig?.name || 'Not connected'}` })
  },
  async refreshToken({ getters, commit, state }) {
    const refreshToken = await this.$db.getRefreshToken(getters.getServerConnectionConfigId)
    if (!refreshToken) {
      console.error('No refresh token found')
      return null
    }

    const serverAddress = getters.getServerAddress

    const response = await CapacitorHttp.post({
      url: `${serverAddress}/auth/refresh`,
      headers: {
        'Content-Type': 'application/json',
        'x-refresh-token': refreshToken
      },
      data: {}
    })

    if (response.status !== 200) {
      console.error('[user] Token refresh request failed:', response.status)
      return null
    }

    const userResponseData = response.data
    if (!userResponseData.user?.accessToken) {
      console.error('[user] No access token in refresh response')
      return null
    }

    // Update the config with new tokens
    const updatedConfig = {
      ...state.serverConnectionConfig,
      token: userResponseData.user.accessToken,
      refreshToken: userResponseData.user.refreshToken
    }

    // Save updated config to secure storage, persists refresh token in secure storage
    const savedConfig = await this.$db.setServerConnectionConfig(updatedConfig)

    // Update the store
    commit('setAccessToken', userResponseData.user.accessToken)

    // Re-authenticate socket if necessary
    if (this.$socket?.connected && !this.$socket.isAuthenticated) {
      this.$socket.sendAuthenticate()
    } else if (!this.$socket) {
      console.warn('[user] Socket not available, cannot re-authenticate')
    }

    if (savedConfig) {
      commit('setServerConnectionConfig', savedConfig)
    }

    return userResponseData.user.accessToken
  },
  async switchProfile({ state, commit, dispatch, rootGetters }, payload) {
    const targetConfig = payload?.config ? payload.config : payload
    const pin = payload?.pin || null
    const skipRefresh = Boolean(payload?.justLoggedIn)
    const fromNativeSwitch = Boolean(payload?.fromNativeSwitch)

    if (!targetConfig?.address) {
      throw new Error('Invalid server connection config')
    }

    const customHeaders = targetConfig.customHeaders || {}
    const currentAccessToken = state.accessToken || null
    let authPayload = null
    let nextAccessToken = targetConfig.token
    let nextRefreshToken = targetConfig.refreshToken || null

    const storedRefreshToken = nextRefreshToken || (targetConfig.id ? await this.$db.getRefreshToken(targetConfig.id) : null)

    // 1. Prefer /auth/refresh when switching between saved profiles so server-side Profile Switch PIN is enforced
    //    and expired access tokens are refreshed cleanly (including switches initiated from Android Auto).
    if (storedRefreshToken && !skipRefresh) {
      const refreshHeaders = {
        ...customHeaders,
        'Content-Type': 'application/json',
        'x-refresh-token': storedRefreshToken
      }
      if (!fromNativeSwitch) {
        refreshHeaders['x-profile-switch'] = 'true'
        if (currentAccessToken) {
          refreshHeaders['Authorization'] = `Bearer ${currentAccessToken}`
        }
        if (pin) {
          refreshHeaders['x-profile-pin'] = String(pin).trim()
        }
      }

      const refreshRes = await CapacitorHttp.post({
        url: `${targetConfig.address}/auth/refresh`,
        headers: refreshHeaders,
        connectTimeout: 8000,
        data: {}
      }).catch((err) => {
        console.error('[user] switchProfile /auth/refresh network error', err)
        throw new Error('Unable to reach server')
      })

      if (refreshRes.status === 403 && (refreshRes.data?.code === 'PROFILE_PIN_REQUIRED' || refreshRes.data?.code === 'INVALID_PROFILE_PIN')) {
        const err = new Error(refreshRes.data.error || 'Profile PIN required')
        err.code = refreshRes.data.code
        err.pinOwner = refreshRes.data.pinOwner || targetConfig.username
        throw err
      }
      if (refreshRes.status === 429 && refreshRes.data?.code === 'PIN_RATE_LIMITED') {
        const err = new Error(refreshRes.data.error || 'Too many failed PIN attempts. Please wait.')
        err.code = 'PIN_RATE_LIMITED'
        throw err
      }
      if (refreshRes.status === 200 && refreshRes.data?.user?.accessToken) {
        authPayload = refreshRes.data
        nextAccessToken = refreshRes.data.user.accessToken
        nextRefreshToken = refreshRes.data.user.refreshToken || storedRefreshToken
      } else if (refreshRes.status === 401) {
        const err = new Error('Saved session expired. Please sign in again.')
        err.requiresReauth = true
        throw err
      }
    }

    // 2. Fallback to /api/authorize for freshly logged-in configs or servers without refresh tokens
    if (!authPayload) {
      if (!nextAccessToken) {
        const err = new Error('Saved session expired. Please sign in again.')
        err.requiresReauth = true
        throw err
      }
      const authRes = await CapacitorHttp.post({
        url: `${targetConfig.address}/api/authorize`,
        headers: {
          ...customHeaders,
          Authorization: `Bearer ${nextAccessToken}`
        },
        connectTimeout: 8000,
        data: {}
      }).catch((err) => {
        console.warn('[user] switchProfile /api/authorize failed', err)
        return null
      })

      if (authRes?.status === 200 && authRes.data?.user) {
        authPayload = authRes.data
      } else {
        const err = new Error('Saved session expired. Please sign in again.')
        err.requiresReauth = true
        throw err
      }
    }

    const { user, userDefaultLibraryId, serverSettings, ereaderDevices } = authPayload
    if (!user) {
      throw new Error('Invalid server auth response')
    }

    // Close active stream/local player and open e-reader so previous profile's content never bleeds into the new profile
    if (rootGetters['getIsPlayerOpen']) {
      this.$eventBus.$emit('close-stream', { forceCloseLocal: true })
    }
    commit('setShowReader', false, { root: true })
    commit('setLastBookshelfScrollData', {}, { root: true })
    commit('setLastItemScrollData', {}, { root: true })
    commit('globals/setLastSearch', null, { root: true })

    // Disconnect old socket session before switching
    this.$socket.logout()

    const configToSave = {
      ...targetConfig,
      userId: user.id,
      username: user.username,
      token: nextAccessToken,
      version: serverSettings?.version || targetConfig.version,
      customHeaders
    }
    if (nextRefreshToken) {
      configToSave.refreshToken = nextRefreshToken
    }

    // Complete all async storage writes BEFORE committing the synchronous store switch
    // so <Nuxt :key> never remounts in a split-brain state (old token + new libraryId or vice versa).
    const savedConfig = await this.$db.setServerConnectionConfig(configToSave)
    const updatedDeviceData = await this.$db.getDeviceData()
    await this.$localStore.setLastLibraryId(userDefaultLibraryId || '')
    // Reset active library filter (e.g. explicit/tags/authors from previous profile) so new profile's Library tab loads cleanly
    if (state.settings?.mobileFilterBy && state.settings.mobileFilterBy !== 'all') {
      await dispatch('updateUserSettings', { mobileFilterBy: 'all' })
    }

    if (updatedDeviceData) {
      commit('setDeviceData', updatedDeviceData, { root: true })
    }

    commit('setServerSettings', serverSettings, { root: true })
    commit('libraries/reset', null, { root: true })
    commit('libraries/setEReaderDevices', ereaderDevices || [], { root: true })
    if (userDefaultLibraryId) {
      commit('libraries/setCurrentLibrary', userDefaultLibraryId, { root: true })
    }

    commit('setAccessToken', savedConfig.token)
    commit('setServerConnectionConfig', savedConfig)
    commit('setUser', user)
    saveMobileProfileMeta(savedConfig.id, user)

    this.$branding.applyFromServerSettings(serverSettings, savedConfig.address, user)
    this.$socket.connect(savedConfig.address, savedConfig.token)

    // Emit profile-switched synchronously (do not await AbsLogger before emitting) so layout runs initLibraries immediately
    this.$eventBus.$emit('profile-switched', savedConfig)
    AbsLogger.info({ tag: 'user', message: `Switched profile to ${savedConfig.name}` }).catch(() => {})
    return savedConfig
  }
}

export const mutations = {
  logout(state) {
    state.user = null
    state.accessToken = null
    state.serverConnectionConfig = null
  },
  setUser(state, user) {
    state.user = user
  },
  setAccessToken(state, accessToken) {
    state.accessToken = accessToken
  },
  removeMediaProgress(state, id) {
    if (!state.user) return
    state.user.mediaProgress = state.user.mediaProgress.filter((mp) => mp.id != id)
  },
  updateUserMediaProgress(state, data) {
    if (!data || !state.user) return
    const mediaProgressIndex = state.user.mediaProgress.findIndex((mp) => mp.id === data.id)
    if (mediaProgressIndex >= 0) {
      state.user.mediaProgress.splice(mediaProgressIndex, 1, data)
    } else {
      state.user.mediaProgress.push(data)
    }
  },
  setServerConnectionConfig(state, serverConnectionConfig) {
    state.serverConnectionConfig = serverConnectionConfig
  },
  setBookRating(state, { libraryItemId, rating }) {
    if (!state.user || !libraryItemId) return
    const nextRatings = { ...(state.user.bookRatings || {}) }
    if (rating === null || rating === 0) {
      delete nextRatings[libraryItemId]
    } else {
      nextRatings[libraryItemId] = rating
    }
    state.user = {
      ...state.user,
      bookRatings: nextRatings
    }
  },
  setSettings(state, settings) {
    if (!settings) return
    state.settings = settings
  },
  updateBookmark(state, bookmark) {
    if (!state.user?.bookmarks) return
    state.user.bookmarks = state.user.bookmarks.map((bm) => {
      if (bm.libraryItemId === bookmark.libraryItemId && bm.time === bookmark.time) {
        return bookmark
      }
      return bm
    })
  },
  deleteBookmark(state, { libraryItemId, time }) {
    if (!state.user?.bookmarks) return
    state.user.bookmarks = state.user.bookmarks.filter((bm) => {
      if (bm.libraryItemId === libraryItemId && bm.time === time) return false
      return true
    })
  }
}
