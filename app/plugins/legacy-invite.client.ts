import { isLegacyInvite } from '../../shared/utils/invitation'

export default defineNuxtPlugin(() => {
  if (location.pathname === '/' && isLegacyInvite(location.hash)) {
    history.replaceState(history.state, '', location.pathname)
    location.replace('/auth/invite')
  }
})
