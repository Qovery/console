import { onlineManager } from '@tanstack/react-query'

export function configureQueryOnlineManager() {
  // Match TanStack Query v5: Chromium can report navigator.onLine as false while the API is reachable.
  onlineManager.setOnline(true)
  onlineManager.setEventListener((setOnline) => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)

    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  })
}
