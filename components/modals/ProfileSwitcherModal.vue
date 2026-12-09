<template>
  <modals-modal v-model="show" :width="360" :processing="processing" height="100%">
    <template #outer>
      <div class="absolute top-11 left-4 z-40" style="max-width: 80%">
        <p class="text-white text-2xl font-semibold truncate">
          {{ viewMode === 'add' ? (reauthConfig ? `Sign in as ${reauthConfig.username}` : 'Add Profile') : "Who's listening?" }}
        </p>
      </div>
    </template>

    <div class="w-full h-full overflow-hidden absolute top-0 left-0 flex items-center justify-center px-3" @click="show = false">
      <div class="w-full overflow-x-hidden overflow-y-auto bg-secondary rounded-xl border border-border shadow-2xl p-5" style="max-height: 78%" @click.stop>
        <!-- Grid View -->
        <div v-if="viewMode === 'grid'">
          <div class="flex items-center justify-between gap-2 mb-4">
            <p class="text-xs text-fg-muted truncate">
              {{ activeServerHost || 'Select a profile' }}
            </p>
            <button
              v-if="allProfilesCount > 1"
              type="button"
              class="text-xs font-medium px-2.5 py-1 rounded border transition-colors"
              :class="manageMode ? 'border-warning text-warning bg-warning/10' : 'border-border text-fg-muted'"
              @click="manageMode = !manageMode"
            >
              {{ manageMode ? 'Done' : 'Manage' }}
            </button>
          </div>

          <p v-if="error" class="mb-4 text-xs text-error bg-error/10 border border-error/30 rounded-md px-3 py-2 text-center">
            {{ error }}
          </p>

          <!-- Current Server Profiles -->
          <div class="grid grid-cols-3 gap-4">
            <div
              v-for="cfg in currentServerProfiles"
              :key="cfg.id"
              class="flex flex-col items-center relative"
            >
              <button
                type="button"
                :disabled="switchingConfigId !== null"
                class="relative w-20 h-20 rounded-xl flex items-center justify-center shadow-md transition-transform active:scale-95"
                :class="isCurrentConfig(cfg) ? 'ring-2 ring-white' : 'ring-1 ring-white/15'"
                :style="getAvatarStyle(cfg.username)"
                @click="onSelectProfile(cfg)"
              >
                <span class="text-2xl font-bold text-white tracking-wide select-none">
                  {{ getInitials(cfg.username) }}
                </span>

                <!-- Active check badge -->
                <span
                  v-if="isCurrentConfig(cfg)"
                  class="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-success text-white flex items-center justify-center shadow border-2 border-secondary"
                >
                  <span class="material-symbols text-sm leading-none">check</span>
                </span>

                <!-- Switching spinner -->
                <div
                  v-if="switchingConfigId === cfg.id"
                  class="absolute inset-0 rounded-xl bg-black/60 flex items-center justify-center"
                >
                  <svg class="animate-spin w-7 h-7 text-white" viewBox="0 0 24 24">
                    <path fill="currentColor" d="M12,4V2A10,10 0 0,0 2,12H4A8,8 0 0,1 12,4Z" />
                  </svg>
                </div>

                <!-- Manage mode remove button -->
                <button
                  v-if="manageMode && !isCurrentConfig(cfg)"
                  type="button"
                  class="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-error text-white flex items-center justify-center shadow border-2 border-secondary"
                  @click.stop="removeProfile(cfg)"
                >
                  <span class="material-symbols text-sm leading-none">close</span>
                </button>
              </button>

              <p class="mt-2 text-xs font-medium text-fg truncate w-full text-center">{{ cfg.username }}</p>
              <span v-if="isCurrentConfig(cfg)" class="text-[10px] font-semibold text-success">Active</span>
            </div>

            <!-- Add Profile Tile (same server) -->
            <div v-if="activeServerAddress" class="flex flex-col items-center">
              <button
                type="button"
                :disabled="switchingConfigId !== null"
                class="w-20 h-20 rounded-xl border-2 border-dashed border-fg/25 bg-primary/40 flex items-center justify-center active:scale-95 transition-transform"
                @click="openAddProfileForm()"
              >
                <span class="material-symbols text-3xl text-fg-muted">add</span>
              </button>
              <p class="mt-2 text-xs font-medium text-fg-muted text-center">Add Profile</p>
            </div>
          </div>

          <!-- Other Servers Section -->
          <div v-if="otherServerProfiles.length" class="mt-5 pt-4 border-t border-border">
            <p class="text-[11px] uppercase font-semibold text-fg-muted mb-3">Other Servers</p>
            <div class="space-y-2">
              <div
                v-for="cfg in otherServerProfiles"
                :key="cfg.id"
                class="flex items-center p-2.5 rounded-lg bg-primary/50 border border-border active:bg-primary"
                @click="onSelectProfile(cfg)"
              >
                <div
                  class="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 mr-3 shadow-sm"
                  :style="getAvatarStyle(cfg.username)"
                >
                  <span class="text-sm font-bold text-white">{{ getInitials(cfg.username) }}</span>
                </div>
                <div class="min-w-0 flex-grow">
                  <p class="text-sm font-medium text-fg truncate">{{ cfg.username }}</p>
                  <p class="text-[11px] text-fg-muted truncate">{{ formatHost(cfg.address) }}</p>
                </div>
                <button
                  v-if="manageMode"
                  type="button"
                  class="w-8 h-8 rounded-full flex items-center justify-center text-error shrink-0"
                  @click.stop="removeProfile(cfg)"
                >
                  <span class="material-symbols text-lg">delete</span>
                </button>
                <span v-else-if="switchingConfigId === cfg.id" class="material-symbols text-lg animate-spin text-fg-muted shrink-0">progress_activity</span>
                <span v-else class="material-symbols text-lg text-fg-muted shrink-0">chevron_right</span>
              </div>
            </div>
          </div>

          <div class="mt-5 pt-3 border-t border-border flex items-center justify-between">
            <button type="button" class="text-xs text-fg-muted underline" @click="goToConnectPage">
              All Servers / SSO
            </button>
            <button type="button" class="text-xs text-fg-muted" @click="show = false">
              Close
            </button>
          </div>
        </div>

        <!-- Inline Add Profile / Re-auth Form -->
        <div v-else>
          <button type="button" class="flex items-center text-xs text-fg-muted mb-3" @click="backToGrid">
            <span class="material-symbols text-base mr-1">arrow_back</span>
            Back to profiles
          </button>

          <p class="text-xs text-fg-muted mb-3">
            <template v-if="reauthConfig">
              Session expired for <strong class="text-fg">{{ reauthConfig.username }}</strong>. Enter password to sign back in.
            </template>
            <template v-else>
              Sign into <strong class="text-fg">{{ activeServerHost }}</strong> with another account. Current profiles stay saved.
            </template>
          </p>

          <p v-if="error" class="mb-3 text-xs text-error bg-error/10 border border-error/30 rounded-md px-3 py-2">
            {{ error }}
          </p>

          <form @submit.prevent="submitProfileLogin">
            <ui-text-input
              v-model.trim="formUsername"
              :disabled="processing || !!reauthConfig"
              :placeholder="$strings.LabelUsername"
              class="w-full mb-2.5 text-base"
            />
            <ui-text-input
              v-model="formPassword"
              type="password"
              :disabled="processing"
              :placeholder="$strings.LabelPassword"
              class="w-full mb-4 text-base"
            />

            <div class="flex items-center justify-end gap-2">
              <ui-btn type="button" color="primary" small :disabled="processing" @click="backToGrid">
                {{ $strings.ButtonCancel }}
              </ui-btn>
              <ui-btn type="submit" color="success" small :loading="processing" :disabled="!formUsername || !networkConnected">
                Sign In &amp; Switch
              </ui-btn>
            </div>
          </form>
        </div>
      </div>
    </div>
  </modals-modal>
</template>

<script>
import { CapacitorHttp } from '@capacitor/core'
import { getProfileAvatarStyle, getProfileInitials, groupConfigsByServer } from '@/plugins/profiles'

export default {
  data() {
    return {
      viewMode: 'grid',
      manageMode: false,
      processing: false,
      switchingConfigId: null,
      error: null,
      reauthConfig: null,
      formUsername: '',
      formPassword: '',
      configs: []
    }
  },
  watch: {
    show(newVal) {
      if (newVal) {
        this.initModal()
      }
    }
  },
  computed: {
    show: {
      get() {
        return this.$store.state.showProfileSwitcherModal
      },
      set(val) {
        this.$store.commit('setShowProfileSwitcherModal', val)
      }
    },
    networkConnected() {
      return this.$store.state.networkConnected
    },
    activeConfig() {
      return this.$store.state.user.serverConnectionConfig
    },
    activeServerAddress() {
      return this.activeConfig?.address || null
    },
    activeServerHost() {
      return this.formatHost(this.activeServerAddress)
    },
    groupedConfigs() {
      return groupConfigsByServer(this.configs, this.activeConfig)
    },
    currentServerProfiles() {
      return this.groupedConfigs.currentServer
    },
    otherServerProfiles() {
      return this.groupedConfigs.otherServers
    },
    allProfilesCount() {
      return this.configs.length
    }
  },
  methods: {
    getInitials(username) {
      return getProfileInitials(username)
    },
    getAvatarStyle(username) {
      return getProfileAvatarStyle(username)
    },
    formatHost(address) {
      if (!address) return ''
      return address.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
    },
    isCurrentConfig(cfg) {
      return !!this.activeConfig && this.activeConfig.id === cfg.id
    },
    async loadConfigs() {
      const dd = await this.$db.getDeviceData()
      if (dd) {
        this.$store.commit('setDeviceData', dd)
        this.configs = dd.serverConnectionConfigs || []
      } else {
        this.configs = this.$store.state.deviceData?.serverConnectionConfigs || []
      }
    },
    async initModal() {
      this.viewMode = 'grid'
      this.manageMode = false
      this.error = null
      this.reauthConfig = null
      this.formUsername = ''
      this.formPassword = ''
      this.switchingConfigId = null
      await this.loadConfigs()
    },
    openAddProfileForm(cfg = null) {
      this.error = null
      this.reauthConfig = cfg || null
      this.formUsername = cfg?.username || ''
      this.formPassword = ''
      this.viewMode = 'add'
    },
    backToGrid() {
      this.error = null
      this.reauthConfig = null
      this.formPassword = ''
      this.viewMode = 'grid'
    },
    async onSelectProfile(cfg) {
      if (this.manageMode) return
      await this.$hapticsImpact()

      if (this.isCurrentConfig(cfg)) {
        this.show = false
        return
      }
      if (!this.networkConnected) {
        this.error = 'No network connection'
        return
      }

      this.error = null
      this.switchingConfigId = cfg.id
      try {
        await this.$store.dispatch('user/switchProfile', cfg)
        this.$toast.success(`Switched to ${cfg.username}`)
        this.show = false
      } catch (err) {
        console.error('[ProfileSwitcherModal] Failed to switch profile', err)
        if (err?.requiresReauth) {
          this.openAddProfileForm(cfg)
        } else {
          this.error = err?.message || 'Failed to switch profile'
        }
      } finally {
        this.switchingConfigId = null
      }
    },
    async submitProfileLogin() {
      const targetAddress = this.reauthConfig?.address || this.activeServerAddress
      if (!targetAddress || !this.formUsername) return
      if (!this.networkConnected) {
        this.error = 'No network connection'
        return
      }

      this.error = null
      this.processing = true
      try {
        const customHeaders = this.reauthConfig?.customHeaders || this.activeConfig?.customHeaders || {}
        const loginRes = await CapacitorHttp.post({
          url: `${targetAddress}/login`,
          headers: {
            ...customHeaders,
            'Content-Type': 'application/json',
            'x-return-tokens': 'true'
          },
          data: {
            username: this.formUsername,
            password: this.formPassword || ''
          },
          connectTimeout: 15000
        })

        if (loginRes.status >= 400 || !loginRes.data?.user) {
          const errMsg = typeof loginRes.data === 'string' ? loginRes.data : loginRes.data?.error
          this.error = errMsg || 'Invalid username or password'
          return
        }

        const user = loginRes.data.user
        const accessToken = user.accessToken || user.token
        const refreshToken = user.refreshToken || null

        const targetConfig = {
          ...(this.reauthConfig || {}),
          address: targetAddress,
          userId: user.id,
          username: user.username,
          token: accessToken,
          refreshToken,
          version: loginRes.data.serverSettings?.version || this.activeConfig?.version,
          customHeaders
        }

        await this.$store.dispatch('user/switchProfile', targetConfig)
        this.$toast.success(`Switched to ${user.username}`)
        this.show = false
      } catch (err) {
        console.error('[ProfileSwitcherModal] Failed to sign in profile', err)
        this.error = err?.message || 'Failed to sign in'
      } finally {
        this.processing = false
      }
    },
    async removeProfile(cfg) {
      if (!cfg || this.isCurrentConfig(cfg)) return
      await this.$hapticsImpact()
      this.processing = true
      try {
        await this.$db.clearRefreshToken(cfg.id).catch(() => {})
        await this.$db.removeServerConnectionConfig(cfg.id)
        await this.loadConfigs()
        this.$toast.info(`Removed ${cfg.username}`)
      } catch (err) {
        console.error('[ProfileSwitcherModal] Failed to remove profile', err)
        this.error = 'Failed to remove profile'
      } finally {
        this.processing = false
      }
    },
    async goToConnectPage() {
      this.show = false
      await this.$store.dispatch('user/logout')
      this.$router.push('/connect')
    }
  }
}
</script>
