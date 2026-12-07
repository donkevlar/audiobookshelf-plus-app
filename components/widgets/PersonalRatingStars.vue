<template>
  <div class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/5 border border-border mt-1">
    <span class="text-[11px] text-fg-muted mr-0.5">My Rating</span>
    <button
      v-for="star in 5"
      :key="star"
      type="button"
      :disabled="saving"
      :aria-label="`Rate ${star} ${star === 1 ? 'star' : 'stars'}`"
      class="p-0.5 active:scale-110 transition-transform disabled:opacity-50"
      @click="selectStar(star)"
    >
      <span
        class="material-symbols text-lg leading-none block"
        :class="star <= currentRating ? 'fill text-emerald-400' : 'text-fg-muted/40'"
      >star</span>
    </button>
    <button
      v-if="currentRating"
      type="button"
      :disabled="saving"
      aria-label="Clear rating"
      class="ml-0.5 text-fg-muted flex items-center"
      @click="selectStar(null)"
    >
      <span class="material-symbols text-sm leading-none">close</span>
    </button>
  </div>
</template>

<script>
export default {
  props: {
    libraryItemId: {
      type: String,
      required: true
    }
  },
  data() {
    return {
      saving: false
    }
  },
  computed: {
    currentRating() {
      const ratings = this.$store.state.user?.user?.bookRatings || {}
      const val = Number(ratings[this.libraryItemId])
      return Number.isInteger(val) && val >= 1 && val <= 5 ? val : 0
    }
  },
  methods: {
    async selectStar(star) {
      if (this.saving || !this.libraryItemId || this.libraryItemId.startsWith('local_')) return
      const nextRating = star === null || star === this.currentRating ? null : star
      const previousRating = this.currentRating || null

      this.$store.commit('user/setBookRating', { libraryItemId: this.libraryItemId, rating: nextRating })
      this.saving = true
      try {
        const res = await this.$nativeHttp.patch(`/api/me/item/${this.libraryItemId}/rating`, { rating: nextRating })
        if (res && Object.prototype.hasOwnProperty.call(res, 'serverRating')) {
          this.$emit('server-rating-updated', res.serverRating)
        }
      } catch (err) {
        console.error('[PersonalRatingStars] Failed to save rating', err)
        this.$store.commit('user/setBookRating', { libraryItemId: this.libraryItemId, rating: previousRating })
        this.$toast.error('Failed to save rating')
      } finally {
        this.saving = false
      }
    }
  }
}
</script>
