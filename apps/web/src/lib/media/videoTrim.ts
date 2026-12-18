/**
 * Physically trims a video file in the browser using HTMLVideoElement.captureStream()
 * + MediaRecorder when trimStart/trimEnd narrow the clip, with automatic fallback to
 * the original File if the browser lacks captureStream/MediaRecorder support.
 */
export async function trimVideoFileClientSide(
  file: File,
  trimStart: number,
  trimEnd: number,
  options?: {
    muted?: boolean
    onProgress?: (percent: number) => void
  }
): Promise<{ file: File; trimmed: boolean }> {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return { file, trimmed: false }
  }

  const targetDuration = trimEnd - trimStart
  if (!Number.isFinite(targetDuration) || targetDuration <= 0.25) {
    return { file, trimmed: false }
  }

  const mimeCandidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ]
  const supportedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m))
  if (!supportedMime) {
    return { file, trimmed: false }
  }

  const objectUrl = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.preload = 'auto'
  video.playsInline = true
  video.muted = !!options?.muted
  video.src = objectUrl

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('Metadata timeout')), 10000)
      video.onloadedmetadata = () => {
        window.clearTimeout(timeout)
        resolve()
      }
      video.onerror = () => {
        window.clearTimeout(timeout)
        reject(new Error('Video load failed'))
      }
    })

    const fullDuration = Number.isFinite(video.duration) ? video.duration : 0
    // Skip re-encode if the user kept virtually the entire clip untouched
    if (trimStart <= 0.15 && (fullDuration <= 0 || trimEnd >= fullDuration - 0.25)) {
      return { file, trimmed: false }
    }

    const captureFn =
      (video as any).captureStream || (video as any).mozCaptureStream
    if (typeof captureFn !== 'function') {
      return { file, trimmed: false }
    }

    // Seek to trimStart before starting MediaRecorder
    video.currentTime = Math.max(0, trimStart)
    await new Promise<void>((resolve) => {
      const onSeeked = () => {
        video.removeEventListener('seeked', onSeeked)
        resolve()
      }
      video.addEventListener('seeked', onSeeked)
      window.setTimeout(resolve, 600)
    })

    const stream: MediaStream = captureFn.call(video)
    if (options?.muted) {
      stream.getAudioTracks().forEach((t) => {
        t.stop()
        stream.removeTrack(t)
      })
    }

    const chunks: BlobPart[] = []
    const recorder = new MediaRecorder(stream, {
      mimeType: supportedMime,
      videoBitsPerSecond: 2_500_000,
    })

    const resultBlob = await new Promise<Blob>((resolve, reject) => {
      let finished = false
      const maxWait = window.setTimeout(() => {
        if (!finished && recorder.state !== 'inactive') {
          recorder.stop()
        }
      }, Math.ceil((targetDuration + 4) * 1000))

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data)
      }
      recorder.onerror = () => {
        window.clearTimeout(maxWait)
        finished = true
        reject(new Error('MediaRecorder error'))
      }
      recorder.onstop = () => {
        window.clearTimeout(maxWait)
        finished = true
        resolve(new Blob(chunks, { type: supportedMime.split(';')[0] }))
      }

      const stopAtEnd = () => {
        if (options?.onProgress) {
          const pct = Math.min(
            100,
            Math.max(0, Math.round(((video.currentTime - trimStart) / targetDuration) * 100))
          )
          options.onProgress(pct)
        }
        if (video.currentTime >= trimEnd || video.ended) {
          video.removeEventListener('timeupdate', stopAtEnd)
          video.pause()
          if (recorder.state !== 'inactive') recorder.stop()
        }
      }

      video.addEventListener('timeupdate', stopAtEnd)
      recorder.start(250)
      video.play().catch((err) => {
        video.removeEventListener('timeupdate', stopAtEnd)
        if (recorder.state !== 'inactive') recorder.stop()
        reject(err)
      })
    })

    if (!resultBlob || resultBlob.size === 0) {
      return { file, trimmed: false }
    }

    const baseType = supportedMime.split(';')[0]
    const ext = baseType.includes('mp4') ? 'mp4' : 'webm'
    const baseName = file.name.replace(/\.[^.]+$/, '')
    const trimmedFile = new File([resultBlob], `${baseName}_trimmed.${ext}`, {
      type: baseType,
    })

    return { file: trimmedFile, trimmed: true }
  } catch {
    return { file, trimmed: false }
  } finally {
    video.pause()
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(objectUrl)
  }
}
