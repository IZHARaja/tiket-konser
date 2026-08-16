function withAudioContext(callback) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return

    const context = new AudioCtx()
    if (context.state === 'suspended') {
      context.resume().catch(() => {})
    }

    callback(context)
    window.setTimeout(() => {
      try {
        context.close().catch(() => {})
      } catch {}
    }, 600)
  } catch (err) {
    console.warn('Audio context unavailable:', err)
  }
}

function playTone(context, { frequency, start = 0, duration = 0.12, type = 'sine', gain = 0.08 }) {
  try {
    const oscillator = context.createOscillator()
    const volume = context.createGain()

    oscillator.type = type
    oscillator.frequency.value = frequency
    volume.gain.setValueAtTime(gain, context.currentTime + start)
    volume.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + start + duration)

    oscillator.connect(volume)
    volume.connect(context.destination)
    oscillator.start(context.currentTime + start)
    oscillator.stop(context.currentTime + start + duration)
  } catch (err) {
    console.warn('Tone play error:', err)
  }
}

export function playScanCue(status) {
  try {
    withAudioContext((context) => {
      if (status === 'VALID') {
        playTone(context, { frequency: 880, duration: 0.08, type: 'triangle', gain: 0.08 })
        playTone(context, { frequency: 1174, start: 0.09, duration: 0.12, type: 'triangle', gain: 0.08 })
        return
      }

      if (status === 'ALREADY_USED') {
        playTone(context, { frequency: 320, duration: 0.14, type: 'sawtooth', gain: 0.09 })
        playTone(context, { frequency: 240, start: 0.16, duration: 0.18, type: 'sawtooth', gain: 0.09 })
        return
      }

      playTone(context, { frequency: 180, duration: 0.25, type: 'square', gain: 0.07 })
    })
  } catch (err) {
    console.warn('playScanCue error:', err)
  }
}