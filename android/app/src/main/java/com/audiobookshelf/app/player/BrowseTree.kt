package com.audiobookshelf.app.player

import android.content.Context
import android.support.v4.media.MediaMetadataCompat
import android.util.Log
import com.audiobookshelf.app.R
import com.audiobookshelf.app.data.*
import com.audiobookshelf.app.device.DeviceManager
import com.audiobookshelf.app.media.getUriToAbsIconDrawable
import com.audiobookshelf.app.media.getUriToDrawable

class BrowseTree(
  val context: Context,
  itemsInProgress: List<ItemInProgress>,
  libraries: List<Library>,
  recentsLoaded: Boolean,
  configuredTabs: List<String>? = DeviceManager.deviceData.deviceSettings?.androidAutoBrowseTabs
) {
  private val mediaIdToChildren = mutableMapOf<String, MutableList<MediaMetadataCompat>>()

  init {
    val rootList = mediaIdToChildren[AUTO_BROWSE_ROOT] ?: mutableListOf()

    val audioLibraries = libraries.filter { it.stats?.numAudioFiles != 0 }
    val bookLibraries = audioLibraries.filter { it.mediaType == "book" }

    val continueListeningMetadata = MediaMetadataCompat.Builder().apply {
      putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, CONTINUE_ROOT)
      putString(MediaMetadataCompat.METADATA_KEY_TITLE, "Continue")
      putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, getUriToDrawable(context, R.drawable.exo_icon_localaudio).toString())
    }.build()

    val recentMetadata = MediaMetadataCompat.Builder().apply {
      putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, RECENTLY_ROOT)
      putString(MediaMetadataCompat.METADATA_KEY_TITLE, "Recent")
      putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, getUriToDrawable(context, R.drawable.md_clock_outline).toString())
    }.build()

    val downloadsMetadata = MediaMetadataCompat.Builder().apply {
      putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, DOWNLOADS_ROOT)
      putString(MediaMetadataCompat.METADATA_KEY_TITLE, "Downloads")
      putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, getUriToDrawable(context, R.drawable.exo_icon_downloaddone).toString())
    }.build()

    val librariesMetadata = MediaMetadataCompat.Builder().apply {
      putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, LIBRARIES_ROOT)
      putString(MediaMetadataCompat.METADATA_KEY_TITLE, "Libraries")
      putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, getUriToDrawable(context, R.drawable.icon_library_folder).toString())
    }.build()

    val profilesMetadata = MediaMetadataCompat.Builder().apply {
      putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, PROFILES_ROOT)
      putString(MediaMetadataCompat.METADATA_KEY_TITLE, "Profiles")
      putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, getUriToDrawable(context, R.drawable.md_account_outline).toString())
    }.build()

    val savedConfigs = DeviceManager.deviceData.serverConnectionConfigs
    val activeConfig = DeviceManager.serverConnectionConfig ?: DeviceManager.deviceData.getLastServerConnectionConfig()
    val hasMultipleProfiles = savedConfigs.size > 1

    // Populate Profiles list (current server profiles first, active profile first)
    if (savedConfigs.isNotEmpty()) {
      val activeAddr = activeConfig?.address?.trimEnd('/')?.lowercase() ?: ""
      val sortedConfigs = savedConfigs.sortedWith(
        compareByDescending<ServerConnectionConfig> { it.id == activeConfig?.id }
          .thenByDescending { it.address.trimEnd('/').lowercase() == activeAddr }
          .thenBy { it.username.lowercase() }
      )
      val profileChildren = mutableListOf<MediaMetadataCompat>()
      sortedConfigs.forEach { cfg ->
        val isActive = cfg.id == activeConfig?.id
        val hostLabel = cfg.address.replace(Regex("^https?://", RegexOption.IGNORE_CASE), "").trimEnd('/')
        val title = if (isActive) "✓ ${cfg.username}" else cfg.username
        val subtitle = if (isActive) "Active profile · $hostLabel" else "Tap to switch · $hostLabel"
        profileChildren += MediaMetadataCompat.Builder().apply {
          putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, "${SWITCH_PROFILE_PREFIX}${cfg.id}")
          putString(MediaMetadataCompat.METADATA_KEY_TITLE, title)
          putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_TITLE, title)
          putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_SUBTITLE, subtitle)
          putString(MediaMetadataCompat.METADATA_KEY_ARTIST, subtitle)
          putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, getUriToDrawable(context, R.drawable.md_account_outline).toString())
        }.build()
      }
      mediaIdToChildren[PROFILES_ROOT] = profileChildren
    }

    // Populate Libraries & Recent children whenever libraries are available
    if (audioLibraries.isNotEmpty()) {
      audioLibraries.forEach { library ->
        Log.d("BrowseTree", "Library $library | ${library.icon}")
        val libraryMediaMetadata = library.getMediaMetadata(context)
        val children = mediaIdToChildren[LIBRARIES_ROOT] ?: mutableListOf()
        children += libraryMediaMetadata
        mediaIdToChildren[LIBRARIES_ROOT] = children

        if (recentsLoaded) {
          val recentlyMediaMetadata = library.getMediaMetadata(context, "recently")
          val childrenRecently = mediaIdToChildren[RECENTLY_ROOT] ?: mutableListOf()
          childrenRecently += recentlyMediaMetadata
          mediaIdToChildren[RECENTLY_ROOT] = childrenRecently
        }
      }
    }

    fun buildLibrarySectionRootTab(
      rootId: String,
      title: String,
      iconUri: String,
      librarySuffix: String
    ): MediaMetadataCompat? {
      if (bookLibraries.isEmpty()) return null
      if (bookLibraries.size == 1) {
        return MediaMetadataCompat.Builder().apply {
          putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, "__LIBRARY__${bookLibraries[0].id}__$librarySuffix")
          putString(MediaMetadataCompat.METADATA_KEY_TITLE, title)
          putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, iconUri)
        }.build()
      }
      val children = mutableListOf<MediaMetadataCompat>()
      bookLibraries.forEach { library ->
        children += MediaMetadataCompat.Builder().apply {
          putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, "__LIBRARY__${library.id}__$librarySuffix")
          putString(MediaMetadataCompat.METADATA_KEY_TITLE, library.name)
          putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, getUriToAbsIconDrawable(context, library.icon).toString())
        }.build()
      }
      mediaIdToChildren[rootId] = children
      return MediaMetadataCompat.Builder().apply {
        putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, rootId)
        putString(MediaMetadataCompat.METADATA_KEY_TITLE, title)
        putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, iconUri)
      }.build()
    }

    val activeTabs = configuredTabs?.takeIf { it.isNotEmpty() } ?: DEFAULT_ANDROID_AUTO_TABS
    val seenTabs = mutableSetOf<String>()

    // If multiple profiles exist and "profiles" isn't a top-level tab, surface a quick switcher entry at the top of Libraries
    if (hasMultipleProfiles && !activeTabs.contains("profiles")) {
      val activeName = activeConfig?.username?.takeIf { it.isNotBlank() } ?: "Current"
      val switchProfileShortcut = MediaMetadataCompat.Builder().apply {
        putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, PROFILES_ROOT)
        putString(MediaMetadataCompat.METADATA_KEY_TITLE, "Switch Profile ($activeName)")
        putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_TITLE, "Switch Profile ($activeName)")
        putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_SUBTITLE, "${savedConfigs.size} profiles available")
        putString(MediaMetadataCompat.METADATA_KEY_ARTIST, "${savedConfigs.size} profiles available")
        putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, getUriToDrawable(context, R.drawable.md_account_outline).toString())
      }.build()
      val libChildren = mediaIdToChildren[LIBRARIES_ROOT] ?: mutableListOf()
      libChildren.add(0, switchProfileShortcut)
      mediaIdToChildren[LIBRARIES_ROOT] = libChildren
    }

    activeTabs.forEach { tabKey ->
      if (!seenTabs.add(tabKey)) return@forEach
      when (tabKey) {
        "continue" -> {
          if (itemsInProgress.isNotEmpty()) {
            rootList += continueListeningMetadata
          }
        }
        "recent" -> {
          if (audioLibraries.isNotEmpty() && recentsLoaded) {
            rootList += recentMetadata
          }
        }
        "libraries" -> {
          if (audioLibraries.isNotEmpty() || hasMultipleProfiles) {
            rootList += librariesMetadata
          }
        }
        "downloads" -> {
          rootList += downloadsMetadata
        }
        "profiles" -> {
          if (savedConfigs.isNotEmpty()) {
            rootList += profilesMetadata
          }
        }
        "series" -> {
          buildLibrarySectionRootTab(
            SERIES_ROOT,
            "Series",
            getUriToAbsIconDrawable(context, "columns").toString(),
            "SERIES_LIST"
          )?.let { rootList += it }
        }
        "authors" -> {
          buildLibrarySectionRootTab(
            AUTHORS_ROOT,
            "Authors",
            getUriToAbsIconDrawable(context, "authors").toString(),
            "AUTHORS"
          )?.let { rootList += it }
        }
        "collections" -> {
          buildLibrarySectionRootTab(
            COLLECTIONS_ROOT,
            "Collections",
            getUriToDrawable(context, R.drawable.md_book_multiple_outline).toString(),
            "COLLECTIONS"
          )?.let { rootList += it }
        }
        "discover" -> {
          buildLibrarySectionRootTab(
            DISCOVER_ROOT,
            "Discover",
            getUriToDrawable(context, R.drawable.md_telescope).toString(),
            "DISCOVERY"
          )?.let { rootList += it }
        }
      }
    }

    // Fallback so Android Auto never renders an empty root (e.g. offline with server-only tabs)
    if (rootList.isEmpty()) {
      rootList += downloadsMetadata
    }

    mediaIdToChildren[AUTO_BROWSE_ROOT] = rootList
  }

  operator fun get(mediaId: String) = mediaIdToChildren[mediaId]
}

val DEFAULT_ANDROID_AUTO_TABS = listOf("continue", "recent", "libraries", "downloads")

const val AUTO_BROWSE_ROOT = "/"
const val CONTINUE_ROOT = "__CONTINUE__"
const val DOWNLOADS_ROOT = "__DOWNLOADS__"
const val LIBRARIES_ROOT = "__LIBRARIES__"
const val RECENTLY_ROOT = "__RECENTLY__"
const val SERIES_ROOT = "__SERIES_ROOT__"
const val AUTHORS_ROOT = "__AUTHORS_ROOT__"
const val COLLECTIONS_ROOT = "__COLLECTIONS_ROOT__"
const val DISCOVER_ROOT = "__DISCOVER_ROOT__"
const val PROFILES_ROOT = "__PROFILES__"
const val SWITCH_PROFILE_PREFIX = "__SWITCH_PROFILE__"
