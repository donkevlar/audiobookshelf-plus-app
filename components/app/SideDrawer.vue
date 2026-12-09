<template>
  <div class="fixed top-0 left-0 right-0 layout-wrapper w-full z-50 overflow-hidden pointer-events-none">
    <div class="absolute top-0 left-0 w-full h-full bg-black transition-opacity duration-200" :class="show ? 'bg-opacity-60 pointer-events-auto' : 'bg-opacity-0'" @click="clickBackground" />
    <div class="absolute top-0 right-0 w-64 h-full bg-bg transform transition-transform py-6 pointer-events-auto" :class="show ? '' : 'translate-x-64'" @click.stop>
      <div class="px-6 mb-4">
        <div v-if="user" class="flex items-center gap-3">
          <button
            type="button"
            aria-label="Switch Profile"
            class="w-10 h-10 rounded-lg flex items-center justify-center shadow-sm ring-1 ring-white/20 shrink-0 active:scale-95 transition-transform"
            :style="profileAvatarStyle"
            @click="openProfileSwitcher"
          >
            <span class="text-sm font-bold text-white tracking-wide select-none">{{ profileInitials }}</span>
          </button>
          <div class="min-w-0 flex-grow">
            <p class="text-base truncate" v-html="$getString('HeaderWelcome', [username])" />
            <button type="button" class="text-xs text-accent flex items-center gap-1 mt-0.5" @click="openProfileSwitcher">
              <span>Switch Profile</span>
              <span class="material-symbols text-sm leading-none">swap_horiz</span>
            </button>
          </div>
        </div>

        <!-- Quick-switch strip for other profiles on this server -->
        <div v-if="user && quickSwitchProfiles.length" class="mt-3 pt-3 border-t border-border/60 flex items-center gap-2 overflow-x-auto">
          <button
            v-for="cfg in quickSwitchProfiles"
            :key="cfg.id"
            type="button"
            :disabled="switchingProfileId !== null"
            class="flex flex-col items-center shrink-0 active:scale-95 transition-transform"
            @click="quickSwitchToProfile(cfg)"
          >
            <div
              class="relative w-9 h-9 rounded-lg flex items-center justify-center shadow-sm ring-1 ring-white/15"
              :style="getAvatarStyle(cfg.username)"
            >
              <span class="text-xs font-bold text-white select-none">{{ getInitials(cfg.username) }}</span>
              <div v-if="switchingProfileId === cfg.id" class="absolute inset-0 rounded-lg bg-black/60 flex items-center justify-center">
                <svg class="animate-spin w-4 h-4 text-white" viewBox="0 0 24 24">
                  <path fill="currentColor" d="M12,4V2A10,10 0 0,0 2,12H4A8,8 0 0,1 12,4Z" />
                </svg>
              </div>
            </div>
            <span class="text-[10px] text-fg-muted truncate max-w-[3rem] mt-0.5">{{ cfg.username }}</span>
          </button>
          <button
            type="button"
            class="flex flex-col items-center shrink-0 active:scale-95 transition-transform"
            @click="openProfileSwitcher"
          >
            <div class="w-9 h-9 rounded-lg border border-dashed border-fg/30 flex items-center justify-center">
              <span class="material-symbols text-base text-fg-muted">add</span>
            </div>
            <span class="text-[10px] text-fg-muted mt-0.5">Add</span>
          </button>
        </div>
      </div>

      <div class="w-full overflow-y-auto">
        <template v-for="item in navItems">
          <button v-if="item.action" :key="item.text" :tabindex="show ? 0 : -1" class="w-full hover:bg-bg/60 flex items-center py-3 px-6 text-fg-muted" @click="clickAction(item.action)">
            <span class="material-symbols fill text-lg">{{ item.icon }}</span>
            <p class="pl-4">{{ item.text }}</p>
          </button>
          <nuxt-link v-else :to="item.to" :key="item.text" :tabindex="show ? 0 : -1" class="w-full hover:bg-bg/60 flex items-center py-3 px-6 text-fg" :class="currentRoutePath.startsWith(item.to) ? 'bg-bg-hover/50' : 'text-fg-muted'">
            <span class="material-symbols fill text-lg">{{ item.icon }}</span>
            <p class="pl-4">{{ item.text }}</p>
          </nuxt-link>
        </template>
      </div>
      <div class="absolute bottom-0 left-0 w-full py-6 px-6 text-fg">
        <div v-if="serverConnectionConfig" class="mb-4 flex justify-center">
          <p class="text-xs text-fg-muted" style="word-break: break-word">{{ serverConnectionConfig.address }} (v{{ serverSettings.version }})</p>
        </div>
        <div class="flex items-center">
          <p class="text-xs">{{ $config.version }}</p>
          <div class="flex-grow" />
          <div v-if="user && !isPinLockedKidProfile" class="flex items-center" @click="disconnect">
            <p class="text-xs pr-2">{{ $strings.ButtonDisconnect }}</p>
            <i class="material-symbols text-sm -mb-0.5">cloud_off</i>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import TouchEvent from '@/objects/TouchEvent'
import { getProfileAvatarStyle, getProfileInitials, groupConfigsByServer } from '@/plugins/profiles'

export default {
  data() {
    return {
      touchEvent: null,
      switchingProfileId: null
    }
  },
  watch: {
    $route: {
      handler() {
        this.show = false
      }
    },
    show: {
      handler(newVal) {
        if (newVal) this.registerListener()
        else this.removeListener()
      }
    }
  },
  computed: {
    show: {
      get() {
        return this.$store.state.showSideDrawer
      },
      set(val) {
        this.$store.commit('setShowSideDrawer', val)
      }
    },
    user() {
      return this.$store.state.user.user
    },
    serverConnectionConfig() {
      return this.$store.state.user.serverConnectionConfig
    },
    serverSettings() {
      return this.$store.state.serverSettings || {}
    },
    username() {
      return this.user?.username || ''
    },
    profileInitials() {
      return getProfileInitials(this.username)
    },
    profileAvatarStyle() {
      return getProfileAvatarStyle(this.username)
    },
    quickSwitchProfiles() {
      const configs = this.$store.state.deviceData?.serverConnectionConfigs || []
      if (!this.serverConnectionConfig || configs.length <= 1) return []
      const { currentServer } = groupConfigsByServer(configs, this.serverConnectionConfig)
      return currentServer.filter((c) => c.id !== this.serverConnectionConfig.id)
    },
    userIsAdminOrUp() {
      return this.$store.getters['user/getIsAdminOrUp']
    },
    isPinLockedKidProfile() {
      return Boolean(this.user?.parentalControls?.enabled && this.user?.parentalControls?.requirePinToSwitchOut)
    },
    navItems() {
      var items = [
        {
          icon: 'home',
          text: this.$strings.ButtonHome,
          to: '/bookshelf'
        }
      ]
      if (!this.serverConnectionConfig) {
        items = [
          {
            icon: 'cloud_off',
            text: this.$strings.ButtonConnectToServer,
            to: '/connect'
          }
        ].concat(items)
      } else {
        items.push({
          icon: 'person',
          text: this.$strings.HeaderAccount,
          to: '/account'
        })
        items.push({
          icon: 'equalizer',
          text: this.$strings.ButtonUserStats,
          to: '/stats'
        })
      }

      if (this.$platform !== 'ios') {
        items.push({
          icon: 'folder',
          iconOutlined: true,
          text: this.$strings.ButtonLocalMedia,
          to: '/localMedia/folders'
        })
      } else {
        items.push({
          icon: 'download',
          iconOutlined: false,
          text: this.$strings.HeaderDownloads,
          to: '/downloads'
        })
      }
      items.push({
        icon: 'settings',
        text: this.$strings.HeaderSettings,
        to: '/settings'
      })

      items.push({
        icon: 'bug_report',
        iconOutlined: true,
        text: this.$strings.ButtonLogs,
        to: '/logs'
      })

      if (this.serverConnectionConfig) {
        items.push({
          icon: 'switch_account',
          text: 'Switch Profile',
          action: 'switchProfile'
        })

        items.push({
          icon: 'language',
          text: this.$strings.ButtonGoToWebClient,
          action: 'openWebClient'
        })

        if (!this.isPinLockedKidProfile) {
          items.push({
            icon: 'login',
            text: this.$strings.ButtonSwitchServerUser,
            action: 'logout'
          })
        }
      }

      return items
    },
    currentRoutePath() {
      return this.$route.path
    }
  },
  methods: {
    getInitials(username) {
      return getProfileInitials(username)
    },
    getAvatarStyle(username) {
      return getProfileAvatarStyle(username)
    },
    async openProfileSwitcher() {
      await this.$hapticsImpact()
      this.show = false
      this.$store.commit('setShowProfileSwitcherModal', true)
    },
    async quickSwitchToProfile(cfg) {
      if (!cfg || this.switchingProfileId) return
      await this.$hapticsImpact()
      this.switchingProfileId = cfg.id
      try {
        await this.$store.dispatch('user/switchProfile', cfg)
        this.$toast.success(`Switched to ${cfg.username}`)
        this.show = false
      } catch (err) {
        console.error('[SideDrawer] Quick profile switch failed', err)
        this.show = false
        this.$store.commit('setShowProfileSwitcherModal', true)
      } finally {
        this.switchingProfileId = null
      }
    },
    async clickAction(action) {
      await this.$hapticsImpact()
      if (action === 'switchProfile') {
        this.show = false
        this.$store.commit('setShowProfileSwitcherModal', true)
      } else if (action === 'logout') {
        await this.logout()
        this.$router.push('/connect')
      } else if (action === 'openWebClient') {
        this.show = false
        let path = `/library/${this.$store.state.libraries.currentLibraryId}`
        await this.$store.dispatch('user/openWebClient', path)
      }
    },
    clickBackground() {
      this.show = false
    },
    async logout() {
      await this.$store.dispatch('user/logout')
    },
    async disconnect() {
      await this.$hapticsImpact()
      await this.logout()

      // Redirect to home page
      if (this.$route.name !== 'bookshelf') {
        this.$router.replace('/bookshelf')
      }

      // If player is open and not playing locally, then close the player
      if (this.$store.getters['getIsPlayerOpen']) {
        this.$eventBus.$emit('close-stream')
      }

      // Close side drawer
      this.show = false
    },
    touchstart(e) {
      this.touchEvent = new TouchEvent(e)
    },
    touchend(e) {
      if (!this.touchEvent) return
      this.touchEvent.setEndEvent(e)
      if (this.touchEvent.isSwipeRight()) {
        this.show = false
      }
      this.touchEvent = null
    },
    registerListener() {
      document.addEventListener('touchstart', this.touchstart)
      document.addEventListener('touchend', this.touchend)
    },
    removeListener() {
      document.removeEventListener('touchstart', this.touchstart)
      document.removeEventListener('touchend', this.touchend)
    }
  },
  mounted() {},
  beforeDestroy() {
    this.show = false
  }
}
</script>
