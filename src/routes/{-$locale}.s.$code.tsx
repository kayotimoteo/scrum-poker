import { parseLocaleParams } from "../i18n/locale"
import * as m from "../paraglide/messages.js"
import { useTranslate } from "../i18n/messages"
import { createFileRoute, Link, redirect } from "@tanstack/react-router"
import { useForm, useStore } from "@tanstack/react-form"
import { useEffect, useState, type ReactNode } from "react"
import { ActionButton, AppHeader, notify, Grid, Icon, InputField, entryWidth, MemberRow, entryPanel, fieldPair, RadioGroup, RoleOption, RoomCodeField, eyebrow, StatusPill, helperText, entryTitle } from "../components"
import { cn } from "../lib/utils"
import { HeaderControls } from "../components/header-controls"
import { normalizeRoomCode } from "../domain/deck-code"
import type { Role } from "../domain/room"
import { tryCopyInvite } from "../lib/join"
import { fieldError, focusFirstError, requiredText } from "../lib/form"
import { checkInvite } from "../lib/room-functions"
import { usePrefs } from "../lib/prefs"
import { useRoom, useRoomConnection } from "../lib/use-room-connection"
import { ActiveRoom } from "../room/active-room"
import { participantStatus, getInitials } from "../room/room-model"

export const Route = createFileRoute("/{-$locale}/s/$code")({
  params: { parse: (params) => parseLocaleParams(params) },
  loader: ({ params, location }) => {
    const code = normalizeRoomCode(params.code)
    if (!code) return null
    if (params.code !== code) throw redirect({ to: "/{-$locale}/s/$code", params: { locale: params.locale, code }, search: location.search, replace: true })
    return checkInvite({ data: code })
  },
  component: Room,
  pendingComponent: PendingRoom,
  errorComponent: LoadError,
})

function LoadError() {
  const t = useTranslate()
  return <><AppHeader homeHref="/" actions={<HeaderControls />} /><RoomError message={t(m.room_load_failed)} /></>
}

const pileCard = "h-[58px] w-11 rounded-[9px] border border-input bg-secondary"

type InviteLookup = Awaited<ReturnType<typeof checkInvite>>
type Invite = Exclude<InviteLookup, "room-expired" | null>

function Room() {
  const t = useTranslate()
  const { code } = Route.useParams()
  const invite = Route.useLoaderData()
  const valid = normalizeRoomCode(code)
  return valid ? <RoomConnection key={valid} code={valid} invite={invite} /> :
    <RoomEntry><RoomError message={t(m.room_code_invalid)} /></RoomEntry>
}

function RoomConnection({ code, invite }: { code: string; invite: InviteLookup }) {
  const t = useTranslate()
  useRoomConnection(code, invite === "room-expired")
  const { entry, roomLost, roomExpired, status, snapshot, joinAs } = useRoom((state) => state)
  const deviceId = usePrefs((state) => state.deviceId)
  if (roomExpired || invite === "room-expired") return <RoomEntry><ExpiredRoom /></RoomEntry>
  if (roomLost || (entry === "form" && !invite)) {
    return <RoomEntry><RoomError message={t(m.room_missing_help)} /></RoomEntry>
  }
  if (entry === "form" && invite) {
    return <RoomEntry><InviteForm code={code} initial={invite} joinAs={joinAs} /></RoomEntry>
  }
  const participant = snapshot?.participants.find((p) => p.deviceId === deviceId)
  if (snapshot?.code === code && participant) {
    return <ActiveRoom snapshot={snapshot} self={participant} />
  }
  if (snapshot?.code === code && status === "connected") {
    return <RoomEntry><RoomError message={t(m.you_left)} /></RoomEntry>
  }
  return <PendingRoom name={typeof invite === "object" ? invite?.name : undefined} reconnecting={status === "reconnecting"} />
}

function RoomEntry({ children }: { children: ReactNode }) {
  return <div className="relative isolate min-h-svh [background:radial-gradient(40%_40%_at_50%_55%,var(--accent),transparent_70%),var(--background)]">
    <Grid className="[mask-image:radial-gradient(60%_60%_at_50%_50%,#000_10%,transparent_75%)]" />
    <AppHeader homeHref="/" actions={<HeaderControls />} />{children}
  </div>
}

function PendingRoom({ name, reconnecting = false }: { name?: string; reconnecting?: boolean }) {
  const t = useTranslate()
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
            <h1 className={cn(entryTitle, "text-[clamp(22px,5vw,27px)] leading-[1.1]")}><span role="status">{reconnecting ? t(m.room_reconnecting) : t(m.joining)}</span></h1>
            {(name || validCode) && <p className={cn(helperText, "mt-2")}>{name || (validCode && t(m.room_label, { code: validCode }))}</p>}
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
  const t = useTranslate()
  const { locale } = Route.useParams()
  return <main className={entryWidth}>
    <h1 className={entryTitle}>{t(m.room_unavailable)}</h1>
    <p className={cn(helperText, "mt-2")} role="alert">{message}</p>
    <Link to="/{-$locale}" params={{ locale }} className="mt-6 inline-block text-primary underline underline-offset-4">{t(m.back_home)}</Link>
  </main>
}

function ExpiredRoom() {
  const t = useTranslate()
  return <RoomError message={t(m.room_expired)} />
}

function InviteForm({ code, initial, joinAs }: {
  code: string
  initial: Invite
  joinAs: (identity: { name: string; role: Role }) => void
}) {
  const t = useTranslate()
  const { locale } = Route.useParams()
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
  if (!invite) return <RoomError message={t(m.room_missing)} />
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
          <span className={eyebrow}>{t(m.invitation)}</span>
          <h1 className={cn(entryTitle, "text-[32px] leading-[1.1] tracking-[-0.035em]")}>{t(m.estimate_team)}</h1>
          <div className="mt-1"><RoomCodeField code={code} onCopy={async () => {
            const ok = await tryCopyInvite(code)
            if (ok) notify("success", t(m.link_copied), t(m.paste_link))
            else notify("error", t(m.copy_failed), t(m.copy_address))
            return ok
          }} /></div>
        </div>
        <div className={cn(fieldPair, "gap-3.5")}>
          <InputField label={t(m.room_name)} value={invite.name} readOnly />
          <form.Field name="name" validators={{ onChange: requiredText }}>
            {(field) => <InputField label={t(m.your_name)} required autoFocus autoComplete="nickname" value={field.state.value}
              error={fieldError(field.state.meta, triedSubmit, t(m.require_join_name))} onBlur={field.handleBlur} onValueChange={field.handleChange} />}
          </form.Field>
        </div>
        <div className="flex flex-col gap-2.5">
          <span id="invite-role" className="text-[13px] leading-4 font-medium">{t(m.participation_question)}</span>
          <form.Field name="role">
            {(field) => (
              <RadioGroup aria-labelledby="invite-role" value={field.state.value} onValueChange={field.handleChange} className={cn(fieldPair, "gap-3")}>
                <RoleOption role="Voter" description={t(m.invite_voter)} icon={<Icon name="users" />} />
                <RoleOption role="Spectator" description={t(m.invite_spectator)} />
              </RadioGroup>
            )}
          </form.Field>
        </div>
        <ActionButton className="mt-1 w-full" size="lg" type="submit" icon={<Icon name="arrow-right" />} kbd="↵" label={t(m.join_room)} />
        <p className={cn(helperText, "text-center")}>{t(m.other_room)} <Link to="/{-$locale}/create" params={{ locale }} className="text-foreground underline underline-offset-[3px]">{t(m.other_create)}</Link></p>
      </form>
      <aside className="flex flex-col gap-[18px] border-s bg-secondary px-8 py-9 max-[800px]:border-s-0 max-[800px]:border-t max-[540px]:p-6">
        <div className="flex items-center justify-between">
          <h2 className={eyebrow}>{t(m.in_room_now)}</h2>
          <StatusPill label={t(m.live)} />
        </div>
        <div>
          {present.map((p) => <MemberRow key={p.key} name={p.name}
            initials={getInitials(p.name)} status={participantStatus(p)} />)}
          {!present.length && <p className={helperText}>{t(m.nobody_connected)}</p>}
        </div>
        <div className="mt-auto flex flex-col gap-3 rounded-xl border bg-card p-4">
          <strong className="text-[13px] font-semibold">{invite.revealed ? t(m.revealed) : t(m.round_in_progress)}</strong>
          <p className={helperText}>
            {invite.revealed
              ? t(m.vote_next_round)
              : <>{voters.length > 0 && t(m.voted_count, { count: votedCount, total: voters.length }) + ". "}{t(m.still_vote)}</>}
          </p>
        </div>
      </aside>
    </main>
  )
}
