/** Every YouTube page selector lives here. When YouTube changes its page, fix this file. */

export const findVideo = () =>
  document.querySelector<HTMLVideoElement>('#movie_player video.html5-main-video') ??
  document.querySelector<HTMLVideoElement>('#movie_player video')

export const findPlayer = () => document.querySelector<HTMLElement>('#movie_player')

export const isAdShowing = () => findPlayer()?.classList.contains('ad-showing') ?? false

export const currentVideoId = () =>
  location.pathname === '/watch' ? new URLSearchParams(location.search).get('v') : null

export const videoTitle = () =>
  document.querySelector('h1.ytd-watch-metadata yt-formatted-string')?.textContent?.trim() ||
  document.title.replace(/ - YouTube$/, '')

/** YouTube fires this after it shows a new page without a full reload. */
export const NAVIGATE_EVENT = 'yt-navigate-finish'
