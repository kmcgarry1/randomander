import { storeToRefs } from 'pinia'
import { useToastStore } from '../stores/toasts'

/** Shared transient feedback; mount ToastRegion once in the active view. */
export function useToast() {
  const store = useToastStore()
  return { ...storeToRefs(store), notify: store.notify, dismiss: store.dismiss }
}
