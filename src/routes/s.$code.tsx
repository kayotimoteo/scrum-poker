import { createFileRoute, Link, redirect } from "@tanstack/react-router"
import { useForm, useStore } from "@tanstack/react-form"
import { useEffect, useState, type ReactNode } from "react"
import { ActionButton, AppHeader, notify, Grid, Icon, InputField, entryWidth, MemberRow, entryPanel, fieldPair, RadioGroup, RoleOption, RoomCodeField, eyebrow, StatusPill, helperText, entryTitle } from "../components"
import { cn } from "../lib/utils"
import { ThemeButton } from "../components/theme-button"
import { normalizeRoomCode } from "../domain/deck-code"
import type { Role } from "../domain/room"
import { tryCopyInvite } from "../lib/join"
import { fieldError, focusFirstError, requiredText } from "../lib/form"
import { checkInvite } from "../lib/room-functions"
import { usePrefs } from "../lib/prefs"
import { useRoom, useRoomConnection } from "../lib/use-room-connection"
import { ActiveRoom } from "../room/active-room"
import { participantStatus, getInitials } from "../room/room-model"

export const Route = createFileRoute("/s/$code")({
  loader: ({ params }) => {
    const code = normalizeRoomCode(params.code)
    if (!code) return null
    if (params.code !== code) throw redirect({ to: "/s/$code", params: { code }, replace: true })
    return checkInvite({ data: code })
  },
  component: Room,
  pendingComponent: PendingRoom,
  errorComponent: () => <><AppHeader homeHref="/" actions={<ThemeButton />} /><RoomError message="Couldn't load the room. Check your connection and try again." /></>,
})

const pileCard = "h-[58px] w-11 rounded-[9px] border border-input bg-secondary"

type InviteLookup = Awaited<ReturnType<typeof checkInvite>>
type Invite = Exclude<InviteLookup, "room-expired" | null>

function Room() {
  const { code } = Route.useParams()
  const invite = Route.useLoaderData()
  const valid = normalizeRoomCode(code)
  return valid ? <RoomConnection key={valid} code={valid} invite={invite} /> :
    <RoomEntry><RoomError message="The room code must contain 6 valid characters. Check the link and try again." /></RoomEntry>
}

function RoomConnection({ code, invite }: { code: string; invite: InviteLookup }) {
  useRoomConnection(code, invite === "room-expired")
  const { entry, roomLost, roomExpired, status, snapshot, joinAs } = useRoom((state) => state)
  const deviceId = usePrefs((state) => state.deviceId)
  if (roomExpired || invite === "room-expired") return <RoomEntry><ExpiredRoom /></RoomEntry>
  if (roomLost || (entry === "form" && !invite)) {
    return <RoomEntry><RoomError message="This room doesn't exist or has expired. Check the code or create a new room." /></RoomEntry>
  }
  if (entry === "form" && invite) {
    return <RoomEntry><InviteForm code={code} initial={invite} joinAs={joinAs} /></RoomEntry>
  }
  const participant = snapshot?.participants.find((p) => p.deviceId === deviceId)
  if (snapshot?.code === code && participant) {
    return <ActiveRoom snapshot={snapshot} self={participant} />
  }
  if (snapshot?.code === code && status === "connected") {
    return <RoomEntry><RoomError message="You left the room." /></RoomEntry>
  }
  return <PendingRoom name={typeof invite === "object" ? invite?.name : undefined} reconnecting={status === "reconnecting"} />
}

function RoomEntry({ children }: { children: ReactNode }) {
  return <div className="relative isolate min-h-svh [background:radial-gradient(40%_40%_at_50%_55%,var(--accent),transparent_70%),var(--background)]">
    <Grid className="[mask-image:radial-gradient(60%_60%_at_50%_50%,#000_10%,transparent_75%)]" />
    <AppHeader homeHref="/" actions={<ThemeButton />} />{children}
  </div>
}

function PendingRoom({ name, reconnecting = false }: { name?: string; reconnecting?: boolean }) {
  const { code } = Route.useParams()
  const validCode = normalizeRoomCode(code)
  return (
    <RoomEntry>
      <main className="grid min-h-[calc(100svh-64px)] place-items-center px-4 py-6">
        <div className={cn(entryPanel, "grid w-[min(100%,392px)] justify-items-center gap-6 px-5 py-[clamp(28px,6vw,44px)] text-center motion-safe:animate-connecting-in motion-reduce:animate-[fade-in_200ms_ease_220ms_both]")}>
          <div className="relative isolate grid h-[66px] w-[78px] place-items-center" aria-hidden="true">
            <span className={cn(pileCard, "absolute -z-10 -translate-x-[13px] -rotate-12")} />
            <span className={cn(pileCard, "absolute -z-10 translate-x-[13px] rotate-12")} />
            <span className={cn(pileCard, "grid place-items-center border-primary bg-primary text-[22px] text-primary-foreground")}><Icon name="spade" /></span>
          </div>
          <div className="max-w-full min-w-0 wrap-anywhere">
            <h1 className={cn(entryTitle, "text-[clamp(22px,5vw,27px)] leading-[1.1]")}><span role="status">{reconnecting ? "Reconnecting to room…" : "Joining room…"}</span></h1>
            {(name || validCode) && <p className={cn(helperText, "mt-2")}>{name || `Room ${validCode}`}</p>}
          </div>
          <div className="grid h-[3px] w-28 place-items-center overflow-hidden rounded-full bg-border" aria-hidden="true">
            <span className="h-full w-8 rounded-full bg-primary motion-safe:animate-connecting-sweep" />
          </div>
        </div>
      </main>
    </RoomEntry>
  )
}

function RoomError({ message }: { message: string }) {
  return <main className={entryWidth}>
    <h1 className={entryTitle}>Room unavailable</h1>
    <p className={cn(helperText, "mt-2")} role="alert">{message}</p>
    <Link to="/" className="mt-6 inline-block text-primary underline underline-offset-4">Back to home</Link>
  </main>
}

function ExpiredRoom() {
  return <RoomError message="This room has expired." />
}

function InviteForm({ code, initial, joinAs }: {
  code: string
  initial: Invite
  joinAs: (identity: { name: string; role: Role }) => void
}) {
  const [invite, setInvite] = useState<InviteLookup>(initial)
  const savedRole = usePrefs((state) => state.role)
  const form = useForm({
    defaultValues: { name: "", role: savedRole },
    onSubmitInvalid: focusFirstError,
    onSubmit: ({ value }) => joinAs({ name: value.name.trim(), role: value.role }),
  })
  const triedSubmit = useStore(form.store, (state) => state.submissionAttempts > 0)
  useEffect(() => {
    let active = true
    const timer = setInterval(() => {
      void checkInvite({ data: code }).then((current) => {
        if (active) setInvite(current)
      }).catch(() => {})
    }, 5_000)
    return () => { active = false; clearInterval(timer) }
  }, [code])


  if (invite === "room-expired") return <ExpiredRoom />
  if (!invite) return <RoomError message="This room doesn't exist or has expired." />
  const present = invite.participants.filter((p) => !p.disconnected)
  const voters = present.filter((p) => p.role === "Voter")
  const votedCount = voters.filter((p) => p.voted).length
  return (
    <main className={cn(entryPanel, "mx-auto mt-28 mb-14 grid min-h-[540px] w-[min(calc(100%-48px),980px)] grid-cols-[minmax(0,1fr)_380px] max-[800px]:mt-12 max-[800px]:grid-cols-1")}>
      <form className="flex flex-col gap-[22px] px-10 py-9 max-[540px]:p-6 [&_label]:leading-4" noValidate onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}>
        <div className="flex flex-col gap-2.5">
          <span className={eyebrow}>Room invitation</span>
          <h1 className={cn(entryTitle, "text-[32px] leading-[1.1] tracking-[-0.035em]")}>Estimate with your team.</h1>
          <div className="mt-1"><RoomCodeField code={code} onCopy={async () => {
            const ok = await tryCopyInvite(code)
            if (ok) notify("success", "Link copied", "Paste it in your team's chat.")
            else notify("error", "Couldn't copy the link", "Copy the address of this page.")
            return ok
          }} /></div>
        </div>
        <div className={cn(fieldPair, "gap-3.5")}>
          <InputField label="Room name" value={invite.name} readOnly />
          <form.Field name="name" validators={{ onChange: requiredText("Enter your name to join.") }}>
            {(field) => <InputField label="Your name" required autoFocus autoComplete="nickname" value={field.state.value}
              error={fieldError(field.state.meta, triedSubmit)} onBlur={field.handleBlur} onValueChange={field.handleChange} />}
          </form.Field>
        </div>
        <div className="flex flex-col gap-2.5">
          <span id="invite-role" className="text-[13px] leading-4 font-medium">How would you like to participate?</span>
          <form.Field name="role">
            {(field) => (
              <RadioGroup aria-labelledby="invite-role" value={field.state.value} onValueChange={field.handleChange} className={cn(fieldPair, "gap-3")}>
                <RoleOption role="Voter" description="Vote on estimates. Your vote stays hidden until the reveal." icon={<Icon name="users" />} />
                <RoleOption role="Spectator" description="Follow the round and take part without voting." />
              </RadioGroup>
            )}
          </form.Field>
        </div>
        <ActionButton className="mt-1 w-full" size="lg" type="submit" icon={<Icon name="arrow-right" />} kbd="↵" label="Join room" />
        <p className={cn(helperText, "text-center")}>Looking for another room? <Link to="/create" className="text-foreground underline underline-offset-[3px]">Create a new room</Link></p>
      </form>
      <aside className="flex flex-col gap-[18px] border-s bg-secondary px-8 py-9 max-[800px]:border-s-0 max-[800px]:border-t max-[540px]:p-6">
        <div className="flex items-center justify-between">
          <h2 className={eyebrow}>In the room now</h2>
          <StatusPill label="Live" />
        </div>
        <div>
          {present.map((p) => <MemberRow key={p.key} name={p.name}
            initials={getInitials(p.name)} status={participantStatus(p)} />)}
          {!present.length && <p className={helperText}>Nobody is connected right now.</p>}
        </div>
        <div className="mt-auto flex flex-col gap-3 rounded-xl border bg-card p-4">
          <strong className="text-[13px] font-semibold">{invite.revealed ? "Cards revealed" : "Round in progress"}</strong>
          <p className={helperText}>
            {invite.revealed
              ? "You can vote in the next round."
              : <>{voters.length > 0 && `${votedCount} of ${voters.length} voted. `}You can still vote in this round.</>}
          </p>
        </div>
      </aside>
    </main>
  )
}
