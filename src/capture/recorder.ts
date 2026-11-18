// Microphone recording with a live level meter. Picks a format the browser supports
// (webm on Android/desktop Chrome, mp4 on iPhone); Venice accepts both.
const TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']

export type Recording = { blob: Blob; ext: string }

export async function startRecording() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t))
  const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  rec.start()

  const ctx = new AudioContext()
  // Chrome can start the meter paused; resume so the bars follow the voice.
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 64
  ctx.createMediaStreamSource(stream).connect(analyser)
  const bins = new Uint8Array(analyser.frequencyBinCount)

  /** 0..1 levels for `n` bars, from the voice range of the spectrum. */
  const levels = (n: number) => {
    analyser.getByteFrequencyData(bins)
    return Array.from({ length: n }, (_, i) => bins[1 + i * 2] / 255)
  }

  const release = () => {
    stream.getTracks().forEach((t) => t.stop())
    ctx.close()
  }

  const stop = () =>
    new Promise<Recording>((resolve) => {
      rec.onstop = () => {
        release()
        const type = rec.mimeType || mimeType || 'audio/webm'
        resolve({ blob: new Blob(chunks, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm' })
      }
      rec.stop()
    })

  const cancel = () => {
    if (rec.state === 'inactive') return
    rec.onstop = release
    rec.stop()
  }

  return {
    levels,
    stop,
    cancel,
    pause: () => rec.state === 'recording' && rec.pause(),
    resume: () => rec.state === 'paused' && rec.resume(),
    get stopped() {
      return rec.state === 'inactive'
    },
  }
}
