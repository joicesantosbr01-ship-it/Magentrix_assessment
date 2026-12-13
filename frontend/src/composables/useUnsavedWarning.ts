import { onScopeDispose } from 'vue'

/** Reloading, closing the tab or typing another address would drop typed text: the browser asks first. */
export function useUnsavedWarning(hasUnsaved: () => boolean) {
  function warn(event: BeforeUnloadEvent) {
    if (hasUnsaved()) event.preventDefault()
  }
  window.addEventListener('beforeunload', warn)
  onScopeDispose(() => window.removeEventListener('beforeunload', warn))
}
