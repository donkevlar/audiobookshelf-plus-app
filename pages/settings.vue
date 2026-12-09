<template>
  <div class="w-full h-full px-4 py-8 overflow-y-auto">
    <!-- Display settings -->
    <p class="uppercase text-xs font-semibold text-fg-muted mb-2">{{ $strings.HeaderUserInterfaceSettings }}</p>
    <div class="flex items-center py-3">
      <div class="w-10 flex justify-center" @click="toggleEnableAltView">
        <ui-toggle-switch v-model="enableBookshelfView" @input="saveSettings" />
      </div>
      <p class="pl-4">{{ $strings.LabelUseBookshelfView }}</p>
    </div>
    <div class="flex items-center py-3">
      <div class="w-10 flex justify-center" @click.stop="toggleShowAudibleRatings">
        <ui-toggle-switch :value="showAudibleRatingsLocal" class="pointer-events-none" />
      </div>
      <p class="pl-4">Show Audible Ratings</p>
    </div>
    <!-- screen.orientation.lock not supported on iOS webview -->
    <div v-if="!isiOS" class="flex items-center py-3">
      <div class="w-10 flex justify-center" @click.stop="toggleLockOrientation">
        <ui-toggle-switch v-model="lockCurrentOrientation" class="pointer-events-none" />
      </div>
      <p class="pl-4">{{ $strings.LabelLockOrientation }}</p>
    </div>
    <div class="py-3 flex items-center">
      <p class="pr-4 w-36">{{ $strings.LabelHapticFeedback }}</p>
      <div @click.stop="showHapticFeedbackOptions">
        <ui-text-input :value="hapticFeedbackOption" readonly append-icon="expand_more" style="max-width: 200px" />
      </div>
    </div>
    <div class="py-3 flex items-center">
      <p class="pr-4 w-36">{{ $strings.LabelLanguage }}</p>
      <div @click.stop="showLanguageOptions">
        <ui-text-input :value="languageOption" readonly append-icon="expand_more" style="max-width: 200px" />
      </div>
    </div>
    <div class="py-3 flex items-center">
      <p class="pr-4 w-36">{{ $strings.LabelTheme }}</p>
      <div @click.stop="showThemeOptions">
        <ui-text-input :value="themeOption" readonly append-icon="expand_more" style="max-width: 200px" />
      </div>
    </div>

    <!-- Color Theme (connected to server & allowed) -->
    <div v-if="showColorThemeSection" class="mt-4 p-3 rounded-lg bg-primary/50 border border-border">
      <div class="flex items-center justify-between gap-2 mb-3">
        <div>
          <p class="text-sm font-semibold text-fg">Color Theme</p>
          <p v-if="theme !== 'dark'" class="text-xxs text-fg-muted mt-0.5">Surface colors apply in Dark theme; accent color applies in all themes.</p>
        </div>
        <div v-if="userIsAdminOrUp" class="inline-flex rounded-md bg-bg p-0.5 border border-border shrink-0">
          <button
            type="button"
            class="px-2.5 py-1 text-xs font-medium rounded transition-colors"
            :class="colorThemeScope === 'user' ? 'bg-warning/20 text-warning border border-warning/50' : 'text-fg-muted'"
            @click="setColorThemeScope('user')"
          >
            My Theme
          </button>
          <button
            type="button"
            class="px-2.5 py-1 text-xs font-medium rounded transition-colors"
            :class="colorThemeScope === 'global' ? 'bg-warning/20 text-warning border border-warning/50' : 'text-fg-muted'"
            @click="setColorThemeScope('global')"
          >
            Server Default
          </button>
        </div>
      </div>

      <!-- Use Server Default option (My Theme mode only) -->
      <button
        v-if="colorThemeScope === 'user'"
        type="button"
        class="w-full mb-2.5 p-2.5 rounded-lg border text-left flex items-center justify-between transition-colors"
        :class="colorScheme === 'server-default' ? 'border-warning bg-warning/15' : 'border-border bg-bg/60'"
        @click="selectColorScheme('server-default')"
      >
        <div class="min-w-0 pr-2">
          <p class="text-xs font-semibold text-fg truncate">Use Server Default</p>
          <p class="text-xxs text-fg-muted truncate">{{ serverDefaultPresetLabel }}</p>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <span class="w-4 h-4 rounded-full border border-white/20" :style="{ backgroundColor: serverDefaultPalette.bg }" />
          <span class="w-4 h-4 rounded-full border border-white/20" :style="{ backgroundColor: serverDefaultPalette.primary }" />
          <span class="w-4 h-4 rounded-full border border-white/20" :style="{ backgroundColor: serverDefaultPalette.secondary }" />
          <span class="w-4 h-4 rounded-full border border-white/20" :style="{ backgroundColor: serverDefaultPalette.accent }" />
        </div>
      </button>

      <!-- 2-column grid of all 12 presets -->
      <div class="grid grid-cols-2 gap-2">
        <button
          v-for="preset in brandingPresets"
          :key="preset.id"
          type="button"
          class="p-2.5 rounded-lg border text-left transition-colors flex flex-col justify-between"
          :class="colorScheme === preset.id ? 'border-warning bg-warning/15' : 'border-border bg-bg/60'"
          @click="selectColorScheme(preset.id)"
        >
          <div class="flex items-center gap-1 mb-1.5">
            <span class="w-4 h-4 rounded-full border border-white/20" :style="{ backgroundColor: preset.colors.bg }" />
            <span class="w-4 h-4 rounded-full border border-white/20" :style="{ backgroundColor: preset.colors.primary }" />
            <span class="w-4 h-4 rounded-full border border-white/20" :style="{ backgroundColor: preset.colors.secondary }" />
            <span class="w-4 h-4 rounded-full border border-white/20" :style="{ backgroundColor: preset.colors.accent }" />
          </div>
          <p class="text-xs font-semibold text-fg leading-tight truncate">{{ preset.name }}</p>
        </button>
      </div>

      <!-- Custom palette option -->
      <button
        type="button"
        class="w-full mt-2 p-2.5 rounded-lg border text-left flex items-center justify-between transition-colors"
        :class="colorScheme === 'custom' ? 'border-warning bg-warning/15' : 'border-border bg-bg/60'"
        @click="selectColorScheme('custom')"
      >
        <div>
          <p class="text-xs font-semibold text-fg">Custom</p>
          <p class="text-xxs text-fg-muted">Pick your own surface and accent colors</p>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <span class="w-4 h-4 rounded-full border border-white/20" :style="{ backgroundColor: customColors.bg }" />
          <span class="w-4 h-4 rounded-full border border-white/20" :style="{ backgroundColor: customColors.primary }" />
          <span class="w-4 h-4 rounded-full border border-white/20" :style="{ backgroundColor: customColors.secondary }" />
          <span class="w-4 h-4 rounded-full border border-white/20" :style="{ backgroundColor: customColors.accent }" />
        </div>
      </button>

      <!-- Custom 4-color pickers -->
      <div v-if="colorScheme === 'custom'" class="grid grid-cols-2 gap-2 mt-2.5 p-2.5 rounded-lg bg-bg/80 border border-border">
        <label v-for="field in customColorFields" :key="field.key" class="flex items-center gap-2 cursor-pointer">
          <input
            v-model="customColors[field.key]"
            type="color"
            class="w-8 h-8 rounded border border-border bg-transparent cursor-pointer shrink-0 p-0"
            @input="onCustomColorInput"
          />
          <div class="min-w-0">
            <p class="text-xs font-medium text-fg leading-tight">{{ field.label }}</p>
            <p class="text-xxs font-mono text-fg-muted uppercase">{{ customColors[field.key] }}</p>
          </div>
        </label>
      </div>

      <!-- Admin-only toggle in Server Default mode -->
      <div v-if="colorThemeScope === 'global' && userIsAdminOrUp" class="flex items-center pt-3 mt-3 border-t border-border" @click="toggleAllowUserColorOverride">
        <div class="w-10 flex justify-center shrink-0">
          <ui-toggle-switch v-model="allowUserColorOverrideSetting" class="pointer-events-none" />
        </div>
        <p class="pl-3 text-xs text-fg">Allow users to choose their own color theme</p>
      </div>

      <!-- Save / Reset actions -->
      <div class="flex items-center justify-end gap-2 mt-3 pt-2.5 border-t border-border">
        <ui-btn v-if="hasUnsavedColorPreview" small color="primary" :disabled="savingColorTheme" @click="resetColorThemePreview">
          Reset
        </ui-btn>
        <ui-btn small color="success" :loading="savingColorTheme" :disabled="savingColorTheme || !hasColorThemeChanges" @click="saveColorTheme">
          Save
        </ui-btn>
      </div>
    </div>

    <!-- Playback settings -->
    <p class="uppercase text-xs font-semibold text-fg-muted mb-2 mt-10">{{ $strings.HeaderPlaybackSettings }}</p>
    <div class="py-3 flex items-center">
      <p class="pr-4 w-36">{{ $strings.LabelJumpBackwardsTime }}</p>
      <div @click.stop="showJumpBackwardsOptions">
        <ui-text-input :value="jumpBackwardsOption" readonly append-icon="expand_more" style="width: 145px; max-width: 145px" />
      </div>
    </div>
    <div class="py-3 flex items-center">
      <p class="pr-4 w-36">{{ $strings.LabelJumpForwardsTime }}</p>
      <div @click.stop="showJumpForwardOptions">
        <ui-text-input :value="jumpForwardOption" readonly append-icon="expand_more" style="width: 145px; max-width: 145px" />
      </div>
    </div>
    <div class="flex items-center py-3">
      <div class="w-10 flex justify-center" @click="toggleDisableAutoRewind">
        <ui-toggle-switch v-model="settings.disableAutoRewind" @input="saveSettings" />
      </div>
      <p class="pl-4">{{ $strings.LabelDisableAutoRewind }}</p>
    </div>
    <div v-if="!isiOS" class="flex items-center py-3">
      <div class="w-10 flex justify-center" @click="toggleEnableMp3IndexSeeking">
        <ui-toggle-switch v-model="settings.enableMp3IndexSeeking" @input="saveSettings" />
      </div>
      <p class="pl-4">{{ $strings.LabelEnableMp3IndexSeeking }}</p>
      <span class="material-symbols text-xl ml-2" @click.stop="showConfirmMp3IndexSeeking">info</span>
    </div>
    <div class="flex items-center py-3">
      <div class="w-10 flex justify-center" @click="toggleAllowSeekingOnMediaControls">
        <ui-toggle-switch v-model="settings.allowSeekingOnMediaControls" @input="saveSettings" />
      </div>
      <p class="pl-4">{{ $strings.LabelAllowSeekingOnMediaControls }}</p>
    </div>
    <div v-if="!isiOS" class="flex items-center py-3">
      <div class="w-10 flex justify-center" @click="toggleShowChapterProgress">
        <ui-toggle-switch v-model="settings.showChapterProgress" @input="saveSettings" />
      </div>
      <p class="pl-4">{{ $strings.LabelShowChapterProgress }}</p>
    </div>

    <!-- Sleep timer settings -->
    <template v-if="!isiOS">
      <p class="uppercase text-xs font-semibold text-fg-muted mb-2 mt-10">{{ $strings.HeaderSleepTimerSettings }}</p>
      <div class="flex items-center py-3">
        <div class="w-10 flex justify-center" @click="toggleDisableShakeToResetSleepTimer">
          <ui-toggle-switch v-model="settings.disableShakeToResetSleepTimer" @input="saveSettings" />
        </div>
        <p class="pl-4">{{ $strings.LabelDisableShakeToReset }}</p>
        <span class="material-symbols text-xl ml-2" @click.stop="showInfo('disableShakeToResetSleepTimer')">info</span>
      </div>
      <div v-if="!settings.disableShakeToResetSleepTimer" class="py-3 flex items-center">
        <p class="pr-4 w-36">{{ $strings.LabelShakeSensitivity }}</p>
        <div @click.stop="showShakeSensitivityOptions">
          <ui-text-input :value="shakeSensitivityOption" readonly append-icon="expand_more" style="width: 145px; max-width: 145px" />
        </div>
      </div>
    </template>
    <div class="flex items-center py-3">
      <div class="w-10 flex justify-center" @click="toggleDisableSleepTimerFadeOut">
        <ui-toggle-switch v-model="settings.disableSleepTimerFadeOut" @input="saveSettings" />
      </div>
      <p class="pl-4">{{ $strings.LabelDisableAudioFadeOut }}</p>
      <span class="material-symbols text-xl ml-2" @click.stop="showInfo('disableSleepTimerFadeOut')">info</span>
    </div>
    <template v-if="!isiOS">
      <div class="flex items-center py-3">
        <div class="w-10 flex justify-center" @click="toggleDisableSleepTimerResetFeedback">
          <ui-toggle-switch v-model="settings.disableSleepTimerResetFeedback" @input="saveSettings" />
        </div>
        <p class="pl-4">{{ $strings.LabelDisableVibrateOnReset }}</p>
        <span class="material-symbols text-xl ml-2" @click.stop="showInfo('disableSleepTimerResetFeedback')">info</span>
      </div>
      <div class="flex items-center py-3">
        <div class="w-10 flex justify-center" @click="toggleSleepTimerAlmostDoneChime">
          <ui-toggle-switch v-model="settings.enableSleepTimerAlmostDoneChime" @input="saveSettings" />
        </div>
        <p class="pl-4">{{ $strings.LabelSleepTimerAlmostDoneChime }}</p>
        <span class="material-symbols text-xl ml-2" @click.stop="showInfo('enableSleepTimerAlmostDoneChime')">info</span>
      </div>
      <div class="flex items-center py-3">
        <div class="w-10 flex justify-center" @click="toggleAutoSleepTimer">
          <ui-toggle-switch v-model="settings.autoSleepTimer" @input="saveSettings" />
        </div>
        <p class="pl-4">{{ $strings.LabelAutoSleepTimer }}</p>
        <span class="material-symbols text-xl ml-2" @click.stop="showInfo('autoSleepTimer')">info</span>
      </div>
    </template>
    <!-- Auto Sleep timer settings -->
    <div v-if="settings.autoSleepTimer" class="py-3 flex items-center">
      <p class="pr-4 w-36">{{ $strings.LabelStartTime }}</p>
      <ui-text-input type="time" v-model="settings.autoSleepTimerStartTime" style="width: 145px; max-width: 145px" @input="autoSleepTimerTimeUpdated" />
    </div>
    <div v-if="settings.autoSleepTimer" class="py-3 flex items-center">
      <p class="pr-4 w-36">{{ $strings.LabelEndTime }}</p>
      <ui-text-input type="time" v-model="settings.autoSleepTimerEndTime" style="width: 145px; max-width: 145px" @input="autoSleepTimerTimeUpdated" />
    </div>
    <div v-if="settings.autoSleepTimer" class="py-3 flex items-center">
      <p class="pr-4 w-36">{{ $strings.LabelSleepTimer }}</p>
      <div @click.stop="showSleepTimerOptions">
        <ui-text-input :value="sleepTimerLengthOption" readonly append-icon="expand_more" style="width: 145px; max-width: 145px" />
      </div>
    </div>
    <div v-if="settings.autoSleepTimer" class="flex items-center py-3">
      <div class="w-10 flex justify-center" @click="toggleAutoSleepTimerAutoRewind">
        <ui-toggle-switch v-model="settings.autoSleepTimerAutoRewind" @input="saveSettings" />
      </div>
      <p class="pl-4">{{ $strings.LabelAutoSleepTimerAutoRewind }}</p>
      <span class="material-symbols text-xl ml-2" @click.stop="showInfo('autoSleepTimerAutoRewind')">info</span>
    </div>
    <div v-if="settings.autoSleepTimerAutoRewind" class="py-3 flex items-center">
      <p class="pr-4 w-36">{{ $strings.LabelAutoRewindTime }}</p>
      <div @click.stop="showAutoSleepTimerRewindOptions">
        <ui-text-input :value="autoSleepTimerRewindLengthOption" readonly append-icon="expand_more" style="width: 145px; max-width: 145px" />
      </div>
    </div>

    <!-- Data settings -->
    <p class="uppercase text-xs font-semibold text-fg-muted mb-2 mt-10">{{ $strings.HeaderDataSettings }}</p>
    <div class="py-3 flex items-center">
      <p class="pr-4 w-36">{{ $strings.LabelDownloadUsingCellular }}</p>
      <div @click.stop="showDownloadUsingCellularOptions">
        <ui-text-input :value="downloadUsingCellularOption" readonly append-icon="expand_more" style="max-width: 200px" />
      </div>
    </div>
    <div class="py-3 flex items-center">
      <p class="pr-4 w-36">{{ $strings.LabelStreamingUsingCellular }}</p>
      <div @click.stop="showStreamingUsingCellularOptions">
        <ui-text-input :value="streamingUsingCellularOption" readonly append-icon="expand_more" style="max-width: 200px" />
      </div>
    </div>

    <!-- Android Auto settings -->
    <template v-if="!isiOS">
      <p class="uppercase text-xs font-semibold text-fg-muted mb-2 mt-10">{{ $strings.HeaderAndroidAutoSettings }}</p>
      <div class="py-3 flex items-center">
        <p class="pr-4 w-36">{{ $strings.LabelAndroidAutoBrowseLimitForGrouping }}</p>
        <ui-text-input type="number" v-model="settings.androidAutoBrowseLimitForGrouping" style="width: 145px; max-width: 145px" @input="androidAutoBrowseLimitForGroupingUpdated" />
        <span class="material-symbols text-xl ml-2" @click.stop="showInfo('androidAutoBrowseLimitForGrouping')">info</span>
      </div>
      <div class="py-3 flex items-center">
        <p class="pr-4 w-36">{{ $strings.LabelAndroidAutoBrowseSeriesSequenceOrder }}</p>
        <div @click.stop="showAndroidAutoBrowseSeriesSequenceOrderOptions">
          <ui-text-input :value="androidAutoBrowseSeriesSequenceOrderOption" readonly append-icon="expand_more" style="max-width: 200px" />
        </div>
      </div>

      <!-- Android Auto Customized Tabs -->
      <div class="py-3">
        <div class="flex items-center justify-between mb-1">
          <p class="font-medium">Navigation Tabs</p>
          <button
            v-if="!isDefaultAndroidAutoTabs"
            type="button"
            class="text-xs px-2.5 py-1 rounded border border-border text-fg-muted"
            @click="resetAndroidAutoTabs"
          >
            Reset Default
          </button>
        </div>
        <p class="text-xs text-fg-muted mb-3">
          Choose and reorder the top-level tabs shown in Android Auto. Android Auto displays up to 4 primary tabs.
        </p>

        <!-- Active Tabs -->
        <div class="space-y-2 mb-3">
          <div
            v-for="(tab, index) in activeAndroidAutoTabs"
            :key="tab.id"
            class="flex items-center justify-between px-3 py-2 rounded-md bg-bg border border-border"
          >
            <div class="flex items-center min-w-0 pr-2">
              <span class="text-xs font-mono text-fg-muted w-5 shrink-0">{{ index + 1 }}.</span>
              <span class="material-symbols text-lg mr-2 text-accent shrink-0">{{ tab.icon }}</span>
              <div class="min-w-0">
                <p class="text-sm font-medium truncate">{{ tab.label }}</p>
                <p class="text-xs text-fg-muted truncate">{{ tab.description }}</p>
              </div>
            </div>
            <div class="flex items-center space-x-1 shrink-0">
              <button
                type="button"
                class="w-8 h-8 rounded flex items-center justify-center border border-border disabled:opacity-30"
                :disabled="index === 0"
                aria-label="Move tab up"
                @click="moveAndroidAutoTab(index, -1)"
              >
                <span class="material-symbols text-base">arrow_upward</span>
              </button>
              <button
                type="button"
                class="w-8 h-8 rounded flex items-center justify-center border border-border disabled:opacity-30"
                :disabled="index === activeAndroidAutoTabs.length - 1"
                aria-label="Move tab down"
                @click="moveAndroidAutoTab(index, 1)"
              >
                <span class="material-symbols text-base">arrow_downward</span>
              </button>
              <button
                type="button"
                class="w-8 h-8 rounded flex items-center justify-center border border-border text-error disabled:opacity-30"
                :disabled="activeAndroidAutoTabs.length <= 1"
                aria-label="Remove tab"
                @click="removeAndroidAutoTab(tab.id)"
              >
                <span class="material-symbols text-base">close</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Available Tabs to Add -->
        <div v-if="availableAndroidAutoTabs.length" class="pt-1">
          <p class="text-xs uppercase font-semibold text-fg-muted mb-2">Add Tab</p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="tab in availableAndroidAutoTabs"
              :key="tab.id"
              type="button"
              class="flex items-center px-3 py-1.5 rounded-md bg-bg border border-border text-sm"
              @click="addAndroidAutoTab(tab.id)"
            >
              <span class="material-symbols text-base mr-1.5 text-fg-muted">add</span>
              <span class="material-symbols text-base mr-1.5 text-accent">{{ tab.icon }}</span>
              <span>{{ tab.label }}</span>
            </button>
          </div>
        </div>
      </div>
    </template>

    <div v-show="loading" class="w-full h-full absolute top-0 left-0 flex items-center justify-center z-10">
      <ui-loading-indicator />
    </div>

    <modals-dialog v-model="showMoreMenuDialog" :items="moreMenuItems" :selected="moreMenuSelected" @action="clickMenuAction" />
    <modals-sleep-timer-length-modal v-model="showSleepTimerLengthModal" @change="sleepTimerLengthModalSelection" />
    <modals-auto-sleep-timer-rewind-length-modal v-model="showAutoSleepTimerRewindLengthModal" @change="showAutoSleepTimerRewindLengthModalSelection" />
  </div>
</template>

<script>
import { Dialog } from '@capacitor/dialog'
import jumpLabelMixin from '@/mixins/jumpLabel'
import { BRANDING_PRESETS, extractBrandingFromServerSettings, getPresetById, resolvePalette } from '@/plugins/branding'

export default {
  mixins: [jumpLabelMixin],
  data() {
    return {
      loading: false,
      deviceData: null,
      showMoreMenuDialog: false,
      showSleepTimerLengthModal: false,
      showAutoSleepTimerRewindLengthModal: false,
      moreMenuSetting: '',
      settings: {
        disableAutoRewind: false,
        enableAltView: true,
        allowSeekingOnMediaControls: false,
        showChapterProgress: false,
        jumpForwardTime: 10,
        jumpBackwardsTime: 10,
        enableMp3IndexSeeking: false,
        disableShakeToResetSleepTimer: false,
        shakeSensitivity: 'MEDIUM',
        lockOrientation: 0,
        hapticFeedback: 'LIGHT',
        autoSleepTimer: false,
        autoSleepTimerStartTime: '22:00',
        autoSleepTimerEndTime: '06:00',
        sleepTimerLength: 900000, // 15 minutes
        disableSleepTimerFadeOut: false,
        disableSleepTimerResetFeedback: false,
        enableSleepTimerAlmostDoneChime: false,
        autoSleepTimerAutoRewind: false,
        autoSleepTimerAutoRewindTime: 300000, // 5 minutes
        languageCode: 'en-us',
        downloadUsingCellular: 'ALWAYS',
        streamingUsingCellular: 'ALWAYS',
        androidAutoBrowseLimitForGrouping: 100,
        androidAutoBrowseSeriesSequenceOrder: 'ASC',
        androidAutoBrowseTabs: ['continue', 'recent', 'libraries', 'downloads']
      },
      androidAutoTabDefinitions: [
        { id: 'continue', label: 'Continue', icon: 'play_circle', description: 'In-progress audiobooks and episodes' },
        { id: 'recent', label: 'Recent', icon: 'schedule', description: 'Recent and custom home shelves' },
        { id: 'libraries', label: 'Libraries', icon: 'library_books', description: 'Browse all libraries' },
        { id: 'downloads', label: 'Downloads', icon: 'download_done', description: 'Offline downloaded audio' },
        { id: 'series', label: 'Series', icon: 'view_column', description: 'Direct access to book series' },
        { id: 'authors', label: 'Authors', icon: 'person', description: 'Direct access to authors' },
        { id: 'collections', label: 'Collections', icon: 'collections_bookmark', description: 'Direct access to collections' },
        { id: 'discover', label: 'Discover', icon: 'explore', description: 'Direct access to discovery picks' },
        { id: 'profiles', label: 'Profiles', icon: 'switch_account', description: 'Quickly switch between logged-in profiles' }
      ],
      theme: 'dark',
      lockCurrentOrientation: false,
      colorThemeScope: 'user',
      colorScheme: 'server-default',
      customColors: {
        bg: '#373838',
        primary: '#232323',
        secondary: '#2e2e2e',
        accent: '#1ad691'
      },
      allowUserColorOverrideSetting: true,
      savingColorTheme: false,
      hasUnsavedColorPreview: false,
      customColorFields: [
        { key: 'bg', label: 'Background' },
        { key: 'primary', label: 'Primary' },
        { key: 'secondary', label: 'Secondary' },
        { key: 'accent', label: 'Accent' }
      ],
      settingInfo: {
        disableShakeToResetSleepTimer: {
          name: this.$strings.LabelDisableShakeToReset,
          message: this.$strings.LabelDisableShakeToResetHelp
        },
        autoSleepTimer: {
          name: this.$strings.LabelAutoSleepTimer,
          message: this.$strings.LabelAutoSleepTimerHelp
        },
        disableSleepTimerFadeOut: {
          name: this.$strings.LabelDisableAudioFadeOut,
          message: this.$strings.LabelDisableAudioFadeOutHelp
        },
        disableSleepTimerResetFeedback: {
          name: this.$strings.LabelDisableVibrateOnReset,
          message: this.$strings.LabelDisableVibrateOnResetHelp
        },
        enableSleepTimerAlmostDoneChime: {
          name: this.$strings.LabelSleepTimerAlmostDoneChime,
          message: this.$strings.LabelSleepTimerAlmostDoneChimeHelp
        },
        autoSleepTimerAutoRewind: {
          name: this.$strings.LabelAutoSleepTimerAutoRewind,
          message: this.$strings.LabelAutoSleepTimerAutoRewindHelp
        },
        enableMp3IndexSeeking: {
          name: this.$strings.LabelEnableMp3IndexSeeking,
          message: this.$strings.LabelEnableMp3IndexSeekingHelp
        },
        androidAutoBrowseLimitForGrouping: {
          name: this.$strings.LabelAndroidAutoBrowseLimitForGrouping,
          message: this.$strings.LabelAndroidAutoBrowseLimitForGroupingHelp
        }
      },
      hapticFeedbackItems: [
        {
          text: this.$strings.LabelOff,
          value: 'OFF'
        },
        {
          text: this.$strings.LabelLight,
          value: 'LIGHT'
        },
        {
          text: this.$strings.LabelMedium,
          value: 'MEDIUM'
        },
        {
          text: this.$strings.LabelHeavy,
          value: 'HEAVY'
        }
      ],
      shakeSensitivityItems: [
        {
          text: this.$strings.LabelVeryLow,
          value: 'VERY_LOW'
        },
        {
          text: this.$strings.LabelLow,
          value: 'LOW'
        },
        {
          text: this.$strings.LabelMedium,
          value: 'MEDIUM'
        },
        {
          text: this.$strings.LabelHigh,
          value: 'HIGH'
        },
        {
          text: this.$strings.LabelVeryHigh,
          value: 'VERY_HIGH'
        }
      ],
      downloadUsingCellularItems: [
        {
          text: this.$strings.LabelAskConfirmation,
          value: 'ASK'
        },
        {
          text: this.$strings.LabelAlways,
          value: 'ALWAYS'
        },
        {
          text: this.$strings.LabelNever,
          value: 'NEVER'
        }
      ],
      streamingUsingCellularItems: [
        {
          text: this.$strings.LabelAskConfirmation,
          value: 'ASK'
        },
        {
          text: this.$strings.LabelAlways,
          value: 'ALWAYS'
        },
        {
          text: this.$strings.LabelNever,
          value: 'NEVER'
        }
      ],
      androidAutoBrowseSeriesSequenceOrderItems: [
        {
          text: this.$strings.LabelSequenceAscending,
          value: 'ASC'
        },
        {
          text: this.$strings.LabelSequenceDescending,
          value: 'DESC'
        }
      ]
    }
  },
  computed: {
    user() {
      return this.$store.state.user.user
    },
    userIsAdminOrUp() {
      return this.$store.getters['user/getIsAdminOrUp']
    },
    serverSettings() {
      return this.$store.state.serverSettings
    },
    showAudibleRatingsLocal() {
      return !this.$store.state.hideAudibleRatings
    },
    allowUserColorOverride() {
      return this.serverSettings?.brandingAllowUserColorOverride !== false
    },
    showColorThemeSection() {
      return !!this.user && !!this.serverSettings && (this.allowUserColorOverride || this.userIsAdminOrUp)
    },
    brandingPresets() {
      return BRANDING_PRESETS
    },
    serverDefaultBranding() {
      return extractBrandingFromServerSettings(this.serverSettings)
    },
    serverDefaultPalette() {
      return resolvePalette(this.serverDefaultBranding)
    },
    serverDefaultPresetLabel() {
      const scheme = this.serverDefaultBranding.colorScheme || 'default'
      if (scheme === 'custom') return 'Custom server palette'
      return getPresetById(scheme).name
    },
    hasColorThemeChanges() {
      if (this.colorThemeScope === 'user') {
        const savedScheme = this.user?.brandingColorScheme || 'server-default'
        if (this.colorScheme !== savedScheme) return true
        if (this.colorScheme === 'custom') {
          const savedCustom = this.user?.brandingCustomColors || {}
          return ['bg', 'primary', 'secondary', 'accent'].some((k) => (this.customColors[k] || '').toLowerCase() !== (savedCustom[k] || '').toLowerCase())
        }
        return false
      }
      const savedScheme = this.serverSettings?.brandingColorScheme || 'default'
      const savedAllow = this.serverSettings?.brandingAllowUserColorOverride !== false
      if (this.colorScheme !== savedScheme || this.allowUserColorOverrideSetting !== savedAllow) return true
      if (this.colorScheme === 'custom') {
        const savedCustom = this.serverSettings?.brandingCustomColors || {}
        return ['bg', 'primary', 'secondary', 'accent'].some((k) => (this.customColors[k] || '').toLowerCase() !== (savedCustom[k] || '').toLowerCase())
      }
      return false
    },
    // This is flipped because alt view was the default until v0.9.61-beta
    enableBookshelfView: {
      get() {
        return !this.settings.enableAltView
      },
      set(val) {
        this.settings.enableAltView = !val
      }
    },
    isiOS() {
      return this.$platform === 'ios'
    },
    jumpForwardSecondsOptions() {
      return this.$store.state.globals.jumpForwardSecondsOptions || []
    },
    jumpBackwardsSecondsOptions() {
      return this.$store.state.globals.jumpBackwardsSecondsOptions || []
    },
    languageOptionItems() {
      return this.$languageCodeOptions || []
    },
    jumpForwardOption() {
      return this.getJumpLabel(this.settings.jumpForwardTime)
    },
    jumpBackwardsOption() {
      return this.getJumpLabel(this.settings.jumpBackwardsTime)
    },
    themeOptionItems() {
      return [
        {
          text: this.$strings.LabelThemeBlack,
          value: 'black'
        },
        {
          text: this.$strings.LabelThemeDark,
          value: 'dark'
        },
        {
          text: this.$strings.LabelThemeLight,
          value: 'light'
        }
      ]
    },
    shakeSensitivityOption() {
      const item = this.shakeSensitivityItems.find((i) => i.value === this.settings.shakeSensitivity)
      return item?.text || 'Error'
    },
    hapticFeedbackOption() {
      const item = this.hapticFeedbackItems.find((i) => i.value === this.settings.hapticFeedback)
      return item?.text || 'Error'
    },
    languageOption() {
      return this.languageOptionItems.find((i) => i.value === this.settings.languageCode)?.text || ''
    },
    themeOption() {
      return this.themeOptionItems.find((i) => i.value === this.theme)?.text || ''
    },
    sleepTimerLengthOption() {
      if (!this.settings.sleepTimerLength) return this.$strings.LabelEndOfChapter
      const minutes = Number(this.settings.sleepTimerLength) / 1000 / 60
      return `${minutes} min`
    },
    autoSleepTimerRewindLengthOption() {
      const minutes = Number(this.settings.autoSleepTimerAutoRewindTime) / 1000 / 60
      return `${minutes} min`
    },
    downloadUsingCellularOption() {
      const item = this.downloadUsingCellularItems.find((i) => i.value === this.settings.downloadUsingCellular)
      return item?.text || 'Error'
    },
    streamingUsingCellularOption() {
      const item = this.streamingUsingCellularItems.find((i) => i.value === this.settings.streamingUsingCellular)
      return item?.text || 'Error'
    },
    androidAutoBrowseSeriesSequenceOrderOption() {
      const item = this.androidAutoBrowseSeriesSequenceOrderItems.find((i) => i.value === this.settings.androidAutoBrowseSeriesSequenceOrder)
      return item?.text || 'Error'
    },
    activeAndroidAutoTabs() {
      const ids = Array.isArray(this.settings.androidAutoBrowseTabs) && this.settings.androidAutoBrowseTabs.length
        ? this.settings.androidAutoBrowseTabs
        : ['continue', 'recent', 'libraries', 'downloads']
      return ids
        .map((id) => this.androidAutoTabDefinitions.find((t) => t.id === id))
        .filter(Boolean)
    },
    availableAndroidAutoTabs() {
      const activeSet = new Set(this.activeAndroidAutoTabs.map((t) => t.id))
      return this.androidAutoTabDefinitions.filter((t) => !activeSet.has(t.id))
    },
    isDefaultAndroidAutoTabs() {
      const defaults = ['continue', 'recent', 'libraries', 'downloads']
      const current = this.activeAndroidAutoTabs.map((t) => t.id)
      return current.length === defaults.length && current.every((id, i) => id === defaults[i])
    },
    moreMenuItems() {
      if (this.moreMenuSetting === 'shakeSensitivity') return this.shakeSensitivityItems
      else if (this.moreMenuSetting === 'hapticFeedback') return this.hapticFeedbackItems
      else if (this.moreMenuSetting === 'language') return this.languageOptionItems
      else if (this.moreMenuSetting === 'theme') return this.themeOptionItems
      else if (this.moreMenuSetting === 'downloadUsingCellular') return this.downloadUsingCellularItems
      else if (this.moreMenuSetting === 'streamingUsingCellular') return this.streamingUsingCellularItems
      else if (this.moreMenuSetting === 'androidAutoBrowseSeriesSequenceOrder') return this.androidAutoBrowseSeriesSequenceOrderItems
      else if (this.moreMenuSetting === 'jumpForward')
        return this.jumpForwardSecondsOptions.map((value) => ({
          text: this.getJumpLabel(value),
          value: value
        }))
      else if (this.moreMenuSetting === 'jumpBackwards')
        return this.jumpBackwardsSecondsOptions.map((value) => ({
          text: this.getJumpLabel(value),
          value: value
        }))
      return []
    },
    moreMenuSelected() {
      if (this.moreMenuSetting === 'jumpForward') return this.settings.jumpForwardTime
      if (this.moreMenuSetting === 'jumpBackwards') return this.settings.jumpBackwardsTime
      if (this.moreMenuSetting === 'language') return this.settings.languageCode
      if (this.moreMenuSetting === 'theme') return this.theme
      if (this.moreMenuSetting === 'downloadUsingCellular') return this.settings.downloadUsingCellular
      if (this.moreMenuSetting === 'streamingUsingCellular') return this.settings.streamingUsingCellular
      if (this.moreMenuSetting === 'androidAutoBrowseSeriesSequenceOrder') return this.settings.androidAutoBrowseSeriesSequenceOrder
      if (this.moreMenuSetting === 'shakeSensitivity') return this.settings.shakeSensitivity
      if (this.moreMenuSetting === 'hapticFeedback') return this.settings.hapticFeedback
      return null
    }
  },
  methods: {
    sleepTimerLengthModalSelection(value) {
      this.settings.sleepTimerLength = value
      this.saveSettings()
    },
    showAutoSleepTimerRewindLengthModalSelection(value) {
      this.settings.autoSleepTimerAutoRewindTime = value
      this.saveSettings()
    },
    showSleepTimerOptions() {
      this.showSleepTimerLengthModal = true
    },
    showAutoSleepTimerRewindOptions() {
      this.showAutoSleepTimerRewindLengthModal = true
    },
    toggleShowAudibleRatings() {
      this.$store.commit('setHideAudibleRatings', this.showAudibleRatingsLocal)
    },
    showHapticFeedbackOptions() {
      this.moreMenuSetting = 'hapticFeedback'
      this.showMoreMenuDialog = true
    },
    showShakeSensitivityOptions() {
      this.moreMenuSetting = 'shakeSensitivity'
      this.showMoreMenuDialog = true
    },
    showLanguageOptions() {
      this.moreMenuSetting = 'language'
      this.showMoreMenuDialog = true
    },
    showThemeOptions() {
      this.moreMenuSetting = 'theme'
      this.showMoreMenuDialog = true
    },
    showJumpForwardOptions() {
      this.moreMenuSetting = 'jumpForward'
      this.showMoreMenuDialog = true
    },
    showJumpBackwardsOptions() {
      this.moreMenuSetting = 'jumpBackwards'
      this.showMoreMenuDialog = true
    },
    showDownloadUsingCellularOptions() {
      this.moreMenuSetting = 'downloadUsingCellular'
      this.showMoreMenuDialog = true
    },
    showStreamingUsingCellularOptions() {
      this.moreMenuSetting = 'streamingUsingCellular'
      this.showMoreMenuDialog = true
    },
    showAndroidAutoBrowseSeriesSequenceOrderOptions() {
      this.moreMenuSetting = 'androidAutoBrowseSeriesSequenceOrder'
      this.showMoreMenuDialog = true
    },
    clickMenuAction(action) {
      this.showMoreMenuDialog = false
      if (this.moreMenuSetting === 'shakeSensitivity') {
        this.settings.shakeSensitivity = action
        this.saveSettings()
      } else if (this.moreMenuSetting === 'hapticFeedback') {
        this.settings.hapticFeedback = action
        this.hapticFeedbackUpdated(action)
      } else if (this.moreMenuSetting === 'language') {
        this.settings.languageCode = action
        this.saveSettings()
      } else if (this.moreMenuSetting === 'theme') {
        this.theme = action
        this.saveTheme(action)
      } else if (this.moreMenuSetting === 'downloadUsingCellular') {
        this.settings.downloadUsingCellular = action
        this.saveSettings()
      } else if (this.moreMenuSetting === 'streamingUsingCellular') {
        this.settings.streamingUsingCellular = action
        this.saveSettings()
      } else if (this.moreMenuSetting === 'androidAutoBrowseSeriesSequenceOrder') {
        this.settings.androidAutoBrowseSeriesSequenceOrder = action
        this.saveSettings()
      } else if (this.moreMenuSetting === 'jumpForward') {
        this.settings.jumpForwardTime = action
        this.saveSettings()
      } else if (this.moreMenuSetting === 'jumpBackwards') {
        this.settings.jumpBackwardsTime = action
        this.saveSettings()
      }
    },
    saveTheme(theme) {
      document.documentElement.dataset.theme = theme
      this.$localStore.setTheme(theme)
    },
    loadColorThemeForm() {
      const baseDefaults = BRANDING_PRESETS[0].colors
      if (this.colorThemeScope === 'global' && this.userIsAdminOrUp) {
        const serverScheme = this.serverSettings?.brandingColorScheme || 'default'
        this.colorScheme = serverScheme
        this.allowUserColorOverrideSetting = this.serverSettings?.brandingAllowUserColorOverride !== false
        const sourceColors = serverScheme === 'custom' && this.serverSettings?.brandingCustomColors ? this.serverSettings.brandingCustomColors : getPresetById(serverScheme).colors
        this.customColors = {
          bg: sourceColors.bg || baseDefaults.bg,
          primary: sourceColors.primary || baseDefaults.primary,
          secondary: sourceColors.secondary || baseDefaults.secondary,
          accent: sourceColors.accent || baseDefaults.accent
        }
      } else {
        this.colorThemeScope = 'user'
        const userScheme = this.user?.brandingColorScheme || 'server-default'
        this.colorScheme = userScheme
        let sourceColors = this.serverDefaultPalette
        if (userScheme === 'custom' && this.user?.brandingCustomColors) {
          sourceColors = this.user.brandingCustomColors
        } else if (userScheme !== 'server-default' && userScheme !== 'custom') {
          sourceColors = getPresetById(userScheme).colors
        }
        this.customColors = {
          bg: sourceColors.bg || baseDefaults.bg,
          primary: sourceColors.primary || baseDefaults.primary,
          secondary: sourceColors.secondary || baseDefaults.secondary,
          accent: sourceColors.accent || baseDefaults.accent
        }
      }
      this.hasUnsavedColorPreview = false
    },
    setColorThemeScope(scope) {
      if (this.colorThemeScope === scope) return
      if (this.hasUnsavedColorPreview) {
        this.$branding.reapplyFromStore()
      }
      this.colorThemeScope = scope
      this.loadColorThemeForm()
    },
    selectColorScheme(schemeId) {
      this.colorScheme = schemeId
      if (schemeId !== 'custom' && schemeId !== 'server-default') {
        const presetColors = getPresetById(schemeId).colors
        this.customColors = { ...presetColors }
      }
      this.previewColorTheme()
    },
    onCustomColorInput() {
      if (this.colorScheme !== 'custom') {
        this.colorScheme = 'custom'
      }
      this.previewColorTheme()
    },
    toggleAllowUserColorOverride() {
      this.allowUserColorOverrideSetting = !this.allowUserColorOverrideSetting
    },
    previewColorTheme() {
      const serverBranding = this.serverDefaultBranding
      const serverAddress = this.$store.getters['user/getServerAddress']
      if (this.colorThemeScope === 'user' && this.colorScheme === 'server-default') {
        this.$branding.apply(serverBranding, serverAddress, { persist: false })
      } else {
        this.$branding.apply(
          {
            ...serverBranding,
            colorScheme: this.colorScheme,
            customColors: this.colorScheme === 'custom' ? { ...this.customColors } : null
          },
          serverAddress,
          { persist: false }
        )
      }
      this.hasUnsavedColorPreview = true
    },
    resetColorThemePreview() {
      this.$branding.reapplyFromStore()
      this.loadColorThemeForm()
    },
    async saveColorTheme() {
      if (this.savingColorTheme) return
      this.savingColorTheme = true
      try {
        if (this.colorThemeScope === 'global' && this.userIsAdminOrUp) {
          const payload = {
            brandingColorScheme: this.colorScheme,
            brandingCustomColors: this.colorScheme === 'custom' ? { ...this.customColors } : null,
            brandingAllowUserColorOverride: this.allowUserColorOverrideSetting
          }
          const res = await this.$nativeHttp.patch('/api/settings', payload)
          if (res?.serverSettings) {
            this.$store.commit('setServerSettings', res.serverSettings)
          }
          this.hasUnsavedColorPreview = false
          this.$branding.reapplyFromStore()
          this.loadColorThemeForm()
          this.$toast.success('Server default color theme saved')
        } else {
          const payload =
            this.colorScheme === 'server-default'
              ? { colorScheme: null, customColors: null }
              : {
                  colorScheme: this.colorScheme,
                  customColors: this.colorScheme === 'custom' ? { ...this.customColors } : null
                }
          const res = await this.$nativeHttp.patch('/api/me/branding', payload)
          if (res?.user) {
            this.$store.commit('user/setUser', res.user)
          }
          this.hasUnsavedColorPreview = false
          this.$branding.reapplyFromStore()
          this.loadColorThemeForm()
          this.$toast.success('Color theme saved')
        }
      } catch (error) {
        console.error('Failed to save color theme', error)
        const msg = error?.message || 'Failed to save color theme'
        this.$toast.error(msg)
      } finally {
        this.savingColorTheme = false
      }
    },
    autoSleepTimerTimeUpdated(val) {
      if (!val) return // invalid times return falsy
      this.saveSettings()
    },
    androidAutoBrowseLimitForGroupingUpdated(val) {
      if (!val) return // invalid times return falsy
      if (val > 1000) val = 1000
      if (val < 30) val = 30
      this.saveSettings()
    },
    moveAndroidAutoTab(index, delta) {
      const tabs = [...this.activeAndroidAutoTabs.map((t) => t.id)]
      const target = index + delta
      if (target < 0 || target >= tabs.length) return
      const [moved] = tabs.splice(index, 1)
      tabs.splice(target, 0, moved)
      this.settings.androidAutoBrowseTabs = tabs
      this.saveSettings()
    },
    removeAndroidAutoTab(tabId) {
      const tabs = this.activeAndroidAutoTabs.map((t) => t.id).filter((id) => id !== tabId)
      if (!tabs.length) return
      this.settings.androidAutoBrowseTabs = tabs
      this.saveSettings()
    },
    addAndroidAutoTab(tabId) {
      const tabs = this.activeAndroidAutoTabs.map((t) => t.id)
      if (tabs.includes(tabId)) return
      tabs.push(tabId)
      this.settings.androidAutoBrowseTabs = tabs
      this.saveSettings()
    },
    resetAndroidAutoTabs() {
      this.settings.androidAutoBrowseTabs = ['continue', 'recent', 'libraries', 'downloads']
      this.saveSettings()
    },
    hapticFeedbackUpdated(val) {
      this.$store.commit('globals/setHapticFeedback', val)
      this.saveSettings()
    },
    showInfo(setting) {
      if (this.settingInfo[setting]) {
        Dialog.alert({
          title: this.settingInfo[setting].name,
          message: this.settingInfo[setting].message
        })
      }
    },
    async showConfirmMp3IndexSeeking() {
      const confirmResult = await Dialog.confirm({
        title: this.settingInfo.enableMp3IndexSeeking.name,
        message: this.settingInfo.enableMp3IndexSeeking.message,
        cancelButtonTitle: 'View More'
      })
      if (!confirmResult.value) {
        window.open('https://exoplayer.dev/troubleshooting.html#why-is-seeking-inaccurate-in-some-mp3-files', '_blank')
      }
    },
    toggleEnableMp3IndexSeeking() {
      this.settings.enableMp3IndexSeeking = !this.settings.enableMp3IndexSeeking
      this.saveSettings()
    },
    toggleAutoSleepTimer() {
      this.settings.autoSleepTimer = !this.settings.autoSleepTimer
      this.saveSettings()
    },
    toggleAutoSleepTimerAutoRewind() {
      this.settings.autoSleepTimerAutoRewind = !this.settings.autoSleepTimerAutoRewind
      this.saveSettings()
    },
    toggleDisableSleepTimerFadeOut() {
      this.settings.disableSleepTimerFadeOut = !this.settings.disableSleepTimerFadeOut
      this.saveSettings()
    },
    toggleDisableShakeToResetSleepTimer() {
      this.settings.disableShakeToResetSleepTimer = !this.settings.disableShakeToResetSleepTimer
      this.saveSettings()
    },
    toggleDisableSleepTimerResetFeedback() {
      this.settings.disableSleepTimerResetFeedback = !this.settings.disableSleepTimerResetFeedback
      this.saveSettings()
    },
    toggleSleepTimerAlmostDoneChime() {
      this.settings.enableSleepTimerAlmostDoneChime = !this.settings.enableSleepTimerAlmostDoneChime
      this.saveSettings()
    },
    toggleDisableAutoRewind() {
      this.settings.disableAutoRewind = !this.settings.disableAutoRewind
      this.saveSettings()
    },
    toggleEnableAltView() {
      this.settings.enableAltView = !this.settings.enableAltView
      this.saveSettings()
    },
    toggleAllowSeekingOnMediaControls() {
      this.settings.allowSeekingOnMediaControls = !this.settings.allowSeekingOnMediaControls
      this.saveSettings()
    },
    toggleShowChapterProgress() {
      this.settings.showChapterProgress = !this.settings.showChapterProgress
      this.saveSettings()
    },
    getCurrentOrientation() {
      const orientation = window.screen?.orientation || {}
      const type = orientation.type || ''

      if (type.includes('landscape')) return 'LANDSCAPE'
      return 'PORTRAIT' // default
    },
    toggleLockOrientation() {
      this.lockCurrentOrientation = !this.lockCurrentOrientation
      if (this.lockCurrentOrientation) {
        this.settings.lockOrientation = this.getCurrentOrientation()
      } else {
        this.settings.lockOrientation = 'NONE'
      }
      this.$setOrientationLock(this.settings.lockOrientation)
      this.saveSettings()
    },
    async saveSettings() {
      await this.$hapticsImpact()
      const updatedDeviceData = await this.$db.updateDeviceSettings({ ...this.settings })
      if (updatedDeviceData) {
        this.$store.commit('setDeviceData', updatedDeviceData)
        this.deviceData = updatedDeviceData
        this.$setLanguageCode(updatedDeviceData.deviceSettings?.languageCode || 'en-us')
        this.setDeviceSettings()
      }
    },
    setDeviceSettings() {
      const deviceSettings = this.deviceData.deviceSettings || {}
      this.settings.disableAutoRewind = !!deviceSettings.disableAutoRewind
      this.settings.enableAltView = !!deviceSettings.enableAltView
      this.settings.allowSeekingOnMediaControls = !!deviceSettings.allowSeekingOnMediaControls
      this.settings.showChapterProgress = !!deviceSettings.showChapterProgress
      this.settings.jumpForwardTime = deviceSettings.jumpForwardTime || 10
      this.settings.jumpBackwardsTime = deviceSettings.jumpBackwardsTime || 10
      this.settings.enableMp3IndexSeeking = !!deviceSettings.enableMp3IndexSeeking

      this.settings.lockOrientation = deviceSettings.lockOrientation || 'NONE'
      this.lockCurrentOrientation = this.settings.lockOrientation !== 'NONE'
      this.settings.hapticFeedback = deviceSettings.hapticFeedback || 'LIGHT'

      this.settings.disableShakeToResetSleepTimer = !!deviceSettings.disableShakeToResetSleepTimer
      this.settings.shakeSensitivity = deviceSettings.shakeSensitivity || 'MEDIUM'
      this.settings.autoSleepTimer = !!deviceSettings.autoSleepTimer
      this.settings.autoSleepTimerStartTime = deviceSettings.autoSleepTimerStartTime || '22:00'
      this.settings.autoSleepTimerEndTime = deviceSettings.autoSleepTimerEndTime || '06:00'
      this.settings.sleepTimerLength = !isNaN(deviceSettings.sleepTimerLength) ? deviceSettings.sleepTimerLength : 900000 // 15 minutes
      this.settings.disableSleepTimerFadeOut = !!deviceSettings.disableSleepTimerFadeOut
      this.settings.disableSleepTimerResetFeedback = !!deviceSettings.disableSleepTimerResetFeedback
      this.settings.enableSleepTimerAlmostDoneChime = !!deviceSettings.enableSleepTimerAlmostDoneChime

      this.settings.autoSleepTimerAutoRewind = !!deviceSettings.autoSleepTimerAutoRewind
      this.settings.autoSleepTimerAutoRewindTime = !isNaN(deviceSettings.autoSleepTimerAutoRewindTime) ? deviceSettings.autoSleepTimerAutoRewindTime : 300000 // 5 minutes

      this.settings.languageCode = deviceSettings.languageCode || 'en-us'

      this.settings.downloadUsingCellular = deviceSettings.downloadUsingCellular || 'ALWAYS'
      this.settings.streamingUsingCellular = deviceSettings.streamingUsingCellular || 'ALWAYS'

      this.settings.androidAutoBrowseLimitForGrouping = deviceSettings.androidAutoBrowseLimitForGrouping
      this.settings.androidAutoBrowseSeriesSequenceOrder = deviceSettings.androidAutoBrowseSeriesSequenceOrder || 'ASC'
      this.settings.androidAutoBrowseTabs =
        Array.isArray(deviceSettings.androidAutoBrowseTabs) && deviceSettings.androidAutoBrowseTabs.length
          ? [...deviceSettings.androidAutoBrowseTabs]
          : ['continue', 'recent', 'libraries', 'downloads']
    },
    async init() {
      this.loading = true
      this.theme = (await this.$localStore.getTheme()) || 'dark'
      this.deviceData = await this.$db.getDeviceData()
      this.$store.commit('setDeviceData', this.deviceData)
      this.setDeviceSettings()
      if (this.showColorThemeSection) {
        this.loadColorThemeForm()
      }
      this.loading = false
    }
  },
  watch: {
    user() {
      if (this.showColorThemeSection && !this.hasUnsavedColorPreview) {
        this.loadColorThemeForm()
      }
    },
    serverSettings() {
      if (this.showColorThemeSection && !this.hasUnsavedColorPreview) {
        this.loadColorThemeForm()
      }
    }
  },
  mounted() {
    this.init()
  },
  beforeDestroy() {
    if (this.hasUnsavedColorPreview) {
      this.$branding.reapplyFromStore()
    }
  }
}
</script>
