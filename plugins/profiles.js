const AVATAR_GRADIENTS = [
  ['#e50914', '#b20710'], // Netflix Crimson
  ['#0ea5e9', '#0369a1'], // Ocean Blue
  ['#10b981', '#047857'], // Emerald
  ['#f59e0b', '#b45309'], // Amber Gold
  ['#8b5cf6', '#6d28d9'], // Violet
  ['#ec4899', '#be185d'], // Rose Pink
  ['#14b8a6', '#0f766e'], // Teal
  ['#f97316', '#c2410c'] // Sunset Orange
]

export function getProfileInitials(username) {
  if (!username || typeof username !== 'string') return '?'
  const cleaned = username.trim()
  if (!cleaned) return '?'
  const parts = cleaned.split(/[\s._-]+/).filter(Boolean)
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase()
  }
  return cleaned.slice(0, 2).toUpperCase()
}

export function getProfileAvatarStyle(username) {
  const name = String(username || 'user').toLowerCase()
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0
  }
  const [from, to] = AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length]
  return {
    background: `linear-gradient(135deg, ${from} 0%, ${to} 100%)`
  }
}

export function normalizeServerAddress(address) {
  if (!address || typeof address !== 'string') return ''
  return address.trim().replace(/\/+$/, '').toLowerCase()
}

export function groupConfigsByServer(configs, activeConfig) {
  const list = Array.isArray(configs) ? configs.filter((c) => c && c.id && c.username) : []
  const activeAddr = normalizeServerAddress(activeConfig?.address)
  const activeId = activeConfig?.id || null

  const currentServer = []
  const otherServers = []

  for (const cfg of list) {
    if (activeAddr && normalizeServerAddress(cfg.address) === activeAddr) {
      currentServer.push(cfg)
    } else {
      otherServers.push(cfg)
    }
  }

  // Keep active profile first in currentServer
  currentServer.sort((a, b) => {
    if (a.id === activeId) return -1
    if (b.id === activeId) return 1
    return (a.username || '').localeCompare(b.username || '')
  })

  otherServers.sort((a, b) => {
    const addrCmp = (a.address || '').localeCompare(b.address || '')
    if (addrCmp !== 0) return addrCmp
    return (a.username || '').localeCompare(b.username || '')
  })

  return { currentServer, otherServers }
}

const MOBILE_PROFILE_META_KEY = 'abs_mobile_profile_meta'

export function getMobileProfileMetaMap() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {}
    const raw = window.localStorage.getItem(MOBILE_PROFILE_META_KEY)
    return raw ? JSON.parse(raw) || {} : {}
  } catch {
    return {}
  }
}

export function saveMobileProfileMeta(configId, user) {
  if (!configId || !user) return
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    const map = getMobileProfileMetaMap()
    map[configId] = {
      isKidProfile: Boolean(user.parentalControls?.enabled && user.parentalControls?.isKidProfile),
      requirePinOnSwitch: Boolean(user.requirePinOnSwitch),
      requirePinToSwitchOut: Boolean(user.parentalControls?.enabled && user.parentalControls?.requirePinToSwitchOut)
    }
    window.localStorage.setItem(MOBILE_PROFILE_META_KEY, JSON.stringify(map))
  } catch {}
}
