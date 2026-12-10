<template>
  <div v-if="show" :data-theme="ereaderTheme" class="group fixed top-0 left-0 right-0 layout-wrapper w-full z-40 pt-8 data-[theme=black]:bg-black data-[theme=black]:text-white data-[theme=dark]:bg-[#232323] data-[theme=dark]:text-white data-[theme=light]:bg-white data-[theme=light]:text-black" :class="{ 'reader-player-open': isPlayerOpen }">
    <!-- toolbar -->
    <div class="w-full px-2 fixed top-0 left-0 z-30 transition-transform bg-bg text-fg" :class="`${showingToolbar ? 'translate-y-0' : '-translate-y-36'} ${isIos ? 'pt-14 h-36' : 'pt-10 h-32'}`" :style="{ boxShadow: showingToolbar ? '0px 8px 8px #11111155' : '' }" @touchstart.stop @mousedown.stop @touchend.stop @mouseup.stop>
      <div class="flex items-center mb-2">
        <button type="button" class="inline-flex mx-2" @click.stop="show = false">
          <span class="material-symbols text-3xl text-fg">chevron_left</span>
        </button>
        <div class="flex-grow" />
        <button v-if="isComic || isEpub" type="button" class="inline-flex mx-2" @click.stop="clickTOCBtn">
          <span class="material-symbols text-2xl text-fg">format_list_bulleted</span>
        </button>
        <button v-if="isEpub" type="button" class="inline-flex mx-2" @click.stop="clickSettingsBtn">
          <span class="material-symbols text-2xl text-fg">settings</span>
        </button>
        <button v-if="comicHasMetadata" type="button" class="inline-flex mx-2" @click.stop="clickMetadataBtn">
          <span class="material-symbols text-2xl text-fg">more</span>
        </button>
      </div>

      <p class="text-center truncate">{{ title }}</p>
    </div>

    <!-- ereader -->
    <component v-if="readerComponentName" ref="readerComponent" :is="readerComponentName" :url="ebookUrl" :library-item="selectedLibraryItem" :is-local="isLocal" :keep-progress="keepProgress" :showing-toolbar="showingToolbar" @touchstart="touchstart" @touchend="touchend" @loaded="readerLoaded" @highlights-updated="onHighlightsUpdated" @read-along-changed="onReadAlongChanged" @setting-changed="onReaderSettingChanged" @hook:mounted="readerMounted" />

    <!-- table of contents & highlights modal -->
    <modals-fullscreen-modal v-model="showTOCModal" :theme="ereaderTheme">
      <div class="flex items-end justify-between h-20 px-4 pb-2 border-b border-border/40">
        <div v-if="isEpub" class="flex items-center gap-4">
          <button type="button" class="text-base font-semibold pb-1 border-b-2 transition-opacity" :class="tocTab === 'toc' ? 'border-accent opacity-100' : 'border-transparent opacity-60'" @click.stop="tocTab = 'toc'">
            {{ $strings.HeaderTableOfContents }}
          </button>
          <button type="button" class="text-base font-semibold pb-1 border-b-2 transition-opacity flex items-center gap-1.5" :class="tocTab === 'highlights' ? 'border-accent opacity-100' : 'border-transparent opacity-60'" @click.stop="tocTab = 'highlights'">
            <span>{{ $strings.LabelEpub3Highlights || 'Highlights' }}</span>
            <span v-if="highlights.length" class="text-xs px-1.5 py-0.5 rounded-full bg-fg/15 leading-none">{{ highlights.length }}</span>
          </button>
        </div>
        <h1 v-else class="text-lg">{{ $strings.HeaderTableOfContents }}</h1>
        <button class="flex pb-1" @click.stop="showTOCModal = false">
          <span class="material-symbols">close</span>
        </button>
      </div>

      <!-- chapters list -->
      <div v-if="!isEpub || tocTab === 'toc'" class="w-full overflow-y-auto overflow-x-hidden h-full max-h-[calc(100vh-85px)]">
        <div class="w-full h-full px-4 py-2">
          <ul>
            <li v-for="chapter in chapters" :key="chapter.id" class="py-1">
              <a :href="chapter.href" class="opacity-80 hover:opacity-100" @click.prevent="goToChapter(chapter.href)">{{ chapter.label }}</a>
              <ul v-if="chapter.subitems.length">
                <li v-for="subchapter in chapter.subitems" :key="subchapter.id" class="py-1 pl-4">
                  <a :href="subchapter.href" class="opacity-80 hover:opacity-100" @click.prevent="goToChapter(subchapter.href)">{{ subchapter.label }}</a>
                </li>
              </ul>
            </li>
          </ul>
          <div v-if="!chapters.length" class="flex h-full items-center justify-center">
            <p class="text-xl">{{ $strings.MessageNoChapters }}</p>
          </div>
        </div>
      </div>

      <!-- highlights list -->
      <div v-else class="w-full overflow-y-auto overflow-x-hidden h-full max-h-[calc(100vh-85px)]">
        <div class="w-full h-full px-4 py-3">
          <div v-if="!highlights.length" class="flex h-full items-center justify-center text-center px-6">
            <p class="text-base opacity-70">{{ $strings.LabelEpub3NoHighlights || 'No highlights yet. Select text in the book to highlight.' }}</p>
          </div>
          <ul v-else class="space-y-2.5 pb-6">
            <li v-for="hl in highlights" :key="hl.id" class="p-3 rounded-lg border border-border/60 bg-primary/40">
              <div class="flex items-start justify-between gap-2">
                <button type="button" class="text-left text-sm flex-1 opacity-90 active:opacity-100" @click.stop="goToHighlight(hl)">
                  <span class="inline-block w-2.5 h-2.5 rounded-full mr-2 align-middle" :style="{ backgroundColor: highlightSwatchColor(hl.color) }"></span>
                  <span>"{{ hl.text }}"</span>
                </button>
                <button type="button" aria-label="Remove highlight" class="p-1 opacity-60 active:opacity-100 text-error shrink-0" @click.stop="removeHighlight(hl.id)">
                  <span class="material-symbols text-lg">delete</span>
                </button>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </modals-fullscreen-modal>

    <!-- ereader settings modal -->
    <modals-fullscreen-modal v-model="showSettingsModal" :theme="ereaderTheme" threeQuartersScreen>
      <div style="box-shadow: 0px -8px 8px #11111155">
        <div class="flex items-end justify-between h-14 px-4 pb-2 mb-6">
          <h1 class="text-lg">{{ $strings.HeaderEreaderSettings }}</h1>
          <button class="flex" @click="showSettingsModal = false">
            <span class="material-symbols">close</span>
          </button>
        </div>
        <div class="w-full overflow-y-auto overflow-x-hidden h-[calc(75vh-85px)] min-h-[320px] short:min-h-0 short:h-[calc(100vh-85px)]">
          <div class="w-full h-full px-4">
            <div class="flex items-center mb-6">
              <div class="w-32">
                <p class="text-sm">{{ $strings.LabelTheme }}</p>
              </div>
              <ui-toggle-btns v-model="ereaderSettings.theme" name="theme" :items="themeItems" @input="settingsUpdated" />
            </div>
            <div class="flex items-center mb-6">
              <div class="w-32">
                <p class="text-sm">{{ $strings.LabelFontFamily }}</p>
              </div>
              <ui-toggle-btns v-model="ereaderSettings.font" name="font" :items="fontItems" @input="settingsUpdated" />
            </div>
            <div class="flex items-center mb-6">
              <div class="w-32">
                <p class="text-sm">{{ $strings.LabelFontScale }}</p>
              </div>
              <ui-range-input v-model="ereaderSettings.fontScale" :min="5" :max="300" :step="5" input-width="180px" @input="settingsUpdated" />
            </div>
            <div class="flex items-center mb-6">
              <div class="w-32">
                <p class="text-sm">{{ $strings.LabelLineSpacing }}</p>
              </div>
              <ui-range-input v-model="ereaderSettings.lineSpacing" :min="100" :max="300" :step="5" input-width="180px" @input="settingsUpdated" />
            </div>
            <div class="flex items-center mb-6">
              <div class="w-32">
                <p class="text-sm">{{ $strings.LabelFontBoldness }}</p>
              </div>
              <ui-range-input v-model="ereaderSettings.textStroke" :min="0" :max="300" :step="5" input-width="180px" @input="settingsUpdated" />
            </div>
            <div class="flex items-center mb-6">
              <div class="w-32">
                <p class="text-sm">{{ $strings.LabelLayout }}</p>
              </div>
              <ui-toggle-btns v-model="ereaderSettings.spread" name="spread" :items="spreadItems" @input="settingsUpdated" />
            </div>
            <div class="flex items-center mb-6">
              <div class="w-32">
                <p class="text-sm">{{ $strings.LabelNavigateWithVolume }}</p>
              </div>
              <ui-toggle-btns v-model="ereaderSettings.navigateWithVolume" name="navigate-volume" :items="navigateWithVolumeItems" @input="settingsUpdated" />
            </div>
            <div class="flex items-center mb-6">
              <div class="w-32">
                <p class="text-sm">{{ $strings.LabelNavigateWithVolumeWhilePlaying }}</p>
              </div>
              <ui-toggle-btns v-model="ereaderSettings.navigateWithVolumeWhilePlaying" name="navigate-volume-playing" :items="onOffToggleButtonItems" @input="settingsUpdated" />
            </div>
            <div class="flex items-center mb-6">
              <div class="w-32">
                <p class="text-sm">{{ $strings.LabelKeepScreenAwake }}</p>
              </div>
              <ui-toggle-btns v-model="ereaderSettings.keepScreenAwake" name="keep-awake" :items="onOffToggleButtonItems" @input="settingsUpdated" />
            </div>

            <!-- EPUB3 Read-Along Settings -->
            <template v-if="isEpub">
              <div class="border-t border-border/50 pt-5 mt-2 mb-5">
                <p class="text-xs font-semibold uppercase tracking-wider opacity-60 mb-4">{{ $strings.LabelEpub3ReadAlong || 'Read-Along' }}</p>
                <div class="flex items-center mb-5">
                  <div class="w-32 shrink-0 pr-2">
                    <p class="text-sm">{{ $strings.LabelEpub3HighlightSpoken || 'Highlight Spoken' }}</p>
                  </div>
                  <ui-toggle-btns v-model="ereaderSettings.readAlongHighlight" name="read-along-highlight" :items="onOffToggleButtonItems" @input="settingsUpdated" />
                </div>
                <div v-if="ereaderSettings.readAlongHighlight" class="flex items-start mb-5">
                  <div class="w-32 shrink-0 pr-2 pt-1">
                    <p class="text-sm">{{ $strings.LabelEpub3HighlightColor || 'Highlight Color' }}</p>
                  </div>
                  <div class="flex flex-wrap gap-1.5 flex-1">
                    <button
                      v-for="item in highlightColorItems"
                      :key="item.value"
                      type="button"
                      class="px-2.5 py-1 rounded text-xs border transition-colors"
                      :class="ereaderSettings.readAlongHighlightColor === item.value ? 'bg-accent border-accent text-primary font-semibold' : 'bg-bg-toggle border-border text-fg/80'"
                      @click.stop="selectHighlightColor(item.value)"
                    >
                      {{ item.text }}
                    </button>
                  </div>
                </div>
                <div class="flex items-start mb-6">
                  <div class="w-32 shrink-0 pr-2 pt-2">
                    <p class="text-sm">{{ $strings.LabelEpub3SpeedPresets || 'Speed Presets' }}</p>
                  </div>
                  <div class="flex-1 min-w-0">
                    <ui-text-input v-model="ereaderSettings.readAlongSpeedPresets" :autofocus="false" placeholder="1, 1.2, 1.25, 1.5" class="w-full text-sm" @input="settingsUpdated" />
                    <p class="text-xs opacity-60 mt-1">{{ $strings.LabelEpub3SpeedPresetsHelp || 'Comma-separated speeds (e.g. 1, 1.2, 1.25, 1.5)' }}</p>
                  </div>
                </div>
              </div>
            </template>
          </div>
        </div>
      </div>
    </modals-fullscreen-modal>
  </div>
</template>

<script>
import { Capacitor } from '@capacitor/core'
import { VolumeButtons } from '@capacitor-community/volume-buttons'
import { KeepAwake } from '@capacitor-community/keep-awake'

export default {
  data() {
    return {
      touchstartX: 0,
      touchstartY: 0,
      touchendX: 0,
      touchendY: 0,
      touchstartTime: 0,
      touchIdentifier: null,
      showingToolbar: false,
      showTOCModal: false,
      showSettingsModal: false,
      comicHasMetadata: false,
      chapters: [],
      highlights: [],
      tocTab: 'toc',
      isReadAlongActive: false,
      isInittingWatchVolume: false,
      ereaderSettings: {
        theme: 'dark',
        font: 'serif',
        fontScale: 100,
        lineSpacing: 115,
        spread: 'auto',
        textStroke: 0,
        navigateWithVolume: 'none',
        navigateWithVolumeWhilePlaying: false,
        keepScreenAwake: false,
        readAlongHighlight: true,
        readAlongHighlightColor: 'yellow',
        readAlongChapterTrack: false,
        readAlongSpeedPresets: '1, 1.2, 1.25, 1.5'
      }
    }
  },
  watch: {
    show: {
      handler(newVal) {
        if (newVal) {
          this.comicHasMetadata = false
          this.highlights = []
          this.tocTab = 'toc'
          this.registerListeners()
          this.hideToolbar()
        } else {
          this.unregisterListeners()
          this.$showHideStatusBar(true)
        }
      }
    },
    isPlayerOpen(newVal, oldVal) {
      // Closed player
      if (!newVal && oldVal) {
        this.initWatchVolume()
      }
    }
  },
  computed: {
    show: {
      get() {
        return this.$store.state.showReader
      },
      set(val) {
        this.$store.commit('setShowReader', val)
      }
    },
    isIos() {
      return this.$platform === 'ios'
    },
    title() {
      return this.mediaMetadata.title || 'No Title'
    },
    selectedLibraryItem() {
      return this.$store.state.selectedLibraryItem
    },
    media() {
      return this.selectedLibraryItem?.media || null
    },
    mediaMetadata() {
      return this.media?.metadata || {}
    },
    ereaderTheme() {
      if (this.isEpub) return this.ereaderSettings.theme
      return document.documentElement.dataset.theme || 'dark'
    },
    spreadItems() {
      return [
        {
          text: this.$strings.LabelLayoutSinglePage,
          value: 'none'
        },
        {
          text: this.$strings.LabelLayoutAuto,
          value: 'auto'
        }
      ]
    },
    navigateWithVolumeItems() {
      return [
        {
          text: this.$strings.LabelOn,
          value: 'enabled'
        },
        {
          text: this.$strings.LabelNavigateWithVolumeMirrored,
          value: 'mirrored'
        },
        {
          text: this.$strings.LabelOff,
          value: 'none'
        }
      ]
    },
    onOffToggleButtonItems() {
      return [
        {
          text: this.$strings.LabelOn,
          value: true
        },
        {
          text: this.$strings.LabelOff,
          value: false
        }
      ]
    },
    themeItems() {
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
    fontItems() {
      return [
        {
          text: this.$strings.LabelFontFamilySans,
          value: 'sans-serif'
        },
        {
          text: this.$strings.LabelFontFamilySerif,
          value: 'serif'
        }
      ]
    },
    highlightColorItems() {
      return [
        { text: 'Yellow', value: 'yellow' },
        { text: 'Blue', value: 'blue' },
        { text: 'Green', value: 'green' },
        { text: 'Orange', value: 'orange' },
        { text: 'Underline', value: 'underline' }
      ]
    },
    readerComponentName() {
      if (this.ebookType === 'epub') return 'readers-epub-reader'
      else if (this.ebookType === 'mobi') return 'readers-mobi-reader'
      else if (this.ebookType === 'comic') return 'readers-comic-reader'
      else if (this.ebookType === 'pdf') return 'readers-pdf-reader'
      return null
    },
    ebookFile() {
      if (!this.media) return null
      // ebook file id is passed when reading a supplementary ebook
      if (this.ebookFileId) {
        return this.selectedLibraryItem.libraryFiles.find((lf) => lf.ino === this.ebookFileId)
      }
      // Forked servers (v2.38.0+epub3.x): prefer the linked/effective EPUB3 served from /api/items/:id/epub3
      if (this.useLinkedEpub3) {
        return {
          ...(this.selectedLibraryItem.epub3File || this.media.ebookFile || {}),
          ebookFormat: 'epub',
          isLinkedEpub3: true
        }
      }
      if (this.media.ebookFile) return this.media.ebookFile
      // Minified library items only include ebookFormat
      if (this.media.ebookFormat) return { ebookFormat: this.media.ebookFormat }
      return null
    },
    useLinkedEpub3() {
      const item = this.selectedLibraryItem
      if (!item || this.ebookFileId || item.isLocal) return false
      if (!this.$store.getters['user/getUserCanAccessEpub3ReadAlong']) return false
      if (this.media?.ebookFile?.isLocal || this.media?.ebookFile?.localFileId) return false
      return !!(item.epub3File || item.hasEpub3)
    },
    ebookFormat() {
      if (!this.ebookFile) return null
      // Use file extension for supplementary ebook
      if (!this.ebookFile.ebookFormat) {
        return this.ebookFile.metadata.ext.toLowerCase().slice(1)
      }
      return this.ebookFile.ebookFormat
    },
    ebookType() {
      if (this.isMobi) return 'mobi'
      else if (this.isEpub) return 'epub'
      else if (this.isPdf) return 'pdf'
      else if (this.isComic) return 'comic'
      return null
    },
    isEpub() {
      return this.ebookFormat == 'epub'
    },
    isMobi() {
      return this.ebookFormat == 'mobi' || this.ebookFormat == 'azw3'
    },
    isPdf() {
      return this.ebookFormat == 'pdf'
    },
    isComic() {
      return this.ebookFormat == 'cbz' || this.ebookFormat == 'cbr'
    },
    isLocal() {
      return !!this.ebookFile?.isLocal || !!this.ebookFile?.localFileId
    },
    localContentUrl() {
      return this.ebookFile?.contentUrl
    },
    ebookUrl() {
      if (!this.ebookFile) return null
      if (this.localContentUrl) {
        return Capacitor.convertFileSrc(this.localContentUrl)
      }

      if (this.ebookFileId) {
        return `/api/items/${this.selectedLibraryItem.id}/ebook/${this.ebookFileId}`
      }
      if (this.ebookFile.isLinkedEpub3) {
        return `/api/items/${this.selectedLibraryItem.id}/epub3`
      }
      return `/api/items/${this.selectedLibraryItem.id}/ebook`
    },
    isPlayerOpen() {
      return this.$store.getters['getIsPlayerOpen']
    },
    keepProgress() {
      return this.$store.state.ereaderKeepProgress
    },
    ebookFileId() {
      return this.$store.state.ereaderFileId
    }
  },
  methods: {
    settingsUpdated() {
      this.$refs.readerComponent?.updateSettings?.(this.ereaderSettings)
      localStorage.setItem('ereaderSettings', JSON.stringify(this.ereaderSettings))

      this.initWatchVolume()
      this.initKeepScreenAwake()
    },
    selectHighlightColor(color) {
      this.ereaderSettings.readAlongHighlightColor = color
      this.settingsUpdated()
    },
    goToChapter(href) {
      this.showTOCModal = false
      this.$refs.readerComponent?.goToChapter(href)
    },
    goToHighlight(hl) {
      this.showTOCModal = false
      this.$refs.readerComponent?.goToChapter?.(hl.cfiRange)
    },
    removeHighlight(id) {
      this.$refs.readerComponent?.removeUserHighlight?.(id)
    },
    onHighlightsUpdated(list) {
      this.highlights = Array.isArray(list) ? list : []
    },
    onReadAlongChanged(active) {
      this.isReadAlongActive = !!active
      this.initWatchVolume()
    },
    highlightSwatchColor(color) {
      const map = {
        yellow: '#facc15',
        blue: '#38bdf8',
        green: '#4ade80',
        orange: '#fb923c'
      }
      return map[color] || '#facc15'
    },
    readerMounted() {
      if (this.isEpub) {
        this.loadEreaderSettings()
      }
    },
    readerLoaded(data) {
      if (this.isComic) {
        this.comicHasMetadata = data.hasMetadata
      }
    },
    onReaderSettingChanged({ key, value } = {}) {
      if (key && key in this.ereaderSettings) {
        this.$set(this.ereaderSettings, key, value)
      }
    },
    clickMetadataBtn() {
      this.$refs.readerComponent?.clickShowInfoMenu()
    },
    clickTOCBtn() {
      this.hideToolbar()
      if (this.isComic) {
        this.$refs.readerComponent?.clickShowPageMenu?.()
      } else {
        this.chapters = this.$refs.readerComponent?.chapters || []
        if (this.isEpub && Array.isArray(this.$refs.readerComponent?.userHighlights)) {
          this.highlights = this.$refs.readerComponent.userHighlights
        } else if (!this.isEpub) {
          this.tocTab = 'toc'
        }
        this.showTOCModal = true
      }
    },
    clickSettingsBtn() {
      this.hideToolbar()
      this.showSettingsModal = true
    },
    next() {
      if (this.$refs.readerComponent && this.$refs.readerComponent.next) {
        this.$refs.readerComponent.next()
      }
    },
    prev() {
      if (this.$refs.readerComponent && this.$refs.readerComponent.prev) {
        this.$refs.readerComponent.prev()
      }
    },
    handleGesture() {
      // Touch must be less than 1s. Must be > 60px drag and X distance > Y distance
      const touchTimeMs = Date.now() - this.touchstartTime
      if (touchTimeMs >= 1000) {
        return
      }

      const touchDistanceX = Math.abs(this.touchendX - this.touchstartX)
      const touchDistanceY = Math.abs(this.touchendY - this.touchstartY)
      const touchDistance = Math.sqrt(Math.pow(this.touchstartX - this.touchendX, 2) + Math.pow(this.touchstartY - this.touchendY, 2))
      if (touchDistance < 30) {
        if (this.showSettingsModal) {
          this.showSettingsModal = false
        } else {
          this.toggleToolbar()
        }
        return
      }

      if (touchDistanceX < 60 || touchDistanceY > touchDistanceX) {
        return
      }
      this.hideToolbar()
      if (!this.isEpub) {
        if (this.touchendX < this.touchstartX) {
          this.next()
        }
        if (this.touchendX > this.touchstartX) {
          this.prev()
        }
      }
    },
    showToolbar() {
      this.showingToolbar = true
      this.$showHideStatusBar(true)
    },
    hideToolbar() {
      this.showingToolbar = false
      this.$showHideStatusBar(false)
    },
    toggleToolbar() {
      if (this.showingToolbar) this.hideToolbar()
      else this.showToolbar()
    },
    touchstart(e) {
      // Ignore rapid touch
      if (this.touchstartTime && Date.now() - this.touchstartTime < 250) {
        return
      }

      this.touchstartX = e.touches[0].screenX
      this.touchstartY = e.touches[0].screenY
      this.touchstartTime = Date.now()
      this.touchIdentifier = e.touches[0].identifier
    },
    touchend(e) {
      if (this.touchIdentifier !== e.changedTouches[0].identifier) {
        return
      }

      this.touchendX = e.changedTouches[0].screenX
      this.touchendY = e.changedTouches[0].screenY
      this.handleGesture()
    },
    closeEvt() {
      this.show = false
    },
    loadEreaderSettings() {
      try {
        const settings = localStorage.getItem('ereaderSettings')
        if (settings) {
          const _ereaderSettings = JSON.parse(settings)
          for (const key in this.ereaderSettings) {
            if (_ereaderSettings[key] !== undefined) {
              this.ereaderSettings[key] = _ereaderSettings[key]
            }
          }
          this.settingsUpdated()
        } else {
          this.$refs.readerComponent?.updateSettings?.(this.ereaderSettings)
        }
      } catch (error) {
        console.error('Failed to load ereader settings', error)
      }
    },
    async initWatchVolume() {
      if (this.isInittingWatchVolume || !this.isEpub) return
      this.isInittingWatchVolume = true
      const isWatching = await VolumeButtons.isWatching()

      const isReadAlong = this.isReadAlongActive || this.useLinkedEpub3 || !!this.ebookFile?.hasMediaOverlays
      const allowVolumeNav = this.ereaderSettings.navigateWithVolume !== 'none' && (this.ereaderSettings.navigateWithVolumeWhilePlaying || (!this.isPlayerOpen && !isReadAlong))

      if (allowVolumeNav) {
        if (!isWatching.value) {
          const options = {
            disableSystemVolumeHandler: true,
            suppressVolumeIndicator: true
          }
          await VolumeButtons.watchVolume(options, this.volumePressed)
        }
      } else if (isWatching.value) {
        await VolumeButtons.clearWatch().catch((error) => {
          console.error('Failed to clear volume watch', error)
        })
      }

      this.isInittingWatchVolume = false
    },
    async initKeepScreenAwake() {
      try {
        if (this.ereaderSettings.keepScreenAwake) {
          await KeepAwake.keepAwake()
          console.log('Reader keep screen awake enabled')
        } else {
          await KeepAwake.allowSleep()
          console.log('Reader keep screen awake disabled')
        }
      } catch (error) {
        console.error('Failed to init keep screen awake', error)
      }
    },
    registerListeners() {
      this.$eventBus.$on('close-ebook', this.closeEvt)
      document.body.addEventListener('touchstart', this.touchstart)
      document.body.addEventListener('touchend', this.touchend)
      this.initWatchVolume()
      this.initKeepScreenAwake()
    },
    unregisterListeners() {
      this.$eventBus.$off('close-ebook', this.closeEvt)
      document.body.removeEventListener('touchstart', this.touchstart)
      document.body.removeEventListener('touchend', this.touchend)
      VolumeButtons.clearWatch().catch((error) => {
        console.error('Failed to clear volume watch', error)
      })
      KeepAwake.allowSleep().catch((error) => {
        console.error('Failed to allow sleep', error)
      })
    },
    volumePressed(e) {
      if (this.ereaderSettings.navigateWithVolume == 'enabled') {
        if (e.direction == 'up') {
          this.prev()
        } else {
          this.next()
        }
      } else if (this.ereaderSettings.navigateWithVolume == 'mirrored') {
        if (e.direction == 'down') {
          this.prev()
        } else {
          this.next()
        }
      }
    }
  },
  beforeDestroy() {
    this.unregisterListeners()
  }
}
</script>
