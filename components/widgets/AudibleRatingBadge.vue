<template>
  <div v-if="shouldShow" class="flex flex-col items-center mt-1.5 mb-1">
    <button
      v-if="rating"
      type="button"
      class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-xs text-amber-200 active:scale-95 transition-transform"
      @click="openModal"
    >
      <span class="material-symbols fill text-sm text-amber-400 leading-none">star</span>
      <span class="font-semibold text-white">{{ formattedAverage }}</span>
      <span class="text-white/60">({{ formattedCount }})</span>
      <span class="text-amber-300/80">· Audible</span>
    </button>

    <!-- Bottom Sheet / Modal for Star Distribution & Audible Reviews -->
    <div v-if="showModal" class="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4" @click.self="showModal = false">
      <div class="w-full max-w-lg bg-bg border-t sm:border border-border rounded-t-2xl sm:rounded-xl max-h-[82vh] flex flex-col overflow-hidden">
        <div class="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
          <p class="text-base font-semibold text-fg">Audible Ratings &amp; Reviews</p>
          <button type="button" class="p-1 text-fg-muted" @click="showModal = false">
            <span class="material-symbols text-2xl">close</span>
          </button>
        </div>

        <div class="p-4 overflow-y-auto space-y-4">
          <div v-if="rating" class="flex items-center gap-4 pb-3 border-b border-border">
            <div class="flex flex-col items-center justify-center min-w-24 bg-primary/50 rounded-lg p-3 border border-border">
              <div class="text-3xl font-bold text-fg leading-none">{{ formattedAverage }}</div>
              <div class="flex items-center gap-0.5 mt-1.5">
                <span
                  v-for="n in 5"
                  :key="n"
                  class="material-symbols text-sm leading-none"
                  :class="n <= Math.round(rating.averageRating) ? 'fill text-amber-400' : 'text-fg-muted/40'"
                >star</span>
              </div>
              <p class="text-[11px] text-fg-muted mt-1">{{ Number(rating.numRatings).toLocaleString() }}</p>
            </div>

            <div class="flex-grow space-y-1">
              <div v-for="star in [5, 4, 3, 2, 1]" :key="star" class="flex items-center gap-2 text-xs">
                <span class="w-7 text-right text-fg-muted">{{ star }} ★</span>
                <div class="flex-grow h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div class="h-full rounded-full bg-amber-400" :style="{ width: starPercent(star) + '%' }" />
                </div>
                <span class="w-8 text-right text-fg-muted text-[11px]">{{ starPercent(star) }}%</span>
              </div>
              <div v-if="rating.performanceRating || rating.storyRating" class="flex flex-wrap gap-1.5 pt-1.5">
                <span v-if="rating.performanceRating" class="px-2 py-0.5 rounded bg-primary/60 text-[11px] text-fg">
                  Performance: <strong class="text-amber-400">{{ Number(rating.performanceRating).toFixed(1) }} ★</strong>
                </span>
                <span v-if="rating.storyRating" class="px-2 py-0.5 rounded bg-primary/60 text-[11px] text-fg">
                  Story: <strong class="text-amber-400">{{ Number(rating.storyRating).toFixed(1) }} ★</strong>
                </span>
              </div>
            </div>
          </div>

          <div class="flex items-center justify-between gap-2">
            <p class="text-sm font-semibold text-fg">Top Helpful Reviews</p>
            <div class="flex items-center gap-2">
              <button type="button" class="px-2.5 py-1 rounded bg-primary border border-border text-xs text-fg" :disabled="refreshing" @click="refreshRating">
                {{ refreshing ? 'Refreshing...' : 'Refresh' }}
              </button>
              <a
                v-if="rating && rating.audibleUrl"
                :href="rating.audibleUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500/20 border border-amber-400/35 text-xs font-semibold text-amber-200"
              >
                <span>Audible</span>
                <span class="material-symbols text-xs">open_in_new</span>
              </a>
            </div>
          </div>

          <div v-if="loadingReviews" class="py-6 flex items-center justify-center text-xs text-fg-muted">
            Loading Audible reviews...
          </div>
          <div v-else-if="!reviews.length" class="py-4 text-center text-xs text-fg-muted">
            No customer reviews available from Audible for this title.
          </div>
          <div v-else class="space-y-2.5">
            <div v-for="(review, idx) in reviews" :key="idx" class="p-3 rounded-lg bg-primary/40 border border-border">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-xs font-semibold text-fg truncate">{{ review.title || review.author }}</p>
                  <p class="text-[11px] text-fg-muted truncate">{{ review.author }}</p>
                </div>
                <span v-if="review.overallRating" class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/15 text-[11px] font-semibold text-amber-300 shrink-0">
                  <span class="material-symbols fill text-xs text-amber-400 leading-none">star</span>
                  {{ Number(review.overallRating).toFixed(1) }}
                </span>
              </div>
              <p class="mt-2 text-xs text-fg/90 whitespace-pre-line leading-relaxed">{{ review.body }}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
export default {
  props: {
    libraryItem: {
      type: Object,
      required: true
    }
  },
  data() {
    return {
      fetchedRating: null,
      showModal: false,
      reviews: [],
      loadingReviews: false,
      refreshing: false,
      lastFetchedKey: null,
      loadedReviewsItemId: null
    }
  },
  computed: {
    showAudibleRatings() {
      return this.$store.getters['getShowAudibleRatings']
    },
    isBook() {
      return this.libraryItem?.mediaType === 'book'
    },
    asin() {
      return this.libraryItem?.media?.metadata?.asin || null
    },
    rating() {
      return this.fetchedRating || this.libraryItem?.audibleRating || null
    },
    shouldShow() {
      return this.showAudibleRatings && this.isBook && !!this.rating
    },
    formattedAverage() {
      return this.rating?.averageRating ? Number(this.rating.averageRating).toFixed(1) : ''
    },
    formattedCount() {
      const n = Number(this.rating?.numRatings) || 0
      if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`
      if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K`
      return n.toLocaleString()
    }
  },
  watch: {
    'libraryItem.id': {
      immediate: true,
      handler() {
        this.maybeFetchRating()
      }
    }
  },
  methods: {
    starPercent(star) {
      const dist = this.rating?.distribution
      const total = Number(this.rating?.numRatings) || 0
      if (!dist || !total) return 0
      return Math.round(((Number(dist[star]) || 0) / total) * 100)
    },
    async maybeFetchRating() {
      if (!this.showAudibleRatings || !this.isBook || !this.libraryItem?.id || !this.asin) return
      if (this.libraryItem.id.startsWith('local_')) return
      const key = `${this.libraryItem.id}:${this.asin}`
      if (this.lastFetchedKey === key) return

      const existing = this.libraryItem.audibleRating
      const normalizedAsin = this.asin.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
      const ttlMs = 7 * 24 * 60 * 60 * 1000
      if (existing && existing.asin === normalizedAsin && typeof existing.fetchedAt === 'number' && Date.now() - existing.fetchedAt < ttlMs) {
        this.lastFetchedKey = key
        return
      }

      this.lastFetchedKey = key
      try {
        const res = await this.$nativeHttp.get(`/api/items/${this.libraryItem.id}/audible-rating`)
        if (res?.rating) {
          this.fetchedRating = res.rating
        }
      } catch (err) {
        console.warn('[AudibleRatingBadge] Failed to fetch Audible rating', err)
      }
    },
    openModal() {
      this.showModal = true
      this.loadReviews()
    },
    async loadReviews(force = false) {
      if (!this.libraryItem?.id || this.libraryItem.id.startsWith('local_')) return
      if (!force && this.loadedReviewsItemId === this.libraryItem.id && this.reviews.length) return
      this.loadingReviews = true
      try {
        const res = await this.$nativeHttp.get(`/api/items/${this.libraryItem.id}/audible-reviews?limit=10`)
        this.reviews = Array.isArray(res?.reviews) ? res.reviews : []
        this.loadedReviewsItemId = this.libraryItem.id
      } catch (err) {
        console.warn('[AudibleRatingBadge] Failed to load reviews', err)
      } finally {
        this.loadingReviews = false
      }
    },
    async refreshRating() {
      if (!this.libraryItem?.id || this.libraryItem.id.startsWith('local_')) return
      this.refreshing = true
      try {
        const res = await this.$nativeHttp.get(`/api/items/${this.libraryItem.id}/audible-rating?refresh=1`)
        if (res?.rating) {
          this.fetchedRating = res.rating
        }
        await this.loadReviews(true)
      } catch (err) {
        console.warn('[AudibleRatingBadge] Failed to refresh rating', err)
      } finally {
        this.refreshing = false
      }
    }
  }
}
</script>
