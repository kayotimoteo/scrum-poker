import { createFileRoute, Link } from "@tanstack/react-router"
import { useHotkey } from "@tanstack/react-hotkeys"
import { useForm } from "@tanstack/react-form"
import { useEffect, useState } from "react"
import { ActionButton, AppHeader, ConsensusScale, Grid, Icon, InputField, Metric, entryPanel, ParticipantTile, StatusPill } from "../components"
import { cn } from "../lib/utils"
import { ThemeButton } from "../components/theme-button"
import { deckCards, normalizeRoomCode } from "../domain/deck-code"
import { fieldError, focusFirstError } from "../lib/form"
import { usePrefs, type LastRoom } from "../lib/prefs"
import { getResumableRoom } from "../lib/use-room-connection"

export const Route = createFileRoute("/")({ component: Home })

const repository = "https://github.com/kayotimoteo/scrum-poker"

function Home() {
  const navigate = Route.useNavigate()
  const lastRoom = usePrefs((state) => state.lastRoom)
  const [availableRoom, setAvailableRoom] = useState<LastRoom | null>(null)
  const [editingCode, setEditingCode] = useState(false)
  const create = () => void navigate({ to: "/create" })
  const joinWithCode = () => setEditingCode(true)

  useHotkey("N", create)
  useEffect(() => {
    let active = true
    void getResumableRoom().then((room) => { if (active) setAvailableRoom(room) })
    return () => { active = false }
  }, [lastRoom])

  const form = useForm({
    defaultValues: { code: "" },
    onSubmitInvalid: focusFirstError,
    onSubmit: ({ value }) => {
      const canonical = normalizeRoomCode(value.code)
      if (canonical) void navigate({ to: "/s/$code", params: { code: canonical } })
    },
  })

  return (
    <div className="relative isolate min-h-svh [background:radial-gradient(45%_55%_at_74%_42%,var(--accent),transparent_70%),var(--background)]">
      <Grid className="[background-position:-1px_-1px] [mask-image:radial-gradient(70%_70%_at_70%_40%,#000_20%,transparent_75%)]" />
      <AppHeader className="px-[max(24px,calc((100%-1320px)/2))] max-[540px]:px-6 min-[1368px]:ps-[calc((100%-1320px)/2+4px)]" center={<nav className="hidden gap-0.5 pl-6 md:flex" aria-label="About Scrum Poker">
        <ActionButton render={<a href={repository} />} nativeButton={false} tone="ghost" size="sm" label="GitHub" />
      </nav>} actions={<>
        <ThemeButton />
        <ActionButton className="hidden sm:inline-flex" tone="secondary" size="sm" label="Join with a code" onClick={joinWithCode} />
        <ActionButton size="sm" label="Create room" onClick={create} />
      </>} />
      <main className="mx-auto grid min-h-[calc(100svh-64px)] w-[min(calc(100%-48px),1320px)] grid-cols-[minmax(0,600fr)_minmax(0,680fr)] grid-rows-[1fr_auto] items-center gap-x-9 gap-y-12 pt-[60px] pb-14 max-[1100px]:grid-cols-1 max-[1100px]:grid-rows-[auto] min-[1368px]:grid-cols-[minmax(0,600px)_minmax(0,680px)] min-[1368px]:ps-1">
        <section className="flex flex-col gap-7 text-center">
          <span className="inline-flex h-[30px] items-center gap-2.5 self-center rounded-full border border-input bg-card px-3 font-mono text-xs text-muted-foreground">
            <span className="size-[7px] animate-led motion-reduce:animate-none rounded-full bg-success" />Real-time voting · no sign-up
          </span>
          <h1 className="text-[clamp(34px,4.17vw,60px)] leading-[1.06] font-medium tracking-[-0.045em]">Quick estimates.<br /><span className="text-muted-foreground">Decisions in minutes.</span></h1>
          <div className="flex flex-wrap justify-center gap-3">
            <ActionButton size="lg" label="Create a room" icon={<Icon name="plus" />} kbd="N" onClick={create} />
            <ActionButton size="lg" tone="secondary" label="Join with a code" icon={<Icon name="arrow-right" />} onClick={joinWithCode}
              aria-expanded={editingCode} aria-controls={editingCode ? "join-with-code" : undefined} />
          </div>
          {editingCode && <div id="join-with-code" className="grid w-full max-w-96 grid-rows-[1fr] self-center motion-safe:animate-code-open motion-reduce:animate-[fade-in_160ms_ease]"><form noValidate onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }} className="flex min-h-0 flex-wrap items-start gap-2 overflow-clip text-left [overflow-clip-margin:6px] motion-safe:animate-code-content">
            {/* Show code errors on submit and clear them when the user resumes typing. */}
            <form.Field name="code" validators={{
              onSubmit: ({ value }) => normalizeRoomCode(value) ? undefined : "Enter a 6-character room code, such as ABC234.",
            }}>
              {(field) => <InputField className="min-w-40 flex-1" id="room-code" label="Room code" value={field.state.value} placeholder="ABC234"
                autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false}
                error={fieldError(field.state.meta, true)} onBlur={field.handleBlur}
                onValueChange={(value) => field.handleChange(value.toUpperCase())} />}
            </form.Field>
            <ActionButton label="Join" type="submit" className="mt-7 h-11" />
          </form></div>}
          {/* The room lookup finishes after first paint. Reserve space for the link
              so it can fade in without moving the centered hero or the example below. */}
          <div className="flex min-h-5 justify-center">
            {availableRoom && availableRoom.code === lastRoom?.code && (
              <Link className="animate-fade-in text-sm text-primary underline-offset-4 hover:underline" to="/s/$code"
                params={{ code: availableRoom.code }}>Return to room {availableRoom.code}</Link>
            )}
          </div>
        </section>
        <SampleResults />
        <footer className="col-span-full grid w-[min(100%,580px)] gap-[18px] justify-self-center border-t pt-[22px] text-center text-muted-foreground">
          <div className="grid grid-cols-2 justify-self-center text-[13px] *:px-7 max-[540px]:*:px-3 [&>div+div]:border-s">
            <div><strong className={fact}>0</strong>sign-ups or passwords</div>
            <div><strong className={fact}>1 link</strong>for the whole team</div>
          </div>
          <div className="flex flex-wrap justify-center gap-x-[18px] gap-y-2 font-mono text-xs">
            <span>Built with</span><span>TanStack Start</span><span>Bun</span><span>SQLite</span><span>TypeScript</span>
          </div>
        </footer>
      </main>
    </div>
  )
}

const fact = "block text-[22px] leading-[1.35] font-medium tracking-[-0.03em] text-foreground"

function SampleResults() {
  return (
    <section className={cn(entryPanel, "max-[1100px]:max-w-[680px]")} aria-label="Example round results">
      <div className="flex min-h-[52px] flex-wrap items-center gap-3 border-b px-[18px] py-2">
        <span className="text-sm font-semibold tracking-[-0.01em]">Sprint 42 · Checkout</span>
        <StatusPill label="Cards revealed" tone="done" />
        <span className="ml-auto font-mono text-xs text-muted-foreground">AZ3KP9</span>
      </div>
      <div className="grid grid-cols-2 border-b sm:grid-cols-4 [&>div]:px-5 [&>div]:py-[18px] sm:[&>div:not(:last-child)]:border-r">
        <div><Metric label="Top vote" caption="3 of 6 votes" tone="accent" value="5" /></div>
        <div><Metric label="Average" caption="points" value="6.5" /></div>
        <div><Metric label="Median" caption="points" value="5" /></div>
        <div><Metric label="Consensus" caption="voted for 5" value="50%" /></div>
      </div>
      <div className="px-[30px] pt-[26px] pb-3.5">
        <ConsensusScale deck={deckCards(13)} counts={{ 3: 1, 5: 3, 8: 1, 13: 1 }} top={5} />
      </div>
      <div className="grid gap-2.5 px-[18px] pt-2 pb-[18px] sm:grid-cols-3">
        <ParticipantTile name="Ana" initials="AN" state="revealed" value={5} flag="consensus" />
        <ParticipantTile name="Diego" initials="DI" state="revealed" value={13} flag="outlier" />
        <ParticipantTile name="Rafa" initials="RA" state="revealed" value={3} flag="outlier" />
      </div>
    </section>
  )
}
