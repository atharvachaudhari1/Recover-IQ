import { useEffect, useRef, useState } from "react"
import { errorText } from "@/components/Load"
import { workspaceClient } from "@/services/workspace"

export function VoiceDraft({
  caseId,
  language,
  onApply,
}: {
  caseId: string
  language: string
  onApply: (text: string) => void
}) {
  const [audio, setAudio] = useState<Blob>()
  const [text, setText] = useState("")
  const [recording, setRecording] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const recorder = useRef<MediaRecorder>(undefined)
  const mic = useRef<MediaStream>(undefined)
  const timer = useRef<number>(undefined)
  const alive = useRef(false)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      if (recorder.current?.state === "recording") recorder.current.stop()
      mic.current?.getTracks().forEach((track) => track.stop())
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [])
  async function start() {
    setError("")
    setText("")
    setAudio(undefined)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!alive.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      mic.current = stream
      const session = new MediaRecorder(stream)
      const chunks: Blob[] = []
      session.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data)
      }
      session.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        if (timer.current) window.clearTimeout(timer.current)
        if (!alive.current) return
        setRecording(false)
        setAudio(new Blob(chunks, { type: session.mimeType }))
      }
      recorder.current = session
      session.start()
      timer.current = window.setTimeout(() => {
        if (session.state === "recording") session.stop()
      }, 59000)
      setRecording(true)
    } catch (e) {
      mic.current?.getTracks().forEach((track) => track.stop())
      setError(errorText(e))
    }
  }
  async function transcribe() {
    if (!audio) return
    setError("")
    setBusy(true)
    try {
      const config = await workspaceClient().auth.getSession()
      if (config.error || !config.data.session)
        throw Error("Sign in to transcribe.")
      const params = new URLSearchParams({
        case: caseId,
        language: language === "other" ? "auto" : language,
      })
      const response = await fetch(
        "http://127.0.0.1:47732/transcribe?" + params,
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + config.data.session.access_token,
            "Content-Type": audio.type || "audio/wav",
          },
          body: audio,
          signal: AbortSignal.timeout(125000),
        },
      )
      const result = await response.json()
      if (!response.ok)
        throw Error(result.error ?? "Local transcription is unavailable.")
      if (typeof result.text !== "string" || !result.text.trim())
        throw Error("No words were recognized. Type or try another recording.")
      setText(result.text.slice(0, 2000))
      setAudio(undefined)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <details>
      <summary>Draft from local audio</summary>
      <p>
        Use synthetic recordings. Review the transcription before saving the
        original words.
      </p>
      <label>
        Audio file
        <input
          type="file"
          accept="audio/*,video/webm"
          disabled={recording || busy}
          onChange={(event) => {
            setAudio(event.target.files?.[0])
            setText("")
          }}
        />
      </label>
      {recording ? (
        <button type="button" onClick={() => recorder.current?.stop()}>
          Stop recording
        </button>
      ) : (
        <button type="button" disabled={busy} onClick={() => void start()}>
          Record demo audio
        </button>
      )}{" "}
      <button
        type="button"
        disabled={!audio || busy || recording || !navigator.onLine}
        onClick={() => void transcribe()}
      >
        Transcribe locally
      </button>
      {text && (
        <>
          <label>
            Review transcription
            <textarea
              rows={4}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </label>
          <button
            type="button"
            onClick={() => {
              onApply(text)
              setText("")
            }}
          >
            Use reviewed draft
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  )
}
