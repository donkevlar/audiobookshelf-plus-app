<template>
  <div id="epub-frame" class="w-full relative" :style="epubFrameStyle">
    <div id="viewer" ref="viewer" class="h-full w-full"></div>

    <!-- Loading / download progress overlay (large EPUB3 files can take a while) -->
    <div v-if="isLoadingBook || loadError" class="absolute inset-0 z-20 flex items-center justify-center px-8" :class="isLightTheme ? 'bg-white text-black' : isDarkTheme ? 'bg-[#232323] text-white' : 'bg-black text-white'" @touchstart.stop @touchend.stop @mousedown.stop @mouseup.stop>
      <div class="w-full max-w-xs flex flex-col items-center text-center">
        <template v-if="loadError">
          <span class="material-symbols text-4xl text-error mb-3">error</span>
          <p class="text-sm font-medium mb-1">{{ $strings.MessageFailedToLoadEbook }}</p>
          <p class="text-xs opacity-70 mb-4 break-words">{{ loadError }}</p>
          <ui-btn small color="primary" @click="retryInitEpub">{{ $strings.ButtonRetry }}</ui-btn>
        </template>
        <template v-else>
          <p class="text-sm font-medium mb-3">{{ loadStatusText }}</p>
          <div class="w-full h-2 rounded-full bg-fg/15 overflow-hidden mb-2">
            <div v-if="downloadProgressPercent !== null" class="h-full bg-success rounded-full transition-all duration-150" :style="{ width: downloadProgressPercent + '%' }"></div>
            <div v-else class="h-full w-1/2 bg-success/80 rounded-full animate-pulse mx-auto"></div>
          </div>
          <p v-if="formattedDownloadProgress" class="text-xs font-mono opacity-70">{{ formattedDownloadProgress }}</p>
        </template>
      </div>
    </div>

    <!-- Floating Text Selection Highlight Toolbar -->
    <div
      v-if="pendingSelection"
      class="fixed left-1/2 -translate-x-1/2 z-40 px-3 py-2 rounded-full bg-bg text-fg border border-border shadow-xl flex items-center gap-2 text-xs"
      :style="{ bottom: popoverBottomPx + 'px' }"
      @touchstart.stop
      @touchend.stop
      @mousedown.stop
      @mouseup.stop
    >
      <button
        v-for="swatch in userHighlightSwatches"
        :key="swatch.id"
        type="button"
        :aria-label="`Highlight ${swatch.label}`"
        class="w-6 h-6 rounded-full border-2 border-white/60 active:scale-95 transition-transform"
        :style="{ backgroundColor: swatch.hex }"
        @click.stop="applyUserHighlight(swatch.id)"
      ></button>
      <button
        v-if="pendingSelection.cue && hasReadAlongBar"
        type="button"
        aria-label="Play from here"
        class="px-2 py-1 rounded bg-white/10 active:bg-white/20 flex items-center gap-1"
        @click.stop="playFromPendingSelection"
      >
        <span class="material-symbols fill text-base">play_arrow</span>
        <span>Play</span>
      </button>
      <button type="button" aria-label="Copy selected text" class="px-2 py-1 rounded bg-white/10 active:bg-white/20 flex items-center" @click.stop="copyPendingSelection">
        <span class="material-symbols text-base">content_copy</span>
      </button>
      <button type="button" aria-label="Dismiss selection toolbar" class="p-1 rounded text-fg-muted active:text-fg flex items-center" @click.stop="dismissPendingSelection">
        <span class="material-symbols text-base">close</span>
      </button>
    </div>

    <!-- Audio Chapter Picker Popover -->
    <div
      v-if="showChapterPicker && audioChapters.length"
      class="fixed left-1/2 -translate-x-1/2 z-40 w-[90vw] max-w-sm max-h-64 overflow-y-auto rounded-lg bg-bg text-fg border border-border shadow-2xl p-2"
      :style="{ bottom: popoverBottomPx + 'px' }"
      @touchstart.stop
      @touchend.stop
      @mousedown.stop
      @mouseup.stop
    >
      <div class="flex items-center justify-between px-2 py-1.5 border-b border-border mb-1">
        <span class="text-xs font-semibold uppercase tracking-wide text-fg-muted">{{ $strings.LabelEpub3Chapters || 'Chapters' }} ({{ audioChapters.length }})</span>
        <button type="button" aria-label="Close chapter list" class="p-0.5 text-fg-muted" @click.stop="showChapterPicker = false">
          <span class="material-symbols text-lg">close</span>
        </button>
      </div>
      <div class="space-y-0.5">
        <button
          v-for="(ch, idx) in audioChapters"
          :key="`aud-ch-${idx}`"
          type="button"
          class="w-full text-left px-2.5 py-2 rounded text-xs flex items-center justify-between gap-2 transition-colors"
          :class="currentAudioChapterIndex === idx ? 'bg-accent/20 text-accent font-semibold' : 'text-fg active:bg-white/10'"
          @click.stop="jumpToAudioChapter(ch)"
        >
          <span class="truncate">{{ ch.title }}</span>
          <span class="font-mono text-[11px] text-fg-muted shrink-0">{{ formatTime(ch.start) }}</span>
        </button>
      </div>
    </div>

    <!-- Playback Speed Popover -->
    <div
      v-if="showSpeedMenu && hasReadAlongBar"
      class="fixed right-3 z-40 w-64 rounded-lg bg-bg text-fg border border-border shadow-2xl p-3"
      :style="{ bottom: popoverBottomPx + 'px' }"
      @touchstart.stop
      @touchend.stop
      @mousedown.stop
      @mouseup.stop
    >
      <div class="flex items-center justify-between pb-2 mb-2 border-b border-border">
        <span class="text-xs font-semibold uppercase tracking-wide text-fg-muted">{{ $strings.LabelPlaybackSpeed || 'Playback Speed' }}</span>
        <button type="button" aria-label="Close speed menu" class="p-0.5 text-fg-muted" @click.stop="showSpeedMenu = false">
          <span class="material-symbols text-lg">close</span>
        </button>
      </div>
      <div class="flex flex-wrap gap-1.5 mb-3">
        <button
          v-for="speed in parsedSpeedPresets"
          :key="`spd-${speed}`"
          type="button"
          class="px-2.5 py-1.5 rounded text-xs font-mono border"
          :class="Math.abs(currentPlaybackRate - speed) < 0.001 ? 'bg-accent border-accent text-primary font-semibold' : 'bg-primary border-border text-fg'"
          @click.stop="setPlaybackRate(speed)"
        >
          {{ speed }}x
        </button>
      </div>
      <div class="flex items-center justify-between gap-2 pt-2 border-t border-border">
        <button type="button" aria-label="Decrease playback speed" class="px-2.5 py-1.5 rounded bg-primary border border-border font-mono text-xs" @click.stop="nudgePlaybackSpeed(-0.05)">-0.05</button>
        <span class="font-mono text-sm font-semibold">{{ currentPlaybackRate }}x</span>
        <button type="button" aria-label="Increase playback speed" class="px-2.5 py-1.5 rounded bg-primary border border-border font-mono text-xs" @click.stop="nudgePlaybackSpeed(0.05)">+0.05</button>
      </div>
    </div>

    <!-- Read-Along Options Popover (Highlight, Auto-follow, Chapter Track, Sentence jump, Sync Offset, Audio Source) -->
    <div
      v-if="showOffsetMenu && hasReadAlongBar"
      class="fixed right-3 z-40 w-72 rounded-lg bg-bg text-fg border border-border shadow-2xl p-3 space-y-3"
      :style="{ bottom: popoverBottomPx + 'px' }"
      @touchstart.stop
      @touchend.stop
      @mousedown.stop
      @mouseup.stop
    >
      <div class="flex items-center justify-between pb-2 border-b border-border">
        <span class="text-xs font-semibold uppercase tracking-wide text-fg-muted">{{ $strings.LabelEpub3ReadAlong || 'Read-Along' }}</span>
        <button type="button" aria-label="Close read-along controls" class="p-0.5 text-fg-muted" @click.stop="showOffsetMenu = false">
          <span class="material-symbols text-lg">close</span>
        </button>
      </div>

      <!-- Quick toggles -->
      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          class="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md border text-xs font-medium"
          :class="highlightSpokenEnabled ? 'bg-yellow-400/20 border-yellow-400/60 text-yellow-300' : 'bg-primary border-border text-fg-muted'"
          @click.stop="toggleHighlightSpoken"
        >
          <span class="material-symbols text-base">border_color</span>
          <span>Highlight</span>
        </button>
        <button
          type="button"
          class="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md border text-xs font-medium"
          :class="autoFollow ? 'bg-accent/20 border-accent/60 text-accent' : 'bg-primary border-border text-fg-muted'"
          @click.stop="autoFollow = !autoFollow"
        >
          <span class="material-symbols text-base">{{ autoFollow ? 'sync' : 'sync_disabled' }}</span>
          <span>Auto-follow</span>
        </button>
      </div>

      <!-- Chapter Track toggle -->
      <button
        type="button"
        class="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md border text-xs font-medium transition-colors"
        :class="ereaderSettings.readAlongChapterTrack ? 'bg-accent/20 border-accent/60 text-accent' : 'bg-primary border-border text-fg-muted'"
        @click.stop="toggleChapterTrack"
      >
        <span class="material-symbols text-base">linear_scale</span>
        <span>{{ $strings.LabelChapterTrack || 'Chapter Track' }}</span>
      </button>

      <!-- Sentence navigation -->
      <div class="grid grid-cols-2 gap-2">
        <button type="button" class="flex items-center justify-center gap-1 px-2.5 py-2 rounded-md bg-primary border border-border text-xs text-fg" @click.stop="jumpPrevCue">
          <span class="material-symbols text-base">skip_previous</span>
          <span>Prev sentence</span>
        </button>
        <button type="button" class="flex items-center justify-center gap-1 px-2.5 py-2 rounded-md bg-primary border border-border text-xs text-fg" @click.stop="jumpNextCue">
          <span>Next sentence</span>
          <span class="material-symbols text-base">skip_next</span>
        </button>
      </div>

      <!-- Sync Offset (audiobook mode) -->
      <div v-if="activeAudioSource === 'audiobook'" class="pt-2 border-t border-border">
        <p class="text-[11px] font-semibold uppercase tracking-wide text-fg-muted mb-2">{{ $strings.LabelEpub3SyncOffset || 'Sync Offset' }}</p>
        <div class="flex items-center justify-between gap-1.5">
          <button type="button" class="px-2.5 py-1.5 rounded bg-primary border border-border font-mono text-xs" @click.stop="nudgeOffset(-0.25)">-0.25s</button>
          <span class="font-mono text-sm font-semibold min-w-[54px] text-center">{{ formattedOffset }}</span>
          <button type="button" class="px-2.5 py-1.5 rounded bg-primary border border-border font-mono text-xs" @click.stop="nudgeOffset(0.25)">+0.25s</button>
          <button type="button" class="px-2 py-1.5 rounded bg-primary border border-border text-xs text-fg-muted" @click.stop="resetOffset">{{ $strings.ButtonReset || 'Reset' }}</button>
        </div>
        <div v-if="offsetDirty && userCanUpdate" class="mt-2 flex justify-end">
          <button type="button" class="px-3 py-1 rounded bg-accent text-primary font-semibold text-xs" @click.stop="saveOffsetToServer">
            {{ $strings.ButtonSave || 'Save' }}
          </button>
        </div>
      </div>

      <!-- Audio Source Selector (Audiobook vs Embedded) -->
      <div v-if="canSwitchAudioSource" class="pt-2 border-t border-border">
        <p class="text-[11px] font-semibold uppercase tracking-wide text-fg-muted mb-2">Audio Source</p>
        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            class="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md border text-xs font-medium transition-colors"
            :class="activeAudioSource === 'audiobook' ? 'border-warning bg-warning/15 text-fg font-semibold' : 'bg-primary border-border text-fg-muted'"
            @click.stop="selectAudioSource('audiobook')"
          >
            <span class="material-symbols text-base" :class="activeAudioSource === 'audiobook' ? 'text-warning' : ''">headphones</span>
            <span>Audiobook</span>
          </button>
          <button
            type="button"
            class="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md border text-xs font-medium transition-colors"
            :class="activeAudioSource === 'embedded' ? 'border-warning bg-warning/15 text-fg font-semibold' : 'bg-primary border-border text-fg-muted'"
            @click.stop="selectAudioSource('embedded')"
          >
            <span class="material-symbols text-base" :class="activeAudioSource === 'embedded' ? 'text-warning' : ''">auto_stories</span>
            <span>Embedded</span>
          </button>
        </div>
      </div>

      <!-- Reader Settings -->
      <div class="pt-2 border-t border-border">
        <button
          type="button"
          class="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-primary border border-border text-xs text-fg font-medium"
          @click.stop="openReaderSettings"
        >
          <span class="material-symbols text-base">settings</span>
          <span>{{ $strings.HeaderEreaderSettings || 'E-Reader Settings' }}</span>
        </button>
      </div>

      <!-- Close bottom audiobook mini-player without closing EPUB reader -->
      <div v-if="isPlayerOpen" class="pt-2 border-t border-border">
        <button
          type="button"
          class="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-primary border border-error/50 text-xs text-error font-medium"
          @click.stop="closeAudiobookPlayer"
        >
          <span class="material-symbols text-base">close</span>
          <span>Close Audiobook Player</span>
        </button>
      </div>
    </div>

    <!-- EPUB3 Read-Along Bottom Bar (Mobile-friendly spacious layout) -->
    <div
      v-if="hasReadAlongBar"
      ref="readAlongBar"
      class="fixed left-0 right-0 z-20 px-4 pt-2 pb-2.5 border-t border-border bg-primary text-fg shadow-lg"
      :style="{ bottom: isPlayerOpen ? '120px' : '0px' }"
      @touchstart.stop
      @touchend.stop
      @mousedown.stop
      @mouseup.stop
    >
      <!-- Row 1: Full-width timeline scrubber (never overlaps timestamps) -->
      <div class="relative w-full flex items-center h-6 mb-0.5">
        <input
          type="range"
          min="0"
          :max="timelineDuration || 1"
          step="0.1"
          :value="displayedTimelineTime"
          class="w-full accent-accent relative z-10 h-1.5"
          :aria-label="useChapterTrack ? 'Chapter timeline' : 'Read-along timeline'"
          @mousedown.stop="isScrubbing = true"
          @touchstart.stop="isScrubbing = true"
          @input="onScrubPreview($event.target.value)"
          @change="onScrubCommit($event.target.value)"
          @mouseup.stop="isScrubbing = false"
          @touchend.stop="isScrubbing = false"
        />
        <!-- Chapter tick marks (total book mode only) -->
        <div v-if="!useChapterTrack && audioChapters.length > 1 && activeTotalDuration > 0" class="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-2 z-0">
          <span
            v-for="(ch, idx) in audioChapters"
            :key="`tick-${idx}`"
            class="absolute top-0 w-0.5 h-2 bg-fg/35"
            :style="{ left: `${Math.min(100, Math.max(0, (ch.start / activeTotalDuration) * 100))}%` }"
          ></span>
        </div>
      </div>

      <!-- Row 2: Timestamps on left/right + tappable chapter title in center -->
      <div class="flex items-center justify-between gap-2 mb-2 text-[11px]">
        <span class="font-mono text-fg-muted shrink-0">{{ formatTime(displayedTimelineTime) }}</span>
        <button
          v-if="audioChapters.length"
          type="button"
          class="flex items-center justify-center gap-1 min-w-0 text-fg/90 active:text-accent truncate px-1"
          @click.stop="toggleChapterPicker"
        >
          <span class="truncate">{{ currentAudioChapterTitle }}</span>
          <span class="material-symbols text-sm shrink-0">{{ showChapterPicker ? 'expand_more' : 'expand_less' }}</span>
        </button>
        <span v-else class="text-fg-muted truncate">{{ $strings.LabelEpub3ReadAlong || 'Read-Along' }}</span>
        <span class="font-mono text-fg-muted shrink-0">{{ formatTime(timelineDuration) }}</span>
      </div>

      <!-- Row 3: Spacious, thumb-friendly transport + Speed & Options -->
      <div class="flex items-center justify-between">
        <!-- Speed button -->
        <button
          type="button"
          aria-label="Playback speed"
          class="h-10 min-w-[46px] px-2 rounded-lg border font-mono text-xs font-semibold flex items-center justify-center shrink-0"
          :class="showSpeedMenu ? 'bg-accent/25 border-accent text-accent' : 'bg-bg border-border text-fg'"
          @click.stop="toggleSpeedMenu"
        >
          {{ currentPlaybackRate }}x
        </button>

        <!-- Primary Transport (5 generous buttons) -->
        <div class="flex items-center justify-center gap-1.5">
          <button
            type="button"
            :aria-label="audioChapters.length > 1 ? ($strings.LabelEpub3PrevChapter || 'Previous chapter') : ($strings.LabelEpub3PrevSentence || 'Previous sentence')"
            class="w-10 h-10 rounded-full text-fg/90 active:bg-white/10 flex items-center justify-center"
            @click.stop="audioChapters.length > 1 ? jumpPrevChapter() : jumpPrevCue()"
          >
            <span class="material-symbols text-2xl">skip_previous</span>
          </button>
          <button
            type="button"
            aria-label="Back 10 seconds"
            class="w-10 h-10 rounded-full text-fg/90 active:bg-white/10 flex items-center justify-center"
            @click.stop="seekRelative(-10)"
          >
            <span class="material-symbols text-2xl">replay_10</span>
          </button>
          <button
            type="button"
            class="w-12 h-12 rounded-full bg-accent text-primary shadow-md flex items-center justify-center mx-1 shrink-0 active:scale-95 transition-transform"
            :aria-label="isReadAlongPlaying ? 'Pause Read-Along' : 'Play Read-Along'"
            @click.stop="toggleReadAlongPlay"
          >
            <span v-if="loadingEmbeddedTrack" class="material-symbols text-2xl animate-spin">progress_activity</span>
            <span v-else class="material-symbols fill text-3xl">{{ isReadAlongPlaying ? 'pause' : 'play_arrow' }}</span>
          </button>
          <button
            type="button"
            aria-label="Forward 10 seconds"
            class="w-10 h-10 rounded-full text-fg/90 active:bg-white/10 flex items-center justify-center"
            @click.stop="seekRelative(10)"
          >
            <span class="material-symbols text-2xl">forward_10</span>
          </button>
          <button
            type="button"
            :aria-label="audioChapters.length > 1 ? ($strings.LabelEpub3NextChapter || 'Next chapter') : ($strings.LabelEpub3NextSentence || 'Next sentence')"
            class="w-10 h-10 rounded-full text-fg/90 active:bg-white/10 flex items-center justify-center"
            @click.stop="audioChapters.length > 1 ? jumpNextChapter() : jumpNextCue()"
          >
            <span class="material-symbols text-2xl">skip_next</span>
          </button>
        </div>

        <!-- Read-Along Options button -->
        <button
          type="button"
          aria-label="Read-Along options"
          class="w-10 h-10 rounded-lg border flex items-center justify-center shrink-0"
          :class="showOffsetMenu || offsetDirty ? 'bg-accent/25 border-accent text-accent' : 'bg-bg border-border text-fg'"
          @click.stop="toggleOffsetMenu"
        >
          <span class="material-symbols text-xl">tune</span>
        </button>
      </div>

      <audio
        ref="epub3Audio"
        class="hidden"
        preload="metadata"
        @timeupdate="onEmbeddedTimeUpdate"
        @ended="onEmbeddedTrackEnded"
        @play="onEmbeddedPlay"
        @pause="onEmbeddedPause"
        @error="onEmbeddedAudioError"
      />
    </div>

    <!-- Standard bottom location/progress bar (shown when Read-Along bar is not active) -->
    <div v-else class="fixed left-0 h-8 w-full px-4 flex items-center gap-2" :class="isLightTheme ? 'bg-white text-black' : isDarkTheme ? 'bg-[#232323] text-white/80' : 'bg-black text-white/80'" :style="{ bottom: isPlayerOpen ? '120px' : '0px' }" @touchstart.stop @touchend.stop @mousedown.stop @mouseup.stop>
      <p v-if="totalLocations" class="text-xs text-slate-600">Location {{ currentLocationNum }} of {{ totalLocations }}</p>
      <div class="flex-grow" />
      <p class="text-xs">{{ progress }}%</p>
      <button type="button" aria-label="E-Reader settings" class="inline-flex items-center justify-center p-1 -mr-1 opacity-80 hover:opacity-100" @click.stop="openReaderSettings">
        <span class="material-symbols text-lg">settings</span>
      </button>
    </div>
  </div>
</template>

<script>
import ePub from 'epubjs'
import { Dialog } from '@capacitor/dialog'
import { AbsAudioPlayer } from '@/plugins/capacitor'
import Epub3OverlaySync, { normalizeHref, parseLocalEpub3Manifest } from '@/utils/Epub3OverlaySync'

const DEFAULT_SPEED_PRESETS = [1, 1.2, 1.25, 1.5]

const USER_HIGHLIGHT_SWATCHES = [
  { id: 'yellow', label: 'Yellow', hex: '#facc15', fill: 'rgba(250, 204, 21, 0.38)' },
  { id: 'blue', label: 'Blue', hex: '#38bdf8', fill: 'rgba(56, 189, 248, 0.35)' },
  { id: 'green', label: 'Green', hex: '#4ade80', fill: 'rgba(74, 222, 128, 0.35)' },
  { id: 'orange', label: 'Orange', hex: '#fb923c', fill: 'rgba(251, 146, 60, 0.35)' }
]

export default {
  props: {
    url: String,
    libraryItem: {
      type: Object,
      default: () => {}
    },
    isLocal: Boolean,
    keepProgress: Boolean
  },
  data() {
    return {
      /** @type {ePub.Book} */
      book: null,
      /** @type {ePub.Rendition} */
      rendition: null,
      progress: 0,
      totalLocations: 0,
      currentLocationNum: 0,
      currentLocationCfi: null,
      inittingDisplay: true,
      isRefreshingUI: false,
      isLoadingBook: false,
      loadError: null,
      loadStatusText: '',
      downloadLoadedBytes: 0,
      downloadTotalBytes: 0,
      downloadProgressPercent: null,
      initSeq: 0,
      isDestroyed: false,
      readAlongBarHeight: 0,
      ereaderSettings: {
        theme: 'dark',
        font: 'serif',
        fontScale: 100,
        lineSpacing: 115,
        textStroke: 0,
        readAlongHighlight: true,
        readAlongHighlightColor: 'yellow',
        readAlongChapterTrack: false,
        readAlongSpeedPresets: '1, 1.2, 1.25, 1.5'
      },

      // User passage highlights
      userHighlightSwatches: USER_HIGHLIGHT_SWATCHES,
      userHighlights: [],
      pendingSelection: null,

      // EPUB3 Media Overlays state
      epub3Manifest: null,
      isLoadingManifest: false,
      /** @type {Epub3OverlaySync|null} */
      overlaySync: null,
      activeAudioSource: null, // 'embedded' | 'audiobook' | null
      activeCue: null,
      highlightedEl: null,
      autoFollow: true,
      showChapterPicker: false,
      showSpeedMenu: false,
      showOffsetMenu: false,
      isNavigatingToCue: false,
      pendingNavCue: null,
      localAudioOffset: 0,
      localAudioBlobUrl: null,
      offsetDirty: false,

      // Embedded EPUB3 audio state
      embeddedTrackIndex: -1,
      embeddedPlaying: false,
      embeddedCurrentTime: 0,
      scrubPreviewTime: 0,
      isScrubbing: false,
      isSwitchingTrack: false,
      embeddedSeekSeq: 0,
      embeddedPlaybackRate: 1,
      loadingEmbeddedTrack: false,
      hasPlayedEmbedded: false,
      hasRetriedEmbeddedError: false,
      lastProgressSyncTs: 0,

      // Embedded Read-Along PlaybackSession tracking (synced via POST /api/session/local)
      readAlongSessionId: null,
      readAlongSessionStartTime: 0,
      readAlongSessionStartedAt: 0,
      readAlongSessionDate: null,
      readAlongTimeListening: 0,
      readAlongLastTickAt: 0,
      readAlongLastSyncedTimeListening: 0,

      // Audiobook sync polling & iframe interaction
      audiobookPollTimer: null,
      isPollingAudiobookTime: false,
      lastAudiobookTime: 0,
      iframeClickHandlers: new Map(),
      iframeTouchStart: null
    }
  },
  watch: {
    isPlayerOpen() {
      this.$nextTick(() => this.refreshUI())
    },
    hasReadAlongBar(val) {
      this.$emit('read-along-changed', !!val)
      this.$nextTick(() => this.refreshUI())
    },
    isStreamingThisItem(streaming) {
      if (streaming && this.overlaySync && this.activeAudioSource === 'audiobook') {
        this.startAudiobookPoll()
      } else if (!streaming) {
        this.stopAudiobookPoll()
      }
    },
    isAudiobookPlaying(playing) {
      if (playing && this.overlaySync && this.activeAudioSource === 'audiobook') {
        this.startAudiobookPoll()
      }
    },
    '$store.state.networkConnected'(connected) {
      if (connected && !this.hasReadAlongBar && !this.isDestroyed && !this.isLoadingManifest) {
        this.loadEpub3Manifest()
      }
    }
  },
  computed: {
    /** @returns {string} */
    libraryItemId() {
      return this.libraryItem?.id
    },
    localLibraryItem() {
      if (this.isLocal) return this.libraryItem
      return this.libraryItem?.localLibraryItem || null
    },
    localLibraryItemId() {
      return this.localLibraryItem?.id
    },
    serverLibraryItemId() {
      if (!this.isLocal) return this.libraryItem?.id
      // Check if local library item is connected to the current server
      if (!this.libraryItem?.serverAddress || !this.libraryItem?.libraryItemId) return null
      if (this.$store.getters['user/getServerAddress'] === this.libraryItem.serverAddress) {
        return this.libraryItem.libraryItemId
      }
      return null
    },
    isSupplementaryEbook() {
      return !!this.$store.state.ereaderFileId || (!!this.url && /\/ebook\/[^/?]+/.test(this.url))
    },
    manifestSourceQuery() {
      return this.url && this.url.includes('/epub3') ? 'linked' : 'ebook'
    },
    userCanUpdate() {
      return this.$store.getters['user/getUserCanUpdate']
    },
    isPlayerOpen() {
      return this.$store.getters['getIsPlayerOpen']
    },
    isStreamingThisItem() {
      if (this.serverLibraryItemId && this.$store.getters['getIsMediaStreaming'](this.serverLibraryItemId)) {
        return true
      }
      if (this.localLibraryItemId && this.$store.getters['getIsMediaStreaming'](this.localLibraryItemId)) {
        return true
      }
      return false
    },
    isAudiobookPlaying() {
      return this.isStreamingThisItem && !!this.$store.state.playerIsPlaying
    },
    isReadAlongPlaying() {
      if (this.activeAudioSource === 'embedded') return this.embeddedPlaying
      if (this.activeAudioSource === 'audiobook') return this.isAudiobookPlaying
      return false
    },
    hasReadAlongBar() {
      return !!(this.overlaySync && this.overlaySync.hasCues && this.activeAudioSource)
    },
    canSwitchAudioSource() {
      return !!(this.epub3Manifest?.hasEmbeddedAudio && this.epub3Manifest?.hasAudiobookAudio)
    },
    highlightSpokenEnabled() {
      return this.ereaderSettings.readAlongHighlight !== false
    },
    frameBottomReserved() {
      if (!this.hasReadAlongBar) return this.isPlayerOpen ? 132 : 32
      return (this.isPlayerOpen ? 120 : 0) + (this.readAlongBarHeight || 104)
    },
    epubFrameStyle() {
      if (!this.hasReadAlongBar) return {}
      const px = this.frameBottomReserved
      return {
        height: `calc(100% - ${px}px)`,
        maxHeight: `calc(100% - ${px}px)`
      }
    },
    readerHeightOffset() {
      if (this.hasReadAlongBar) {
        return 48 + this.frameBottomReserved
      }
      return this.isPlayerOpen ? 204 : 104
    },
    popoverBottomPx() {
      return (this.isPlayerOpen ? 120 : 0) + (this.hasReadAlongBar ? this.readAlongBarHeight || 104 : 32) + 8
    },
    /** @returns {Array<ePub.NavItem>} */
    chapters() {
      return this.book?.navigation?.toc || []
    },
    userItemProgress() {
      if (this.isLocal) return this.localItemProgress
      return this.serverItemProgress
    },
    localItemProgress() {
      return this.$store.getters['globals/getLocalMediaProgressById'](this.localLibraryItemId)
    },
    serverItemProgress() {
      return this.$store.getters['user/getUserMediaProgress'](this.serverLibraryItemId)
    },
    localStorageLocationsKey() {
      return `ebookLocations-${this.libraryItemId}`
    },
    localStorageHighlightsKey() {
      return `epubHighlights-${this.libraryItemId}`
    },
    savedEbookLocation() {
      if (!this.keepProgress) return null
      if (!this.userItemProgress?.ebookLocation) return null
      // Validate ebookLocation is an epubcfi
      if (!String(this.userItemProgress.ebookLocation).startsWith('epubcfi')) return null
      return this.userItemProgress.ebookLocation
    },
    isLightTheme() {
      return this.ereaderSettings.theme === 'light'
    },
    isDarkTheme() {
      return this.ereaderSettings.theme === 'dark'
    },
    /** Remote EPUBs are requested with ?lite=1 so forked servers can serve an audio-stripped copy (ignored by upstream servers) */
    loadUrl() {
      if (this.isLocal || !this.url || !this.url.startsWith('/api/items/')) return this.url
      const sep = this.url.includes('?') ? '&' : '?'
      return `${this.url}${sep}lite=1`
    },
    formattedDownloadProgress() {
      if (this.downloadTotalBytes > 0 && this.downloadProgressPercent !== null) {
        return `${this.formatBytes(this.downloadLoadedBytes)} / ${this.formatBytes(this.downloadTotalBytes)} (${this.downloadProgressPercent}%)`
      }
      if (this.downloadLoadedBytes > 0) return this.formatBytes(this.downloadLoadedBytes)
      return ''
    },
    embeddedTotalDuration() {
      return this.overlaySync?.totalDuration || 0
    },
    audiobookTotalDuration() {
      return Number(this.$store.state.currentPlaybackSession?.duration) || Number(this.epub3Manifest?.audiobookDuration) || Number(this.libraryItem?.media?.duration) || this.embeddedTotalDuration || 0
    },
    activeTotalDuration() {
      return this.activeAudioSource === 'audiobook' ? this.audiobookTotalDuration : this.embeddedTotalDuration
    },
    currentPlaybackTime() {
      return this.activeAudioSource === 'audiobook' ? this.lastAudiobookTime : this.embeddedCurrentTime
    },
    displayedGlobalTime() {
      return this.isScrubbing ? this.scrubPreviewTime : this.currentPlaybackTime
    },
    audioChapters() {
      if (!this.overlaySync) return []
      if (this.activeAudioSource === 'audiobook' && Array.isArray(this.epub3Manifest?.audiobookChapters) && this.epub3Manifest.audiobookChapters.length) {
        return this.epub3Manifest.audiobookChapters.map((ch, idx) => ({
          index: idx,
          title: ch.title || `Chapter ${idx + 1}`,
          start: Number(ch.start) || 0,
          end: Number(ch.end) || 0,
          isAudiobookChapter: true
        }))
      }
      return this.overlaySync.getChaptersWithTitles(this.chapters)
    },
    currentAudioChapterInfo() {
      if (!this.overlaySync || !this.audioChapters.length) return null
      const applyOffset = this.activeAudioSource === 'audiobook' && !this.audioChapters[0]?.isAudiobookChapter
      return this.overlaySync.findChapterAtTime(this.currentPlaybackTime, this.audioChapters, applyOffset)
    },
    currentAudioChapterIndex() {
      return this.currentAudioChapterInfo?.index ?? -1
    },
    currentAudioChapterTitle() {
      if (this.currentAudioChapterInfo?.chapter?.title) {
        return this.currentAudioChapterInfo.chapter.title
      }
      return this.audioChapters[0]?.title || this.$strings.LabelEpub3Chapters || 'Chapters'
    },
    useChapterTrack() {
      return !!this.ereaderSettings.readAlongChapterTrack && !!this.currentAudioChapterInfo?.chapter
    },
    timelineChapterStart() {
      if (!this.useChapterTrack) return 0
      return Number(this.currentAudioChapterInfo.chapter.start) || 0
    },
    timelineDuration() {
      if (!this.useChapterTrack) return this.activeTotalDuration || 0
      const ch = this.currentAudioChapterInfo.chapter
      const start = Number(ch.start) || 0
      const nextCh = this.audioChapters[this.currentAudioChapterInfo.index + 1]
      const end = Number(ch.end) > start ? Number(ch.end) : nextCh ? Number(nextCh.start) : this.activeTotalDuration
      return Math.max(0.1, (end || start) - start)
    },
    displayedTimelineTime() {
      const globalTime = this.displayedGlobalTime
      if (!this.useChapterTrack) return globalTime
      return Math.max(0, Math.min(this.timelineDuration, globalTime - this.timelineChapterStart))
    },
    currentPlaybackRate() {
      if (this.activeAudioSource === 'audiobook') {
        return Number(this.$store.getters['user/getUserSetting']('playbackRate')) || 1
      }
      return this.embeddedPlaybackRate
    },
    parsedSpeedPresets() {
      const raw = this.ereaderSettings.readAlongSpeedPresets
      if (typeof raw === 'string' && raw.trim()) {
        const parsed = raw
          .split(',')
          .map((v) => Number(v.trim()))
          .filter((n) => Number.isFinite(n) && n >= 0.5 && n <= 3)
          .map((n) => Number(n.toFixed(2)))
        if (parsed.length) {
          return Array.from(new Set(parsed)).sort((a, b) => a - b)
        }
      }
      return DEFAULT_SPEED_PRESETS
    },
    formattedOffset() {
      const n = Number(this.localAudioOffset) || 0
      return `${n >= 0 ? '+' : ''}${n.toFixed(2)}s`
    },
    spokenHighlightStyle() {
      if (!this.highlightSpokenEnabled) return null
      const isLight = this.ereaderSettings.theme === 'light'
      const color = this.ereaderSettings.readAlongHighlightColor || 'yellow'

      if (color === 'underline') {
        const lineColor = isLight ? '#ca8a04' : '#facc15'
        return {
          'text-decoration': `underline solid ${lineColor} 2px!important`,
          'text-underline-offset': '3px!important'
        }
      }

      const palette = {
        yellow: isLight ? 'rgba(250, 204, 21, 0.45)' : 'rgba(250, 204, 21, 0.30)',
        blue: isLight ? 'rgba(56, 189, 248, 0.32)' : 'rgba(56, 189, 248, 0.30)',
        green: isLight ? 'rgba(74, 222, 128, 0.35)' : 'rgba(74, 222, 128, 0.28)',
        orange: isLight ? 'rgba(251, 146, 60, 0.36)' : 'rgba(251, 146, 60, 0.30)'
      }
      return {
        'background-color': `${palette[color] || palette.yellow}!important`,
        'border-radius': '3px'
      }
    },
    themeRules() {
      const isDark = this.ereaderSettings.theme === 'dark'
      const isBlack = this.ereaderSettings.theme === 'black'
      const fontColor = isDark ? '#fff' : isBlack ? '#fff' : '#000'
      const backgroundColor = isDark ? 'rgb(35 35 35)' : isBlack ? 'rgb(0 0 0)' : 'rgb(255, 255, 255)'

      const rules = {
        '*': {
          color: `${fontColor}!important`,
          'background-color': `${backgroundColor}!important`,
          'line-height': this.ereaderSettings.lineSpacing + '%!important',
          '-webkit-text-stroke': this.ereaderSettings.textStroke / 100 + 'px ' + fontColor + '!important'
        },
        a: {
          color: `${fontColor}!important`
        }
      }

      if (this.spokenHighlightStyle) {
        rules['.abs-epub3-active, .abs-epub3-active *'] = this.spokenHighlightStyle
        const customClass = this.overlaySync?.activeClass
        if (customClass && customClass !== 'abs-epub3-active') {
          rules[`.${customClass}, .${customClass} *`] = this.spokenHighlightStyle
        }
      }

      return rules
    }
  },
  methods: {
    formatTime(seconds) {
      const s = Math.max(0, Math.floor(Number(seconds) || 0))
      const hrs = Math.floor(s / 3600)
      const mins = Math.floor((s % 3600) / 60)
      const secs = s % 60
      const pad = (v) => String(v).padStart(2, '0')
      return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`
    },
    formatBytes(bytes) {
      if (!bytes) return '0 MB'
      const mb = bytes / (1024 * 1024)
      return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`
    },
    closePopovers() {
      this.showChapterPicker = false
      this.showSpeedMenu = false
      this.showOffsetMenu = false
    },
    toggleChapterPicker() {
      const next = !this.showChapterPicker
      this.closePopovers()
      this.showChapterPicker = next
    },
    toggleSpeedMenu() {
      const next = !this.showSpeedMenu
      this.closePopovers()
      this.showSpeedMenu = next
    },
    toggleOffsetMenu() {
      const next = !this.showOffsetMenu
      this.closePopovers()
      this.showOffsetMenu = next
    },
    retryInitEpub() {
      for (const view of Array.from(this.iframeClickHandlers.keys())) {
        this.detachIframeClickHandler(view)
      }
      try {
        if (this.localAudioBlobUrl) {
      try {
        URL.revokeObjectURL(this.localAudioBlobUrl)
      } catch (e) {}
      this.localAudioBlobUrl = null
    }
    this.book?.destroy()
      } catch (error) {
        console.error('[EpubReader] Failed to destroy book on retry', error)
      }
      this.book = null
      this.rendition = null
      this.inittingDisplay = true
      const viewer = document.getElementById('viewer')
      if (viewer) viewer.innerHTML = ''
      this.initEpub()
    },
    updateSettings(settings) {
      this.ereaderSettings = {
        ...this.ereaderSettings,
        ...settings
      }

      if (!this.rendition) return

      this.applyTheme()
      if (!this.highlightSpokenEnabled) {
        this.clearCurrentHighlight()
      } else if (this.activeCue) {
        this.highlightCue(this.activeCue, { scrollIfNeeded: false })
      }

      const fontScale = settings.fontScale || 100
      this.rendition.themes.fontSize(`${fontScale}%`)
      this.rendition.themes.font(settings.font)
      this.rendition.spread(settings.spread || 'auto')
    },
    toggleHighlightSpoken() {
      const next = !this.highlightSpokenEnabled
      this.$set(this.ereaderSettings, 'readAlongHighlight', next)
      try {
        const stored = JSON.parse(localStorage.getItem('ereaderSettings') || '{}')
        stored.readAlongHighlight = next
        localStorage.setItem('ereaderSettings', JSON.stringify(stored))
      } catch (e) {}
      this.$emit('setting-changed', { key: 'readAlongHighlight', value: next })
      this.applyTheme()
      if (!next) {
        this.clearCurrentHighlight()
      } else if (this.activeCue) {
        this.highlightCue(this.activeCue, { scrollIfNeeded: false })
      }
    },
    toggleChapterTrack() {
      const next = !this.ereaderSettings.readAlongChapterTrack
      this.$set(this.ereaderSettings, 'readAlongChapterTrack', next)
      try {
        const stored = JSON.parse(localStorage.getItem('ereaderSettings') || '{}')
        stored.readAlongChapterTrack = next
        localStorage.setItem('ereaderSettings', JSON.stringify(stored))
      } catch (e) {}
      this.$emit('setting-changed', { key: 'readAlongChapterTrack', value: next })
    },
    openReaderSettings() {
      this.closePopovers()
      this.$emit('open-settings')
    },
    goToChapter(href) {
      this.closePopovers()
      const res = this.rendition?.display(href)
      // Also sync Read-Along audio when user picks a chapter from the ToC modal
      if (this.overlaySync && this.activeAudioSource && href && !String(href).startsWith('epubcfi')) {
        const sectionCue = this.overlaySync.findFirstCueForSection(href)
        if (sectionCue) {
          const isAudiobook = this.activeAudioSource === 'audiobook'
          const targetTime = this.overlaySync.getAudioTimeForCue(sectionCue, isAudiobook)
          if (isAudiobook && this.isStreamingThisItem) {
            this.seekAudiobook(targetTime)
          } else if (this.activeAudioSource === 'embedded') {
            this.seekEmbeddedToGlobalTime(targetTime, this.embeddedPlaying)
          }
        }
      }
      return res
    },
    prev() {
      if (this.rendition) {
        this.rendition.prev()
      }
    },
    next() {
      if (this.rendition) {
        this.rendition.next()
      }
    },

    // =====================================================
    // User Passage Highlights (localStorage per item)
    // =====================================================

    loadUserHighlights() {
      if (!this.libraryItemId) return
      try {
        const raw = localStorage.getItem(this.localStorageHighlightsKey)
        const parsed = raw ? JSON.parse(raw) : []
        this.userHighlights = Array.isArray(parsed) ? parsed : []
      } catch (e) {
        this.userHighlights = []
      }
      this.$emit('highlights-updated', this.userHighlights)
      this.renderAllUserHighlights()
    },

    saveUserHighlights() {
      if (!this.libraryItemId) return
      try {
        localStorage.setItem(this.localStorageHighlightsKey, JSON.stringify(this.userHighlights))
      } catch (error) {
        console.warn('[EpubReader] Failed to persist user highlights', error)
      }
      this.$emit('highlights-updated', this.userHighlights)
    },

    renderUserHighlightAnnotation(hl) {
      if (!this.rendition?.annotations || !hl?.cfiRange) return
      const swatch = USER_HIGHLIGHT_SWATCHES.find((s) => s.id === hl.color) || USER_HIGHLIGHT_SWATCHES[0]
      try {
        this.rendition.annotations.remove(hl.cfiRange, 'highlight')
      } catch (e) {}
      try {
        this.rendition.annotations.highlight(
          hl.cfiRange,
          { id: hl.id },
          async () => {
            const snippet = hl.text.length > 80 ? `${hl.text.slice(0, 80)}...` : hl.text
            const { value } = await Dialog.confirm({
              title: this.$strings.HeaderConfirm || 'Confirm',
              message: `Remove this highlight? ("${snippet}")`
            })
            if (value) {
              this.removeUserHighlight(hl.id)
            }
          },
          'abs-user-highlight',
          {
            fill: swatch.fill,
            'fill-opacity': '0.45',
            'mix-blend-mode': 'multiply'
          }
        )
      } catch (error) {
        console.warn('[EpubReader] Failed to render highlight annotation', error)
      }
    },

    renderAllUserHighlights() {
      for (const hl of this.userHighlights) {
        this.renderUserHighlightAnnotation(hl)
      }
    },

    onTextSelected(cfiRange, contents) {
      if (!cfiRange || this.isDestroyed) return
      try {
        const selection = contents?.window?.getSelection?.()
        const text = selection ? selection.toString().trim() : ''
        if (!text) return
        this.closePopovers()
        const cue = this.findCueForSelection(selection, contents)
        this.pendingSelection = {
          cfiRange,
          text: text.slice(0, 500),
          contents,
          cue
        }
      } catch (e) {}
    },

    playFromPendingSelection() {
      const cue = this.pendingSelection?.cue
      this.dismissPendingSelection()
      if (cue) {
        this.seekToCue(cue)
      }
    },

    applyUserHighlight(colorId) {
      if (!this.pendingSelection) return
      const { cfiRange, text, contents } = this.pendingSelection
      const existingIdx = this.userHighlights.findIndex((h) => h.cfiRange === cfiRange)
      const hl = {
        id: existingIdx >= 0 ? this.userHighlights[existingIdx].id : `hl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        cfiRange,
        text,
        color: colorId || 'yellow',
        createdAt: Date.now()
      }
      if (existingIdx >= 0) {
        this.$set(this.userHighlights, existingIdx, hl)
      } else {
        this.userHighlights.unshift(hl)
      }
      this.renderUserHighlightAnnotation(hl)
      this.saveUserHighlights()
      try {
        contents?.window?.getSelection?.()?.removeAllRanges?.()
      } catch (e) {}
      this.pendingSelection = null
    },

    removeUserHighlight(id) {
      const idx = this.userHighlights.findIndex((h) => h.id === id)
      if (idx < 0) return
      const [removed] = this.userHighlights.splice(idx, 1)
      if (removed?.cfiRange && this.rendition?.annotations) {
        try {
          this.rendition.annotations.remove(removed.cfiRange, 'highlight')
        } catch (e) {}
      }
      this.saveUserHighlights()
    },

    async copyPendingSelection() {
      if (!this.pendingSelection?.text) return
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(this.pendingSelection.text)
          this.$toast.success('Copied to clipboard')
        }
      } catch (e) {}
      this.dismissPendingSelection()
    },

    dismissPendingSelection() {
      if (this.pendingSelection?.contents) {
        try {
          this.pendingSelection.contents.window?.getSelection?.()?.removeAllRanges?.()
        } catch (e) {}
      }
      this.pendingSelection = null
    },

    // =====================================================
    // EPUB3 Media Overlays (Read-Along) Synchronization
    // =====================================================

    async resolveTrackAudioUrl(track) {
      // When reading a local downloaded EPUB3, play embedded audio directly from the local archive (works 100% offline!)
      if (this.isLocal && this.book?.archive?.zip && track?.entryName) {
        try {
          const zip = this.book.archive.zip
          const clean = String(track.entryName).replace(/^\/+/, '')
          let zipEntry = zip.file(clean)
          if (!zipEntry) {
            try {
              zipEntry = zip.file(decodeURIComponent(clean))
            } catch (e) {}
          }
          if (zipEntry) {
            const rawBlob = await zipEntry.async('blob')
            if (rawBlob && rawBlob.size > 0) {
              if (this.localAudioBlobUrl) {
                try {
                  URL.revokeObjectURL(this.localAudioBlobUrl)
                } catch (e) {}
              }
              const typedBlob = track.mimeType ? new Blob([rawBlob], { type: track.mimeType }) : rawBlob
              this.localAudioBlobUrl = URL.createObjectURL(typedBlob)
              return this.localAudioBlobUrl
            }
          }
        } catch (err) {
          console.warn('[EpubReader] Local archive audio extraction failed, falling back to server stream', err)
        }
      }
      return this.buildTrackStreamUrl(track)
    },

    buildTrackStreamUrl(track) {
      const serverAddress = (this.$store.getters['user/getServerAddress'] || '').replace(/\/$/, '')
      const token = this.$store.getters['user/getToken']
      const trackPath = track?.contentUrl || `/api/items/${this.serverLibraryItemId}/epub3/audio/${track.index}`
      const sep = trackPath.includes('?') ? '&' : '?'
      const tokenParam = token ? `${sep}token=${encodeURIComponent(token)}` : ''
      return `${serverAddress}${trackPath}${tokenParam}`
    },

    hasLibraryItemAudioTracks() {
      return !!(
        this.localLibraryItem?.media?.tracks?.length ||
        this.localLibraryItem?.media?.numTracks > 0 ||
        this.libraryItem?.media?.tracks?.length ||
        this.libraryItem?.media?.numTracks > 0 ||
        this.libraryItem?.media?.duration > 0
      )
    },

    applyEpub3Manifest(manifest) {
      if (!manifest || !manifest.hasMediaOverlays || this.isDestroyed) return

      const hasLocalAudio = this.hasLibraryItemAudioTracks()
      if (hasLocalAudio && !manifest.hasAudiobookAudio) {
        manifest = { ...manifest, hasAudiobookAudio: true }
      }

      this.epub3Manifest = manifest
      this.overlaySync = new Epub3OverlaySync(manifest)

      const offsetKeyId = this.serverLibraryItemId || this.libraryItemId
      const savedLocalOffset = offsetKeyId ? localStorage.getItem(`epub3Offset-${offsetKeyId}`) : null
      this.localAudioOffset = !this.userCanUpdate && savedLocalOffset !== null ? Number(savedLocalOffset) || 0 : Number(manifest.audioOffset) || 0
      this.overlaySync.setAudioOffset(this.localAudioOffset)

      if (manifest.syncMode === 'audiobook' && manifest.hasAudiobookAudio) {
        this.activeAudioSource = 'audiobook'
      } else if (manifest.syncMode === 'embedded' && manifest.hasEmbeddedAudio) {
        this.activeAudioSource = 'embedded'
      } else if (this.isStreamingThisItem && manifest.hasAudiobookAudio) {
        this.activeAudioSource = 'audiobook'
      } else if (manifest.hasEmbeddedAudio) {
        this.activeAudioSource = 'embedded'
      } else if (manifest.hasAudiobookAudio) {
        this.activeAudioSource = 'audiobook'
      }

      this.applyTheme()

      const savedAudioTime = Number(this.userItemProgress?.currentTime) || 0
      let resumeTime = savedAudioTime > 0 ? savedAudioTime : 0
      if (resumeTime === 0 && this.rendition?.location?.start?.href) {
        const sectionCue = this.overlaySync.findFirstCueForSection(this.rendition.location.start.href)
        if (sectionCue) {
          resumeTime = this.overlaySync.getAudioTimeForCue(sectionCue, this.activeAudioSource === 'audiobook')
        }
      }

      this.embeddedCurrentTime = resumeTime
      this.lastAudiobookTime = resumeTime

      if (this.activeAudioSource === 'audiobook' && this.isStreamingThisItem) {
        this.startAudiobookPoll()
      }

      this.$nextTick(() => {
        this.refreshUI()
      })
    },

    async fetchServerEpub3Manifest() {
      if (!this.serverLibraryItemId || !this.$store.state.networkConnected) return null

      const primarySourceParam = this.isLocal ? '' : `?source=${this.manifestSourceQuery}`
      const urlsToTry = [`/api/items/${this.serverLibraryItemId}/epub3/manifest${primarySourceParam}`]
      // If opened via /ebook (e.g. from a stale/minified item) on a book with a linked EPUB3, fall back to default manifest endpoint
      if (primarySourceParam === '?source=ebook' && (this.libraryItem?.hasEpub3 || this.libraryItem?.epub3File)) {
        urlsToTry.push(`/api/items/${this.serverLibraryItemId}/epub3/manifest`)
      }

      const retryDelays = [0, 1500, 3500]
      for (const reqUrl of urlsToTry) {
        for (let attempt = 0; attempt < retryDelays.length; attempt++) {
          if (this.isDestroyed) return null
          if (retryDelays[attempt] > 0) {
            await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]))
            if (this.isDestroyed) return null
          }
          try {
            const res = await this.$axios.$get(reqUrl, { timeout: 30000 })
            if (res && res.hasMediaOverlays) {
              return res
            }
            // Server definitively replied that this source has no media overlays — try next URL if any
            break
          } catch (error) {
            const status = error?.response?.status
            if (status === 404 || status === 403) {
              // Not transient — try fallback URL (if any) without retrying this same URL
              break
            }
            console.warn(`[EpubReader] Manifest fetch attempt ${attempt + 1} failed for ${reqUrl}`, error?.message || error)
          }
        }
      }
      return null
    },

    async loadEpub3Manifest() {
      if (this.isSupplementaryEbook) return
      if (!this.$store.getters['user/getUserCanAccessEpub3ReadAlong']) return
      if (this.isLoadingManifest || this.hasReadAlongBar) return

      this.isLoadingManifest = true
      try {
        const cacheKey = `epub3Manifest-${this.serverLibraryItemId || this.libraryItemId}`
        let manifest = null

        // 1. Try server manifest when online (with retry on transient errors, and cache for offline use)
        manifest = await this.fetchServerEpub3Manifest()
        if (manifest) {
          try {
            localStorage.setItem(cacheKey, JSON.stringify(manifest))
          } catch (e) {}
        }

        // 2. Fall back to cached manifest in localStorage
        if (!manifest && cacheKey) {
          try {
            const cached = localStorage.getItem(cacheKey)
            if (cached) {
              const parsed = JSON.parse(cached)
              if (parsed && parsed.hasMediaOverlays) manifest = parsed
            }
          } catch (e) {}
        }

        // 3. Fall back to parsing OPF + SMIL directly from the in-memory EPUB archive (works offline AND recovers if server manifest timed out!)
        if (!manifest && this.book) {
          try {
            await this.book.ready
            if (this.isDestroyed) return
            const hasLocalAudio = this.hasLibraryItemAudioTracks()
            const parsedLocal = await parseLocalEpub3Manifest(this.book, hasLocalAudio)
            if (parsedLocal && parsedLocal.hasMediaOverlays) {
              // On streamed ?lite=1 EPUBs, embedded audio entries are stripped from the zip, so mark embedded audio available for server streaming
              if (!this.isLocal && !parsedLocal.hasEmbeddedAudio && parsedLocal.audioTracks?.length && (this.libraryItem?.hasEpub3 || this.libraryItem?.epub3File)) {
                parsedLocal.hasEmbeddedAudio = true
                parsedLocal.audioTracks = parsedLocal.audioTracks.map((t, idx) => ({
                  ...t,
                  index: t.index ?? idx,
                  existsInArchive: true,
                  contentUrl: `/api/items/${this.serverLibraryItemId}/epub3/audio/${t.index ?? idx}`
                }))
              }
              manifest = parsedLocal
            }
          } catch (err) {
            console.warn('[EpubReader] Failed to parse local EPUB3 manifest', err)
          }
        }

        if (this.isDestroyed || !manifest) return
        this.applyEpub3Manifest(manifest)
      } finally {
        this.isLoadingManifest = false
      }
    },

    getAudiobookPlayId() {
      return this.localLibraryItemId || this.serverLibraryItemId
    },

    seekAudiobook(targetTime) {
      const maxDur = this.audiobookTotalDuration || Infinity
      const clamped = Math.max(0, Math.min(maxDur, Number(targetTime) || 0))
      this.lastAudiobookTime = clamped
      if (this.overlaySync) {
        const cue = this.overlaySync.findCueAtTime(clamped, true)
        if (cue) this.highlightCue(cue, { scrollIfNeeded: true })
      }
      if (this.isStreamingThisItem) {
        AbsAudioPlayer.seek({ value: clamped })
      } else {
        this.$eventBus.$emit('play-item', {
          libraryItemId: this.getAudiobookPlayId(),
          serverLibraryItemId: this.serverLibraryItemId,
          startTime: clamped
        })
      }
      this.startAudiobookPoll()
    },

    async toggleReadAlongPlay() {
      if (this.isDestroyed || !this.overlaySync || !this.activeAudioSource) return

      if (this.activeAudioSource === 'audiobook') {
        if (this.isAudiobookPlaying) {
          this.$eventBus.$emit('pause-item')
        } else {
          const payload = {
            libraryItemId: this.getAudiobookPlayId(),
            serverLibraryItemId: this.serverLibraryItemId
          }
          if (!this.isStreamingThisItem && this.lastAudiobookTime > 0) {
            payload.startTime = this.lastAudiobookTime
          }
          this.$eventBus.$emit('play-item', payload)
          this.startAudiobookPoll()
        }
        return
      }

      const audioEl = this.$refs.epub3Audio
      if (!audioEl) return
      if (this.embeddedPlaying) {
        audioEl.pause()
      } else if (this.embeddedTrackIndex < 0) {
        await this.seekEmbeddedToGlobalTime(this.embeddedCurrentTime, true)
      } else {
        audioEl.playbackRate = this.embeddedPlaybackRate
        this.hasPlayedEmbedded = true
        this.lastProgressSyncTs = Date.now()
        audioEl.play().catch((err) => console.error('[EpubReader] Embedded audio play failed', err))
      }
    },

    async selectAudioSource(targetSource) {
      if (!targetSource || targetSource === this.activeAudioSource) return
      await this.toggleAudioSource()
    },

    closeAudiobookPlayer() {
      this.closePopovers()
      this.$eventBus.$emit('close-stream')
    },

    async toggleAudioSource() {
      if (!this.canSwitchAudioSource || !this.overlaySync) return
      this.closePopovers()

      const currentCue = this.activeCue
      if (this.activeAudioSource === 'embedded') {
        const audioEl = this.$refs.epub3Audio
        if (audioEl) audioEl.pause()
        this.activeAudioSource = 'audiobook'
        const targetAudiobookTime = currentCue
          ? this.overlaySync.getAudioTimeForCue(currentCue, true)
          : Math.max(0, this.embeddedCurrentTime - this.localAudioOffset)
        this.lastAudiobookTime = targetAudiobookTime
        if (this.isStreamingThisItem) {
          AbsAudioPlayer.seek({ value: targetAudiobookTime })
          this.startAudiobookPoll()
        }
      } else {
        this.stopAudiobookPoll()
        const wasPlaying = this.isAudiobookPlaying
        if (wasPlaying) {
          this.$eventBus.$emit('pause-item')
        }
        this.activeAudioSource = 'embedded'
        const targetEmbeddedTime = currentCue ? currentCue.globalStart : this.overlaySync.toSmilTime(this.lastAudiobookTime, true)
        this.embeddedCurrentTime = targetEmbeddedTime
        if (wasPlaying) {
          await this.seekEmbeddedToGlobalTime(targetEmbeddedTime, true)
        }
      }
    },

    waitForAudioMetadata(audioEl, seq) {
      return new Promise((resolve, reject) => {
        if (this.isDestroyed || seq !== this.embeddedSeekSeq) {
          return reject(new Error('superseded'))
        }
        if (audioEl.readyState >= 1) {
          return resolve()
        }
        const cleanup = () => {
          audioEl.removeEventListener('loadedmetadata', onLoaded)
          audioEl.removeEventListener('error', onError)
        }
        const onLoaded = () => {
          cleanup()
          resolve()
        }
        const onError = () => {
          cleanup()
          reject(new Error('Failed to load audio track metadata'))
        }
        audioEl.addEventListener('loadedmetadata', onLoaded)
        audioEl.addEventListener('error', onError)
      })
    },

    async seekEmbeddedToGlobalTime(globalTime, autoPlay = false, hasRetriedAuth = false) {
      if (this.isDestroyed || !this.overlaySync) return
      const target = this.overlaySync.findTrackAtTime(globalTime)
      if (!target) return

      const audioEl = this.$refs.epub3Audio
      if (!audioEl) return

      const seq = ++this.embeddedSeekSeq
      const { track, localTime } = target

      if (this.embeddedTrackIndex !== track.index || hasRetriedAuth) {
        this.isSwitchingTrack = true
        this.loadingEmbeddedTrack = true
        try {
          const streamUrl = await this.resolveTrackAudioUrl(track)
          if (this.isDestroyed || seq !== this.embeddedSeekSeq) return
          audioEl.src = streamUrl
          audioEl.load()
          await this.waitForAudioMetadata(audioEl, seq)
          if (this.isDestroyed || seq !== this.embeddedSeekSeq) return
          this.embeddedTrackIndex = track.index
          this.hasRetriedEmbeddedError = false
        } catch (error) {
          if (error?.message === 'superseded' || this.isDestroyed) return
          if (!hasRetriedAuth) {
            try {
              const refreshed = await this.$store.dispatch('user/refreshToken')
              if (refreshed && !this.isDestroyed && seq === this.embeddedSeekSeq) {
                this.isSwitchingTrack = false
                this.loadingEmbeddedTrack = false
                return this.seekEmbeddedToGlobalTime(globalTime, autoPlay, true)
              }
            } catch (refreshErr) {
              console.warn('[EpubReader] Token refresh failed during embedded audio load', refreshErr)
            }
          }
          console.error('[EpubReader] Failed to load embedded audio track', track.index, error)
          this.$toast.error('Failed to load embedded EPUB3 audio track')
          return
        } finally {
          if (seq === this.embeddedSeekSeq) {
            this.isSwitchingTrack = false
            this.loadingEmbeddedTrack = false
          }
        }
      }

      if (this.isDestroyed || seq !== this.embeddedSeekSeq) return

      audioEl.currentTime = localTime
      audioEl.playbackRate = this.embeddedPlaybackRate
      this.embeddedCurrentTime = track.startOffset + localTime
      this.hasPlayedEmbedded = true

      const cue = this.overlaySync.findCueAtTime(this.embeddedCurrentTime, false)
      if (cue) this.highlightCue(cue, { scrollIfNeeded: true })

      if (autoPlay) {
        this.lastProgressSyncTs = Date.now()
        audioEl.play().catch((err) => {
          if (!this.isDestroyed) console.error('[EpubReader] Embedded audio play failed', err)
        })
      }
    },

    onEmbeddedTimeUpdate() {
      if (this.isSwitchingTrack || this.isScrubbing || this.isDestroyed) return
      const audioEl = this.$refs.epub3Audio
      if (!audioEl || this.embeddedTrackIndex < 0 || !this.overlaySync) return
      const track = this.overlaySync.audioTracks[this.embeddedTrackIndex]
      if (!track) return

      const globalTime = track.startOffset + (audioEl.currentTime || 0)
      this.embeddedCurrentTime = globalTime

      const cue = this.overlaySync.findCueAtTime(globalTime, false)
      if (cue && cue.id !== this.activeCue?.id) {
        this.highlightCue(cue, { scrollIfNeeded: true })
      }

      const now = Date.now()
      if (this.embeddedPlaying && this.hasPlayedEmbedded) {
        this.accumulateReadAlongListeningTime(now)
        if (now - this.lastProgressSyncTs >= 10000) {
          this.lastProgressSyncTs = now
          this.syncUnifiedProgress(globalTime)
          this.syncReadAlongSession(globalTime)
        }
      }
    },

    async onEmbeddedTrackEnded() {
      if (this.isDestroyed || !this.overlaySync) return
      const nextTrack = this.overlaySync.audioTracks.find((t) => t.index > this.embeddedTrackIndex && t.existsInArchive !== false)
      if (nextTrack) {
        await this.seekEmbeddedToGlobalTime(nextTrack.startOffset, true)
      } else {
        this.accumulateReadAlongListeningTime()
        this.readAlongLastTickAt = 0
        this.embeddedPlaying = false
        this.syncUnifiedProgress(this.overlaySync.totalDuration, { isFinished: true })
        this.syncReadAlongSession(this.overlaySync.totalDuration, { isFinished: true })
      }
    },

    onEmbeddedPlay() {
      this.embeddedPlaying = true
      this.hasPlayedEmbedded = true
      this.hasRetriedEmbeddedError = false
      const now = Date.now()
      this.lastProgressSyncTs = now
      this.ensureReadAlongSession(this.embeddedCurrentTime, now)
      this.readAlongLastTickAt = now
    },

    onEmbeddedPause() {
      this.accumulateReadAlongListeningTime()
      this.readAlongLastTickAt = 0
      this.embeddedPlaying = false
      if (this.hasPlayedEmbedded) {
        this.syncUnifiedProgress(this.embeddedCurrentTime)
        this.syncReadAlongSession(this.embeddedCurrentTime)
      }
    },

    async onEmbeddedAudioError() {
      if (this.isDestroyed || this.isSwitchingTrack) return
      const wasPlaying = this.embeddedPlaying
      this.accumulateReadAlongListeningTime()
      this.readAlongLastTickAt = 0
      this.embeddedPlaying = false
      this.loadingEmbeddedTrack = false

      if (!this.hasRetriedEmbeddedError && this.embeddedTrackIndex >= 0) {
        this.hasRetriedEmbeddedError = true
        try {
          const refreshed = await this.$store.dispatch('user/refreshToken')
          if (refreshed && !this.isDestroyed) {
            await this.seekEmbeddedToGlobalTime(this.embeddedCurrentTime, wasPlaying, true)
          }
        } catch (err) {
          console.warn('[EpubReader] Token refresh failed on embedded audio error', err)
        }
      }
    },

    onScrubPreview(val) {
      this.isScrubbing = true
      const raw = Number(val) || 0
      this.scrubPreviewTime = this.useChapterTrack ? this.timelineChapterStart + raw : raw
    },

    onScrubCommit(val) {
      this.isScrubbing = false
      const raw = Number(val) || 0
      const targetTime = this.useChapterTrack ? this.timelineChapterStart + raw : raw
      if (this.activeAudioSource === 'audiobook') {
        this.seekAudiobook(targetTime)
      } else if (this.activeAudioSource === 'embedded') {
        this.seekEmbeddedToGlobalTime(targetTime, this.embeddedPlaying)
      }
    },

    setPlaybackRate(rate) {
      const clamped = Math.max(0.5, Math.min(3, Number(Number(rate).toFixed(2)) || 1))
      if (this.activeAudioSource === 'audiobook') {
        this.$store.dispatch('user/updateUserSettings', { playbackRate: clamped })
        if (this.isStreamingThisItem) {
          AbsAudioPlayer.setPlaybackSpeed({ value: clamped })
        }
        return
      }
      this.embeddedPlaybackRate = clamped
      try {
        localStorage.setItem('epub3PlaybackRate', String(clamped))
      } catch (e) {}
      if (this.$refs.epub3Audio) {
        this.$refs.epub3Audio.playbackRate = clamped
      }
    },

    nudgePlaybackSpeed(delta) {
      this.setPlaybackRate((Number(this.currentPlaybackRate) || 1) + delta)
    },

    seekRelative(deltaSeconds) {
      if (!this.overlaySync) return
      if (this.activeAudioSource === 'embedded') {
        const next = Math.max(0, Math.min(this.embeddedTotalDuration, this.embeddedCurrentTime + deltaSeconds))
        this.seekEmbeddedToGlobalTime(next, this.embeddedPlaying)
      } else if (this.activeAudioSource === 'audiobook') {
        const next = Math.max(0, Math.min(this.audiobookTotalDuration || Infinity, (this.lastAudiobookTime || 0) + deltaSeconds))
        this.seekAudiobook(next)
      }
    },

    jumpToAudioChapter(chapter) {
      if (!chapter || !this.overlaySync) return
      this.showChapterPicker = false
      if (this.activeAudioSource === 'audiobook') {
        const targetTime = chapter.isAudiobookChapter
          ? Math.max(0, Number(chapter.start) || 0)
          : Math.max(0, (Number(chapter.start) || 0) - this.localAudioOffset)
        this.seekAudiobook(targetTime)
      } else if (this.activeAudioSource === 'embedded') {
        const targetTime = Math.max(0, Number(chapter.start) || 0)
        this.seekEmbeddedToGlobalTime(targetTime, true)
      }
    },

    jumpNextChapter() {
      if (!this.overlaySync || !this.audioChapters.length) return
      const applyOffset = this.activeAudioSource === 'audiobook' && !this.audioChapters[0]?.isAudiobookChapter
      const nextCh = this.overlaySync.getNextChapter(this.currentPlaybackTime, this.audioChapters, applyOffset)
      if (nextCh) this.jumpToAudioChapter(nextCh)
    },

    jumpPrevChapter() {
      if (!this.overlaySync || !this.audioChapters.length) return
      const applyOffset = this.activeAudioSource === 'audiobook' && !this.audioChapters[0]?.isAudiobookChapter
      const prevCh = this.overlaySync.getPrevChapter(this.currentPlaybackTime, this.audioChapters, applyOffset, 3)
      if (prevCh) this.jumpToAudioChapter(prevCh)
    },

    jumpNextCue() {
      if (!this.overlaySync) return
      const nextCue = this.overlaySync.getNextCue(this.activeCue)
      if (nextCue) this.seekToCue(nextCue)
    },

    jumpPrevCue() {
      if (!this.overlaySync) return
      const prevCue = this.overlaySync.getPrevCue(this.activeCue)
      if (prevCue) this.seekToCue(prevCue)
    },

    seekToCue(cue) {
      if (!cue || !this.overlaySync) return
      const isAudiobook = this.activeAudioSource === 'audiobook'
      const targetTime = this.overlaySync.getAudioTimeForCue(cue, isAudiobook)
      this.highlightCue(cue, { scrollIfNeeded: true })

      if (isAudiobook) {
        this.seekAudiobook(targetTime)
      } else if (this.activeAudioSource === 'embedded') {
        this.seekEmbeddedToGlobalTime(targetTime, true)
      }
    },

    nudgeOffset(delta) {
      this.localAudioOffset = Number((Number(this.localAudioOffset || 0) + delta).toFixed(2))
      this.offsetDirty = true
      this.applyOffsetUpdate()
    },

    resetOffset() {
      this.localAudioOffset = 0
      this.offsetDirty = true
      this.applyOffsetUpdate()
    },

    applyOffsetUpdate() {
      if (this.overlaySync) {
        this.overlaySync.setAudioOffset(this.localAudioOffset)
        const cue = this.overlaySync.findCueAtTime(this.lastAudiobookTime, true)
        if (cue) {
          this.highlightCue(cue, { scrollIfNeeded: true })
        }
      }
      if (!this.userCanUpdate && this.serverLibraryItemId) {
        try {
          localStorage.setItem(`epub3Offset-${this.serverLibraryItemId}`, String(this.localAudioOffset))
        } catch (e) {}
      }
    },

    async saveOffsetToServer() {
      if (!this.serverLibraryItemId) return
      try {
        await this.$axios.$patch(`/api/items/${this.serverLibraryItemId}/epub3/sync`, {
          audioOffset: this.localAudioOffset
        })
        this.offsetDirty = false
        this.$toast.success(this.$strings.ToastEpub3SyncUpdateSuccess || 'Sync offset saved')
      } catch (error) {
        console.error('[EpubReader] Failed to save audio offset', error)
        this.$toast.error(this.$strings.ToastEpub3SyncUpdateFailed || 'Failed to save sync offset')
      }
    },

    startAudiobookPoll() {
      this.stopAudiobookPoll()
      const pollOnce = async () => {
        if (this.isDestroyed || this.isPollingAudiobookTime || !this.overlaySync || this.activeAudioSource !== 'audiobook' || !this.isStreamingThisItem) return
        this.isPollingAudiobookTime = true
        try {
          const data = await AbsAudioPlayer.getCurrentTime()
          if (this.isDestroyed || this.isScrubbing) return
          const currentTime = Number(data?.value)
          if (!Number.isFinite(currentTime)) return
          this.lastAudiobookTime = currentTime
          if (!this.isAudiobookPlaying && this.activeCue) return
          const cue = this.overlaySync.findCueAtTime(currentTime, true)
          if (cue && cue.id !== this.activeCue?.id) {
            this.highlightCue(cue, { scrollIfNeeded: true })
          }
        } catch (e) {
          // Ignore transient bridge errors
        } finally {
          this.isPollingAudiobookTime = false
        }
      }
      pollOnce()
      this.audiobookPollTimer = setInterval(pollOnce, 180)
    },

    stopAudiobookPoll() {
      if (this.audiobookPollTimer) {
        clearInterval(this.audiobookPollTimer)
        this.audiobookPollTimer = null
      }
    },

    clearCurrentHighlight() {
      if (this.highlightedEl) {
        this.highlightedEl.classList.remove('abs-epub3-active')
        const customClass = this.overlaySync?.activeClass
        if (customClass && customClass !== 'abs-epub3-active') {
          this.highlightedEl.classList.remove(customClass)
        }
        this.highlightedEl = null
      }
    },

    findRenderedElementForCue(cue) {
      if (!this.rendition || !cue?.fragmentId) return null
      const targetHref = normalizeHref(cue.textHref)
      const targetBase = targetHref.split('/').pop()
      const contentsList = this.rendition.getContents() || []

      for (const contents of contentsList) {
        const doc = contents?.document
        if (!doc) continue
        const spineItem = this.book?.spine?.get?.(contents.sectionIndex)
        const rawHref = spineItem?.href || contents.section?.href || ''
        const sectionHref = normalizeHref(rawHref)
        const sectionBase = sectionHref.split('/').pop()
        const sameSection =
          sectionHref &&
          (sectionHref === targetHref ||
            sectionHref.endsWith(`/${targetHref}`) ||
            targetHref.endsWith(`/${sectionHref}`) ||
            (targetBase && sectionBase === targetBase))
        if (!sameSection) continue
        const el = doc.getElementById(cue.fragmentId)
        if (el) return { el, contents }
      }

      for (const contents of contentsList) {
        const doc = contents?.document
        if (!doc) continue
        const el = doc.getElementById(cue.fragmentId)
        if (el) return { el, contents }
      }
      return null
    },

    applyHighlightStylesheet(doc) {
      if (!doc?.head) return
      const styleId = 'abs-epub3-highlight-style'
      let styleEl = doc.getElementById(styleId)
      if (!this.spokenHighlightStyle) {
        if (styleEl) styleEl.textContent = ''
        return
      }
      if (!styleEl) {
        styleEl = doc.createElement('style')
        styleEl.id = styleId
      }
      doc.head.appendChild(styleEl)

      const decls = Object.entries(this.spokenHighlightStyle)
        .map(([prop, val]) => `${prop}: ${val};`)
        .join(' ')
      const selectors = ['.abs-epub3-active', '.abs-epub3-active *']
      const customClass = this.overlaySync?.activeClass
      if (customClass && customClass !== 'abs-epub3-active') {
        selectors.push(`.${customClass}`, `.${customClass} *`)
      }
      styleEl.textContent = `${selectors.join(', ')} { ${decls} }`
    },

    isElementVisibleInViewport(el, contents) {
      try {
        const frameEl = contents?.window?.frameElement
        const containerEl = this.$refs.viewer?.querySelector('.epub-container') || this.$refs.viewer
        if (frameEl && containerEl) {
          const elRect = el.getBoundingClientRect()
          const frameRect = frameEl.getBoundingClientRect()
          const containerRect = containerEl.getBoundingClientRect()

          const absLeft = frameRect.left + elRect.left
          const absRight = frameRect.left + elRect.right
          const absTop = frameRect.top + elRect.top
          const absBottom = frameRect.top + elRect.bottom

          const horizVisible = absLeft >= containerRect.left - 4 && absRight <= containerRect.right + 4
          const vertVisible = absBottom > containerRect.top && absTop < containerRect.bottom
          return horizVisible && vertVisible
        }

        const loc = this.rendition?.currentLocation?.()
        if (loc?.start?.cfi && loc?.end?.cfi && typeof contents?.cfiFromNode === 'function') {
          const elCfi = contents.cfiFromNode(el)
          if (elCfi) {
            const cfiHelper = new ePub.CFI()
            return cfiHelper.compare(elCfi, loc.start.cfi) >= 0 && cfiHelper.compare(elCfi, loc.end.cfi) <= 0
          }
        }
        return true
      } catch (e) {
        return true
      }
    },

    resolveSpineHrefForCue(cue) {
      if (!cue?.textHref) return ''
      const targetNorm = normalizeHref(cue.textHref)
      const spineItems = this.book?.spine?.spineItems || []
      const match = spineItems.find((item) => {
        const norm = normalizeHref(item.href)
        return norm === targetNorm || norm.endsWith(`/${targetNorm}`) || targetNorm.endsWith(`/${norm}`)
      })
      return match ? match.href : cue.textHref
    },

    highlightCue(cue, { scrollIfNeeded = true } = {}) {
      if (!cue || this.isDestroyed) return
      this.activeCue = cue
      this.clearCurrentHighlight()

      const found = this.findRenderedElementForCue(cue)
      if (found) {
        const { el, contents } = found
        if (this.highlightSpokenEnabled) {
          this.applyHighlightStylesheet(el.ownerDocument)
          el.classList.add('abs-epub3-active')
          const customClass = this.overlaySync?.activeClass
          if (customClass && customClass !== 'abs-epub3-active') {
            el.classList.add(customClass)
          }
          this.highlightedEl = el
        }

        if (scrollIfNeeded && this.autoFollow && !this.isElementVisibleInViewport(el, contents)) {
          this.navigateToCue(cue, contents, el)
        }
      } else if (scrollIfNeeded && this.autoFollow) {
        this.navigateToCue(cue)
      }
    },

    async navigateToCue(cue, contents = null, el = null) {
      if (!this.rendition || !cue || this.isDestroyed) return
      if (this.isNavigatingToCue) {
        this.pendingNavCue = cue
        return
      }
      this.isNavigatingToCue = true
      try {
        if (contents && el && typeof contents.cfiFromNode === 'function') {
          const cfi = contents.cfiFromNode(el)
          if (cfi) {
            await this.rendition.display(cfi)
            return
          }
        }
        const exactHref = this.resolveSpineHrefForCue(cue)
        const target = cue.fragmentId ? `${exactHref}#${cue.fragmentId}` : exactHref
        await this.rendition.display(target)
      } catch (error) {
        console.warn('[EpubReader] navigateToCue failed', error)
      } finally {
        this.isNavigatingToCue = false
        if (this.isDestroyed) return

        const nextPending = this.pendingNavCue
        this.pendingNavCue = null
        if (nextPending && nextPending.id !== cue.id) {
          this.highlightCue(nextPending, { scrollIfNeeded: true })
        } else if (this.activeCue && this.activeCue.id === cue.id) {
          this.highlightCue(cue, { scrollIfNeeded: false })
        }
      }
    },

    findCueForTargetInSection(targetNode, sectionHref, doc) {
      if (!this.overlaySync || !this.overlaySync.hasCues || !targetNode) return null
      if (targetNode.closest && targetNode.closest('a[href]')) return null
      let node = targetNode
      while (node && node !== doc?.body) {
        if (node.id) {
          const cue = this.overlaySync.findCueByFragment(sectionHref, node.id)
          if (cue) return cue
        }
        node = node.parentElement
      }
      return null
    },

    findCueForTouchTarget(targetNode) {
      if (!this.overlaySync || !this.overlaySync.hasCues || !targetNode) return null
      const doc = targetNode.ownerDocument
      const contentsList = this.rendition?.getContents?.() || []
      const matchContents = contentsList.find((c) => c?.document === doc)
      const spineItem = matchContents ? this.book?.spine?.get?.(matchContents.sectionIndex) : null
      const sectionHref = spineItem?.href || matchContents?.section?.href || ''
      return this.findCueForTargetInSection(targetNode, sectionHref, doc)
    },

    findCueForSelection(selection, contents) {
      if (!this.overlaySync || !this.overlaySync.hasCues || !selection || selection.rangeCount === 0) return null
      const doc = contents?.document
      if (!doc) return null
      const spineItem = this.book?.spine?.get?.(contents.sectionIndex)
      const sectionHref = spineItem?.href || contents?.section?.href || ''
      if (!sectionHref) return null

      const range = selection.getRangeAt(0)
      const startNode = range.startContainer?.nodeType === 3 ? range.startContainer.parentElement : range.startContainer
      const directCue = this.findCueForTargetInSection(startNode, sectionHref, doc)
      if (directCue) return directCue

      const root = range.commonAncestorContainer?.nodeType === 3 ? range.commonAncestorContainer.parentElement : range.commonAncestorContainer
      if (root && typeof root.querySelectorAll === 'function') {
        const candidates = root.querySelectorAll('[id]')
        for (const el of candidates) {
          try {
            if (range.intersectsNode(el)) {
              const cue = this.overlaySync.findCueByFragment(sectionHref, el.id)
              if (cue) return cue
            }
          } catch (e) {}
        }
      }
      return null
    },

    attachIframeClickHandler(section, view) {
      const doc = view?.document
      if (!doc || this.iframeClickHandlers.has(view)) return

      let pointerDown = null

      const mousedownHandler = (event) => {
        pointerDown = {
          x: event.clientX,
          y: event.clientY,
          time: Date.now()
        }
      }

      const touchstartHandler = (event) => {
        const touch = event?.touches?.[0]
        if (touch) {
          pointerDown = {
            x: touch.clientX,
            y: touch.clientY,
            time: Date.now()
          }
        }
      }

      const handler = (event) => {
        if (this.showChapterPicker || this.showSpeedMenu || this.showOffsetMenu) {
          this.closePopovers()
        }
        if (event.target?.closest?.('a[href]')) return

        const down = pointerDown
        pointerDown = null
        const dragDist = down ? Math.hypot(event.clientX - down.x, event.clientY - down.y) : 0
        const pressDuration = down ? Date.now() - down.time : 0
        const selection = view.window?.getSelection?.()
        const hasSelection = Boolean(selection && selection.toString().trim().length > 0)

        // Preserve intentional drag-selections, double/triple-click selections, and long-press selections
        if (dragDist >= 5 || event.detail >= 2 || (hasSelection && pressDuration >= 400)) {
          return
        }

        // Genuine single click/tap (< 5px): clear any stale or accidental selection so phrase seeking works immediately
        if (hasSelection) {
          try {
            selection.removeAllRanges()
          } catch (e) {}
        }
        this.pendingSelection = null

        if (!this.overlaySync || !this.overlaySync.hasCues) return

        const cue = this.findCueForTargetInSection(event.target, section.href, doc)
        if (cue) {
          this.seekToCue(cue)
        }
      }

      doc.addEventListener('mousedown', mousedownHandler)
      doc.addEventListener('touchstart', touchstartHandler, { passive: true })
      doc.addEventListener('click', handler)
      this.iframeClickHandlers.set(view, { doc, mousedownHandler, touchstartHandler, handler })
    },

    detachIframeClickHandler(view) {
      const entry = this.iframeClickHandlers.get(view)
      if (!entry) return
      try {
        if (entry.mousedownHandler) entry.doc.removeEventListener('mousedown', entry.mousedownHandler)
        if (entry.touchstartHandler) entry.doc.removeEventListener('touchstart', entry.touchstartHandler)
        entry.doc.removeEventListener('click', entry.handler)
      } catch (e) {}
      this.iframeClickHandlers.delete(view)
    },

    generateReadAlongSessionId() {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID()
      }
      const bytes = new Uint8Array(16)
      if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        crypto.getRandomValues(bytes)
      } else {
        for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256)
      }
      bytes[6] = (bytes[6] & 0x0f) | 0x40
      bytes[8] = (bytes[8] & 0x3f) | 0x80
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
    },

    getLocalDateParts(ts = Date.now()) {
      const d = new Date(ts)
      const yyyy = d.getFullYear()
      const mm = String(d.getMonth() + 1).padStart(2, '0')
      const dd = String(d.getDate()).padStart(2, '0')
      const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
      return {
        dateStr: `${yyyy}-${mm}-${dd}`,
        dayOfWeek: days[d.getDay()]
      }
    },

    ensureReadAlongSession(startTime = 0, now = Date.now()) {
      const { dateStr } = this.getLocalDateParts(now)
      if (!this.readAlongSessionId || this.readAlongSessionDate !== dateStr) {
        this.readAlongSessionId = this.generateReadAlongSessionId()
        this.readAlongSessionStartTime = Number(startTime) || 0
        this.readAlongSessionStartedAt = now
        this.readAlongSessionDate = dateStr
        this.readAlongTimeListening = 0
        this.readAlongLastSyncedTimeListening = 0
      }
    },

    accumulateReadAlongListeningTime(now = Date.now()) {
      if (!this.embeddedPlaying || this.activeAudioSource !== 'embedded') return
      if (this.readAlongLastTickAt > 0) {
        const deltaSec = (now - this.readAlongLastTickAt) / 1000
        if (deltaSec > 0 && deltaSec <= 5) {
          this.readAlongTimeListening += deltaSec
        }
      }
      this.readAlongLastTickAt = now
    },

    syncReadAlongSession(currentTime, { isFinished = false, force = false } = {}) {
      if (!this.keepProgress || !this.overlaySync || this.activeAudioSource !== 'embedded') return
      if (this.isDestroyed && !force) return
      if (!this.serverLibraryItemId || !this.readAlongSessionId) return

      const timeListening = Math.round(this.readAlongTimeListening)
      if (timeListening < 1) return
      if (!force && !isFinished && timeListening <= this.readAlongLastSyncedTimeListening) return

      const now = Date.now()
      const { dateStr, dayOfWeek } = this.getLocalDateParts(now)
      const duration = this.overlaySync.totalDuration || 0
      const progress = isFinished ? 1 : this.overlaySync.getProgressForTime(currentTime)
      const cfi = this.rendition?.location?.start?.cfi || null
      const ebookPct = this.rendition?.location?.end?.percentage || (progress > 0 ? progress : null)
      const media = this.libraryItem?.media || {}
      const metadata = media.metadata || {}

      const payload = {
        id: this.readAlongSessionId,
        libraryItemId: this.serverLibraryItemId,
        libraryId: this.libraryItem?.libraryId || null,
        mediaType: 'book',
        displayTitle: metadata.title || '',
        displayAuthor: (metadata.authors || []).map((a) => a.name).join(', '),
        coverPath: media.coverPath || null,
        duration,
        playMethod: this.isLocal ? 3 : 0,
        mediaPlayer: 'epub3-read-along',
        startTime: Number(this.readAlongSessionStartTime) || 0,
        currentTime: Number(currentTime) || 0,
        timeListening,
        date: dateStr,
        dayOfWeek,
        startedAt: this.readAlongSessionStartedAt || now,
        updatedAt: now
      }
      if (cfi) payload.ebookLocation = cfi
      if (ebookPct != null) payload.ebookProgress = ebookPct
      if (isFinished) payload.isFinished = true

      this.readAlongLastSyncedTimeListening = timeListening
      this.$nativeHttp.post('/api/session/local', payload).catch((error) => {
        console.warn('[EpubReader] syncReadAlongSession failed', error)
      })
    },

    syncUnifiedProgress(currentTime, { isFinished = false } = {}) {
      if (!this.keepProgress || !this.overlaySync || this.isDestroyed) return
      const duration = this.overlaySync.totalDuration || 0
      const progress = isFinished ? 1 : this.overlaySync.getProgressForTime(currentTime)
      const payload = {
        currentTime: Number(currentTime) || 0
      }
      if (duration > 0) {
        payload.duration = duration
        payload.progress = progress
      }
      if (isFinished) {
        payload.isFinished = true
      }
      const cfi = this.rendition?.location?.start?.cfi
      if (cfi) {
        payload.ebookLocation = cfi
      }
      const ebookPct = this.rendition?.location?.end?.percentage
      if (ebookPct) {
        payload.ebookProgress = ebookPct
      } else if (progress > 0) {
        payload.ebookProgress = progress
      }
      this.updateProgress(payload)
    },

    // =====================================================
    // Progress & Location Storage
    // =====================================================

    /**
     * @param {object} payload
     * @param {string} payload.ebookLocation - CFI of the current location
     * @param {string} payload.ebookProgress - eBook Progress Percentage
     */
    async updateProgress(payload) {
      if (!this.keepProgress) return

      // Update local item
      if (this.localLibraryItemId) {
        const localPayload = {
          localLibraryItemId: this.localLibraryItemId,
          ...payload
        }
        const localResponse = await this.$db.updateLocalEbookProgress(localPayload)
        if (localResponse.localMediaProgress) {
          this.$store.commit('globals/updateLocalMediaProgress', localResponse.localMediaProgress)
        }
      }

      // Update server item
      if (this.serverLibraryItemId) {
        this.$nativeHttp.patch(`/api/me/progress/${this.serverLibraryItemId}`, payload).catch((error) => {
          console.error('EpubReader.updateProgress failed:', error)
        })
      }
    },
    getAllEbookLocationData() {
      const locations = []
      let totalSize = 0 // Total in bytes

      for (const key in localStorage) {
        if (!localStorage.hasOwnProperty(key) || !key.startsWith('ebookLocations-')) {
          continue
        }

        try {
          const ebookLocations = JSON.parse(localStorage[key])
          if (!ebookLocations.locations) throw new Error('Invalid locations object')

          ebookLocations.key = key
          ebookLocations.size = (localStorage[key].length + key.length) * 2
          locations.push(ebookLocations)
          totalSize += ebookLocations.size
        } catch (error) {
          console.error('Failed to parse ebook locations', key, error)
          localStorage.removeItem(key)
        }
      }

      // Sort by oldest lastAccessed first
      locations.sort((a, b) => a.lastAccessed - b.lastAccessed)

      return {
        locations,
        totalSize
      }
    },
    /** @param {string} locationString */
    checkSaveLocations(locationString) {
      const maxSizeInBytes = 3000000 // Allow epub locations to take up to 3MB of space
      const newLocationsSize = JSON.stringify({ lastAccessed: Date.now(), locations: locationString }).length * 2

      // Too large overall
      if (newLocationsSize > maxSizeInBytes) {
        console.error('Epub locations are too large to store. Size =', newLocationsSize)
        return
      }

      const ebookLocationsData = this.getAllEbookLocationData()

      let availableSpace = maxSizeInBytes - ebookLocationsData.totalSize

      // Remove epub locations until there is room for locations
      while (availableSpace < newLocationsSize && ebookLocationsData.locations.length) {
        const oldestLocation = ebookLocationsData.locations.shift()
        console.log(`Removing cached locations for epub "${oldestLocation.key}" taking up ${oldestLocation.size} bytes`)
        availableSpace += oldestLocation.size
        localStorage.removeItem(oldestLocation.key)
      }

      console.log(`Cacheing epub locations with key "${this.localStorageLocationsKey}" taking up ${newLocationsSize} bytes`)
      this.saveLocations(locationString)
    },
    /** @param {string} locationString */
    saveLocations(locationString) {
      localStorage.setItem(
        this.localStorageLocationsKey,
        JSON.stringify({
          lastAccessed: Date.now(),
          locations: locationString
        })
      )
    },
    loadLocations() {
      const locationsObjString = localStorage.getItem(this.localStorageLocationsKey)
      if (!locationsObjString) return null

      const locationsObject = JSON.parse(locationsObjString)

      // Remove invalid location objects
      if (!locationsObject.locations) {
        console.error('Invalid epub locations stored', this.localStorageLocationsKey)
        localStorage.removeItem(this.localStorageLocationsKey)
        return null
      }

      // Update lastAccessed
      this.saveLocations(locationsObject.locations)

      return locationsObject.locations
    },
    /** @param {object} location */
    relocated(location) {
      console.log(`[EpubReader] relocated ${location.start.cfi}`)
      if (this.inittingDisplay || this.isNavigatingToCue) {
        return
      }
      this.currentLocationNum = location.start.location

      if (this.currentLocationCfi === location.start.cfi) {
        return
      }

      this.currentLocationCfi = location.start.cfi

      if (location.end.percentage) {
        this.updateProgress({
          ebookLocation: location.start.cfi,
          ebookProgress: location.end.percentage
        })
        this.progress = Math.round(location.end.percentage * 100)
      } else {
        this.updateProgress({
          ebookLocation: location.start.cfi
        })
      }
    },

    // =====================================================
    // EPUB Initialization
    // =====================================================

    initEpub() {
      this.progress = Math.round((this.userItemProgress?.ebookProgress || 0) * 100)

      /** @type {EpubReader} */
      const reader = this
      const seq = ++this.initSeq

      this.isLoadingBook = true
      this.loadError = null
      this.loadStatusText = this.$strings.MessageLoading
      this.downloadLoadedBytes = 0
      this.downloadTotalBytes = 0
      this.downloadProgressPercent = null

      const isStale = () => this.isDestroyed || seq !== this.initSeq
      const setLoadError = (error) => {
        if (isStale()) return
        this.isLoadingBook = false
        this.loadError = this.loadError || error?.message || String(error || 'Unknown error')
      }

      // Use axios to make request because we have token refresh logic in interceptor
      const customRequest = async (url) => {
        try {
          const data = await this.$axios.$get(url, {
            responseType: 'arraybuffer',
            onDownloadProgress: (progressEvent) => {
              if (isStale()) return
              const loaded = Number(progressEvent?.loaded) || 0
              const total = Number(progressEvent?.total) || 0
              this.downloadLoadedBytes = loaded
              this.downloadTotalBytes = total
              this.loadStatusText = this.$strings.MessageDownloading
              if (total > 0) {
                this.downloadProgressPercent = Math.min(100, Math.round((loaded / total) * 100))
              }
            }
          })
          if (!isStale()) {
            this.downloadProgressPercent = 100
            this.loadStatusText = this.$strings.MessageLoading
          }
          return data
        } catch (error) {
          console.error('EpubReader.initEpub customRequest failed:', error)
          setLoadError(error)
          throw error
        }
      }

      console.log('[EpubReader] initEpub', reader.loadUrl)
      /** @type {ePub.Book} */
      reader.book = new ePub(reader.loadUrl, {
        width: window.innerWidth,
        height: Math.max(200, window.innerHeight - this.readerHeightOffset),
        openAs: 'epub',
        requestMethod: this.isLocal ? null : customRequest
      })

      /** @type {ePub.Rendition} */
      reader.rendition = reader.book.renderTo('viewer', {
        width: window.innerWidth,
        height: Math.max(200, window.innerHeight - this.readerHeightOffset),
        snap: true,
        manager: 'continuous',
        flow: 'paginated'
      })

      reader.book.ready
        .then(() => {
          if (isStale()) return
          console.log('%c [EpubReader] Book ready', 'color:cyan;')

          let displayCfi = reader.book.locations.start
          if (this.savedEbookLocation && reader.book.spine.get(this.savedEbookLocation)) {
            displayCfi = this.savedEbookLocation
          }

          reader.rendition.on('displayed', async () => {
            console.log('%c [EpubReader] Rendition displayed', 'color:blue;')

            // Overriding the needsSnap function in epubjs `snap.js` to fix a bug with scrollLeft being a decimal
            if (reader.rendition?.manager?.snapper) {
              reader.rendition.manager.snapper.needsSnap = function () {
                let left = Math.round(this.scrollLeft)
                let snapWidth = this.layout.pageWidth * this.layout.divisor
                return left % snapWidth !== 0
              }
            }
          })

          reader.rendition.on('rendered', (section, view) => {
            if (isStale()) return
            this.isLoadingBook = false
            this.applyTheme()
            this.attachIframeClickHandler(section, view)
            if (this.activeCue) {
              this.highlightCue(this.activeCue, { scrollIfNeeded: false })
            }
          })

          reader.rendition.on('removed', (section, view) => {
            this.detachIframeClickHandler(view)
          })

          reader.rendition.on('selected', (cfiRange, contents) => {
            this.onTextSelected(cfiRange, contents)
          })

          // set up event listeners
          reader.rendition.on('relocated', reader.relocated)

          reader.rendition.on('displayError', (err) => {
            console.log('[EpubReader] Display error', err)
          })

          reader.rendition.on('touchstart', (event) => {
            if (event?.touches?.[0]) {
              this.iframeTouchStart = {
                x: event.touches[0].screenX,
                y: event.touches[0].screenY,
                time: Date.now()
              }
            }
            this.$emit('touchstart', event)
          })
          reader.rendition.on('touchend', (event) => {
            // If tapping directly on a SMIL cue while Read-Along is active, let click-to-seek handle it without toggling Reader's top toolbar
            if (this.hasReadAlongBar && event?.changedTouches?.[0] && this.iframeTouchStart) {
              const dx = Math.abs(event.changedTouches[0].screenX - this.iframeTouchStart.x)
              const dy = Math.abs(event.changedTouches[0].screenY - this.iframeTouchStart.y)
              const dist = Math.sqrt(dx * dx + dy * dy)
              const elapsed = Date.now() - (this.iframeTouchStart.time || 0)
              if (dist < 30 && elapsed < 350 && this.findCueForTouchTarget(event.target)) {
                return
              }
            }
            this.$emit('touchend', event)
          })

          // load ebook cfi locations
          const savedLocations = this.loadLocations()
          if (savedLocations) {
            reader.book.locations.load(savedLocations)
            this.totalLocations = reader.book.locations.length()
          } else {
            reader.book.locations.generate(100).then(() => {
              if (isStale()) return
              this.totalLocations = reader.book.locations.length()
              this.currentLocationNum = reader.rendition.currentLocation()?.start.location || 0
              this.checkSaveLocations(reader.book.locations.save())
            })
          }

          // Load passage highlights & EPUB3 Read-Along manifest
          this.loadUserHighlights()
          this.loadEpub3Manifest()

          // TODO: To get the correct page need to render twice. On book ready and after first display. Figure out why
          console.log(`[EpubReader] Displaying cfi ${displayCfi}`)
          this.currentLocationCfi = displayCfi
          reader.rendition
            .display(displayCfi)
            .then(() => {
              reader.rendition.display(displayCfi).then(() => {
                this.inittingDisplay = false
                if (!isStale()) this.isLoadingBook = false
              })
            })
            .catch((error) => {
              console.error('[EpubReader] Failed to display book', error)
              setLoadError(error)
            })
        })
        .catch((error) => {
          console.error('[EpubReader] Failed to open book', error)
          setLoadError(error)
        })
    },
    applyTheme() {
      if (!this.rendition) return
      this.rendition.getContents().forEach((c) => {
        c.addStylesheetRules(this.themeRules)
        this.applyHighlightStylesheet(c.document)
      })
    },
    async screenOrientationChange() {
      if (this.isRefreshingUI) return
      this.isRefreshingUI = true
      const windowWidth = window.innerWidth
      this.refreshUI()

      // Window width does not always change right away. Wait up to 250ms for a change.
      // iPhone 10 on iOS 16 took between 100 - 200ms to update when going from portrait to landscape
      //   but landscape to portrait was immediate
      for (let i = 0; i < 5; i++) {
        await new Promise((resolve) => setTimeout(resolve, 50))
        if (window.innerWidth !== windowWidth) {
          this.refreshUI()
          break
        }
      }

      this.isRefreshingUI = false
    },
    refreshUI() {
      this.readAlongBarHeight = this.$refs.readAlongBar?.offsetHeight || 0
      if (this.rendition?.resize) {
        this.rendition.resize(window.innerWidth, Math.max(200, window.innerHeight - this.readerHeightOffset))
      }
    }
  },
  mounted() {
    try {
      const savedRate = Number(localStorage.getItem('epub3PlaybackRate'))
      if (Number.isFinite(savedRate) && savedRate >= 0.5 && savedRate <= 3) {
        this.embeddedPlaybackRate = Number(savedRate.toFixed(2))
      }
    } catch (e) {}

    this.initEpub()

    if (screen.orientation) {
      // Not available on ios
      screen.orientation.addEventListener('change', this.screenOrientationChange)
    } else {
      document.addEventListener('orientationchange', this.screenOrientationChange)
    }
    window.addEventListener('resize', this.screenOrientationChange)
  },
  beforeDestroy() {
    this.isDestroyed = true
    this.embeddedSeekSeq++
    this.stopAudiobookPoll()
    this.clearCurrentHighlight()

    if (this.$refs.epub3Audio) {
      try {
        this.$refs.epub3Audio.pause()
        this.$refs.epub3Audio.removeAttribute('src')
        this.$refs.epub3Audio.load()
      } catch (e) {}
    }

    if (this.activeAudioSource === 'embedded' && this.hasPlayedEmbedded) {
      this.accumulateReadAlongListeningTime()
      this.readAlongLastTickAt = 0
      this.syncReadAlongSession(this.embeddedCurrentTime, { force: true })
    }

    if (this.activeAudioSource === 'embedded' && this.hasPlayedEmbedded && this.embeddedCurrentTime > 0 && this.keepProgress) {
      const duration = this.overlaySync?.totalDuration || 0
      const progress = this.overlaySync?.getProgressForTime(this.embeddedCurrentTime) || 0
      const payload = {
        currentTime: Number(this.embeddedCurrentTime) || 0,
        ...(duration > 0 ? { duration, progress } : {}),
        ...(this.rendition?.location?.start?.cfi ? { ebookLocation: this.rendition.location.start.cfi } : {})
      }
      if (this.serverLibraryItemId) {
        this.$nativeHttp.patch(`/api/me/progress/${this.serverLibraryItemId}`, payload).catch(() => {})
      }
    }

    for (const view of Array.from(this.iframeClickHandlers.keys())) {
      this.detachIframeClickHandler(view)
    }

    if (this.localAudioBlobUrl) {
      try {
        URL.revokeObjectURL(this.localAudioBlobUrl)
      } catch (e) {}
      this.localAudioBlobUrl = null
    }
    this.book?.destroy()

    if (screen.orientation) {
      // Not available on ios
      screen.orientation.removeEventListener('change', this.screenOrientationChange)
    } else {
      document.removeEventListener('orientationchange', this.screenOrientationChange)
    }
    window.removeEventListener('resize', this.screenOrientationChange)
  }
}
</script>

<style>
#epub-frame {
  height: calc(100% - 32px);
  max-height: calc(100% - 32px);
  overflow: hidden;
}
.reader-player-open #epub-frame {
  height: calc(100% - 132px);
  max-height: calc(100% - 132px);
  overflow: hidden;
}
</style>
