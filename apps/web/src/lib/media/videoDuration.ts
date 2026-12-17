/**
 * Reliably probes the duration (in seconds) of a browser video blob/object URL,
 * including FFmpeg/MediaRecorder WebM files that report `Infinity` until seeked.
 */
export function probeVideoDurationSeconds(objectUrl: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = document.createElement('video')
    probe.preload = 'metadata'
    probe.muted = true

    let settled = false
    const finish = (dur: number) => {
      if (settled) return
      settled = true
      probe.removeAttribute('src')
      probe.load()
      resolve(dur)
    }

    const timeout = window.setTimeout(() => {
      if (!settled) {
        settled = true
        reject(new Error('Timed out reading video metadata'))
      }
    }, 8000)

    probe.onerror = () => {
      window.clearTimeout(timeout)
      if (!settled) {
        settled = true
        reject(new Error('Could not read video file'))
      }
    }

    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        window.clearTimeout(timeout)
        finish(probe.duration)
        return
      }
      // Streamed WebM workaround: seeking past EOF forces Chromium to compute real duration
      probe.ontimeupdate = () => {
        probe.ontimeupdate = null
        window.clearTimeout(timeout)
        finish(Number.isFinite(probe.duration) ? probe.duration : 0)
      }
      try {
        probe.currentTime = 1e101
      } catch {
        window.clearTimeout(timeout)
        finish(0)
      }
    }

    probe.src = objectUrl
  })
}
