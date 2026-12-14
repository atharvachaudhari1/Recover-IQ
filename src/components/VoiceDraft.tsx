import { useEffect, useRef, useState } from "react"
import { Check, Mic, Square, Upload } from "lucide-react"
import { errorText } from "@/components/Load"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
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
    <details className="rounded-lg border border-border bg-secondary/35 p-3.5">
      <summary className="cursor-pointer text-sm font-semibold text-navy">
        Draft from local audio
      </summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs text-muted-foreground">
          Use synthetic recordings with the local Faster-Whisper worker. Review
          the transcription before saving the original words.
        </p>

        <div className="space-y-1.5">
          <Label htmlFor="voice-audio-file" className="text-xs">
            Audio file
          </Label>
          <input
            id="voice-audio-file"
            type="file"
            accept="audio/*,video/webm"
            disabled={recording || busy}
            className="block w-full rounded-md border border-input bg-card px-3 py-2 text-xs text-foreground file:mr-3 file:rounded file:border-0 file:bg-secondary file:px-2.5 file:py-1 file:text-xs file:font-medium"
            onChange={(event) => {
              setAudio(event.target.files?.[0])
              setText("")
            }}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {recording ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => recorder.current?.stop()}
            >
              <Square className="mr-1.5 size-3.5" aria-hidden="true" />
              Stop recording
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => void start()}
            >
              <Mic className="mr-1.5 size-3.5" aria-hidden="true" />
              Record demo audio
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            disabled={!audio || busy || recording || !navigator.onLine}
            onClick={() => void transcribe()}
          >
            <Upload className="mr-1.5 size-3.5" aria-hidden="true" />
            {busy ? "Transcribing…" : "Transcribe locally"}
          </Button>
        </div>

        {text && (
          <div className="space-y-2 rounded-md border border-border bg-card p-3">
            <Label htmlFor="voice-review-text" className="text-xs">
              Review transcription
            </Label>
            <Textarea
              id="voice-review-text"
              rows={4}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onApply(text)
                setText("")
              }}
            >
              <Check className="mr-1.5 size-3.5" aria-hidden="true" />
              Use reviewed draft
            </Button>
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        )}
      </div>
    </details>
  )
}
