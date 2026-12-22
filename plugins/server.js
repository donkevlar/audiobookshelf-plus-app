import { io } from 'socket.io-client'
import EventEmitter from 'events'

class ServerSocket extends EventEmitter {
  constructor(store, branding) {
    super()

    this.$store = store
    this.$branding = branding
    this.socket = null
    this.connected = false
    this.serverAddress = null
    this.isAuthenticated = false

    this.lastReconnectAttemptTime = 0
  }

  $on(evt, callback) {
    if (this.socket) this.socket.on(evt, callback)
    else console.error('$on Socket not initialized')
  }

  $off(evt, callback) {
    if (this.socket) this.socket.off(evt, callback)
    else console.error('$off Socket not initialized')
  }

  connect(serverAddress, token) {
    if (this.socket) {
      this.socket.disconnect()
      this.removeListeners()
      this.socket = null
      this.connected = false
      this.isAuthenticated = false
    }
    this.serverAddress = serverAddress

    const serverUrl = new URL(serverAddress)
    const serverHost = `${serverUrl.protocol}//${serverUrl.host}`
    const serverPath = serverUrl.pathname === '/' ? '' : serverUrl.pathname

    console.log(`[SOCKET] Connecting to ${serverHost} with path ${serverPath}/socket.io`)

    const socketOptions = {
      transports: ['websocket'],
      upgrade: false,
      path: `${serverPath}/socket.io`,
      reconnectionDelayMax: 15000
    }
    this.socket = io(serverHost, socketOptions)
    this.setSocketListeners()
  }

  reconnect() {
    if (!this.serverAddress) return
    console.log('[SOCKET] Forcing reconnect after network change')
    this.connect(this.serverAddress, this.$store.getters['user/getToken'])
  }

  logout() {
    if (this.socket) {
      this.socket.disconnect()
      this.removeListeners()
      this.socket = null
    }
    this.connected = false
    this.isAuthenticated = false
    if (this.$store) {
      this.$store.commit('setSocketConnected', false)
    }
  }

  setSocketListeners() {
    this.socket.on('connect', this.onConnect.bind(this))
    this.socket.on('disconnect', this.onDisconnect.bind(this))
    this.socket.on('init', this.onInit.bind(this))
    this.socket.on('auth_failed', this.onAuthFailed.bind(this))
    this.socket.on('user_updated', this.onUserUpdated.bind(this))
    this.socket.on('user_item_progress_updated', this.onUserItemProgressUpdated.bind(this))
    this.socket.on('playlist_added', this.onPlaylistAdded.bind(this))
    this.socket.on('library_updated', this.onLibraryUpdated.bind(this))
    this.socket.on('server_settings_updated', this.onServerSettingsUpdated.bind(this))
    this.socket.io.on('reconnect_attempt', this.onReconnectAttempt.bind(this))
    this.socket.io.on('reconnect_error', this.onReconnectError.bind(this))
    this.socket.io.on('reconnect_failed', this.onReconnectFailed.bind(this))
  }

  sendAuthenticate() {
    // Required to connect a socket to a user
    this.socket.emit('auth', this.$store.getters['user/getToken'])
  }

  removeListeners() {
    if (!this.socket) return
    this.socket.removeAllListeners()
    if (this.socket.io && this.socket.io.removeAllListeners) {
      this.socket.io.removeAllListeners()
    }
  }

  onConnect() {
    console.log('[SOCKET] Socket Connected ' + this.socket.id)
    this.connected = true
    this.$store.commit('setSocketConnected', true)
    this.emit('connection-update', true)
    this.sendAuthenticate()
  }

  onReconnectAttempt(attemptNumber) {
    const timeSinceLastReconnectAttempt = this.lastReconnectAttemptTime ? Date.now() - this.lastReconnectAttemptTime : 0
    this.lastReconnectAttemptTime = Date.now()
    console.log(`[SOCKET] Reconnect attempt ${attemptNumber} ${timeSinceLastReconnectAttempt > 0 ? `after ${timeSinceLastReconnectAttempt}ms` : ''}`)
  }

  onReconnectError(error) {
    console.log('[SOCKET] Reconnect error', error)
  }

  onReconnectFailed(error) {
    console.log('[SOCKET] Reconnect failed', error)
  }

  onDisconnect(reason) {
    console.log('[SOCKET] Socket Disconnected: ' + reason)
    this.connected = false
    this.$store.commit('setSocketConnected', false)
    this.emit('connection-update', false)
  }

  onInit(data) {
    console.log('[SOCKET] Initial socket data received', data)
    this.emit('initialized', true)
    this.isAuthenticated = true
  }

  onAuthFailed(data) {
    console.log('[SOCKET] Auth failed: ' + (data?.message || 'Unknown reason'))
    this.isAuthenticated = false
  }

  onUserUpdated(data) {
    console.log('[SOCKET] User updated', data)
    if (data?.id && this.$store.state.user?.user?.id == data.id) {
      this.$store.commit('user/setUser', data)
      const branding = this.$branding || this.$store.$branding
      if (branding && this.$store.state.serverSettings) {
        branding.reapplyFromStore()
      }
    }
    this.emit('user_updated', data)
  }

  onUserItemProgressUpdated(payload) {
    console.log('[SOCKET] User Item Progress Updated', JSON.stringify(payload))
    const activeUserId = this.$store.state.user?.user?.id
    if (payload?.data?.userId && activeUserId && payload.data.userId !== activeUserId) {
      console.warn(`[SOCKET] Ignoring progress update for another user ${payload.data.userId} (active: ${activeUserId})`)
      return
    }
    this.$store.commit('user/updateUserMediaProgress', payload.data)
    this.emit('user_media_progress_updated', payload)
  }

  onLibraryUpdated(library) {
    // Emitted when library settings change (incl. Customize Home shelves on forked servers)
    console.log('[SOCKET] Library updated', library?.id)
    this.emit('library_updated', library)
  }

  onServerSettingsUpdated(serverSettings) {
    console.log('[SOCKET] Server settings updated')
    this.$store.commit('setServerSettings', serverSettings)
    this.emit('server_settings_updated', serverSettings)
    const branding = this.$branding || this.$store.$branding
    if (branding) {
      branding.applyFromServerSettings(serverSettings, this.serverAddress || this.$store.getters['user/getServerAddress'])
    }
  }

  onPlaylistAdded() {
    // Currently numUserPlaylists is only used for showing the playlist tab or not. Precise number is not necessary
    if (!this.$store.state.libraries.numUserPlaylists) {
      this.$store.commit('libraries/setNumUserPlaylists', 1)
    }
  }
}

export default ({ app, store }, inject) => {
  inject('socket', new ServerSocket(store, app.$branding))
}
