import { parseLocaleParams } from "../i18n/locale"
import * as m from "../paraglide/messages.js"
import { useLocale, useTranslate } from "../i18n/messages"
import { createFileRoute, Link } from "@tanstack/react-router"
import { useHotkey } from "@tanstack/react-hotkeys"
import { useForm } from "@tanstack/react-form"
import { useEffect, useState } from "react"
import { ActionButton, AppHeader, ConsensusScale, Grid, Icon, InputField, Metric, entryPanel, ParticipantTile, StatusPill } from "../components"
import { cn } from "../lib/utils"
import { HeaderControls } from "../components/header-controls"
import { deckCards, normalizeRoomCode } from "../domain/deck-code"
import { fieldError, focusFirstError } from "../lib/form"
import { usePrefs, type LastRoom } from "../lib/prefs"
import { getResumableRoom } from "../lib/use-room-connection"

export const Route = createFileRoute("/{-$locale}/")({ params: { parse: parseLocaleParams }, component: Home })

const repository = "https://github.com/kayotimoteo/scrum-poker"

function Home() {
  const t = useTranslate()
  const navigate = Route.useNavigate()
  const { locale } = Route.useParams()
  const lastRoom = usePrefs((state) => state.lastRoom)
  const [availableRoom, setAvailableRoom] = useState<LastRoom | null>(null)
  const [editingCode, setEditingCode] = useState(false)
  const create = () => void navigate({ to: "/{-$locale}/create", params: { locale } })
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
      if (canonical) void navigate({ to: "/{-$locale}/s/$code", params: { locale, code: canonical } })
    },
  })

  return (
    <div className="relative isolate min-h-svh [background:radial-gradient(45%_55%_at_74%_42%,var(--accent),transparent_70%),var(--background)]">
      <Grid className="[background-position:-1px_-1px] [mask-image:radial-gradient(70%_70%_at_70%_40%,#000_20%,transparent_75%)]" />
      <AppHeader className="px-[max(24px,calc((100%-1320px)/2))] max-[540px]:px-6 min-[1368px]:ps-[calc((100%-1320px)/2+4px)]" center={<nav className="hidden gap-0.5 pl-6 md:flex" aria-label={t(m.about)}>
        <ActionButton render={<a href={repository} />} nativeButton={false} tone="ghost" size="sm" label={t(m.github)} />
      </nav>} actions={<>
        <HeaderControls />
        <ActionButton className="hidden sm:inline-flex" tone="secondary" size="sm" label={t(m.join_code)} onClick={joinWithCode} />
        <ActionButton className="max-[380px]:hidden" size="sm" label={t(m.create_room)} onClick={create} />
      </>} />
      <main className="mx-auto grid min-h-[calc(100svh-64px)] w-[min(calc(100%-48px),1320px)] grid-cols-[minmax(0,600fr)_minmax(0,680fr)] grid-rows-[1fr_auto] items-center gap-x-9 gap-y-12 pt-[60px] pb-14 max-[1100px]:grid-cols-1 max-[1100px]:grid-rows-[auto] min-[1368px]:grid-cols-[minmax(0,600px)_minmax(0,680px)] min-[1368px]:ps-1">
        <section className="flex flex-col gap-7 text-center">
          <span className="inline-flex h-[30px] items-center gap-2.5 self-center rounded-full border border-input bg-card px-3 font-mono text-xs text-muted-foreground">
            <span className="size-[7px] animate-led motion-reduce:animate-none rounded-full bg-success" />{t(m.real_time)}
          </span>
          <h1 className="text-[clamp(34px,4.17vw,60px)] leading-[1.06] font-medium tracking-[-0.045em]">{t(m.quick_estimates)}<br /><span className="text-muted-foreground">{t(m.decisions)}</span></h1>
          <div className="flex flex-wrap justify-center gap-3">
            <ActionButton size="lg" label={t(m.create_new_room)} icon={<Icon name="plus" />} kbd="N" onClick={create} />
            <ActionButton size="lg" tone="secondary" label={t(m.join_code)} icon={<Icon name="arrow-right" />} onClick={joinWithCode}
              aria-expanded={editingCode} aria-controls={editingCode ? "join-with-code" : undefined} />
          </div>
          {editingCode && <div id="join-with-code" className="grid w-full max-w-96 grid-rows-[1fr] self-center motion-safe:animate-code-open motion-reduce:animate-[fade-in_160ms_ease]"><form noValidate onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }} className="flex min-h-0 flex-wrap items-start gap-2 overflow-clip text-left [overflow-clip-margin:6px] motion-safe:animate-code-content">
            {/* Show code errors on submit and clear them when the user resumes typing. */}
            <form.Field name="code" validators={{
              onSubmit: ({ value }) => normalizeRoomCode(value) ? undefined : true,
            }}>
              {(field) => <InputField className="min-w-40 flex-1" id="room-code" label={t(m.room_code)} value={field.state.value} placeholder="ABC234"
                autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false}
                error={fieldError(field.state.meta, true, t(m.invalid_code))} onBlur={field.handleBlur}
                onValueChange={(value) => field.handleChange(value.toUpperCase())} />}
            </form.Field>
            <ActionButton label={t(m.join)} type="submit" className="mt-7 h-11" />
          </form></div>}
          {/* The room lookup finishes after first paint. Reserve space for the link
              so it can fade in without moving the centered hero or the example below. */}
          <div className="flex min-h-5 justify-center">
            {availableRoom && availableRoom.code === lastRoom?.code && (
              <Link className="animate-fade-in text-sm text-primary underline-offset-4 hover:underline" to="/{-$locale}/s/$code"
                params={{ locale, code: availableRoom.code }}>{t(m.resume_room, { code: availableRoom.code })}</Link>
            )}
          </div>
        </section>
        <SampleResults />
        <footer className="col-span-full grid w-[min(100%,580px)] gap-[18px] justify-self-center border-t pt-[22px] text-center text-muted-foreground">
          <div className="grid grid-cols-2 justify-self-center text-[13px] *:px-7 max-[540px]:*:px-3 [&>div+div]:border-s">
            <div><strong className={fact}>0</strong>{t(m.signup)}</div>
            <div><strong className={fact}>{t(m.one_link)}</strong>{t(m.whole_team)}</div>
          </div>
          <div className="flex flex-wrap justify-center gap-x-[18px] gap-y-2 font-mono text-xs">
            <span>{t(m.built_with)}</span><span>{t(m.tech_tanstack)}</span><span>{t(m.tech_bun)}</span><span>{t(m.tech_sqlite)}</span><span>{t(m.tech_ts)}</span>
          </div>
          {/* Legal notices required by NOTICE (AGPL-3.0 section 7(b)). Forks must keep the attribution. */}
          <div className="flex flex-wrap justify-center gap-x-[18px] gap-y-2 text-xs">
            <a className={legalLink} href={repository}>© 2022–2026 {t(m.attribution)}</a>
            <a className={legalLink} href={`${repository}/blob/main/LICENSE`}>{t(m.license_notice)}</a>
            <a className={legalLink} href={repository}>{t(m.source_code)}</a>
          </div>
        </footer>
      </main>
    </div>
  )
}

const legalLink = "underline-offset-4 hover:text-foreground hover:underline"
const fact = "block text-[22px] leading-[1.35] font-medium tracking-[-0.03em] text-foreground"

function SampleResults() {
  const locale = useLocale()
  const t = useTranslate()
  return (
    <section className={cn(entryPanel, "max-[1100px]:max-w-[680px]")} aria-label={t(m.example_round)}>
      <div className="flex min-h-[52px] flex-wrap items-center gap-3 border-b px-[18px] py-2">
        <span className="text-sm font-semibold tracking-[-0.01em]">{t(m.example_sprint)}</span>
        <StatusPill label={t(m.revealed)} tone="done" />
        <span className="ml-auto font-mono text-xs text-muted-foreground">AZ3KP9</span>
      </div>
      <div className="grid grid-cols-2 border-b sm:grid-cols-4 [&>div]:px-5 [&>div]:py-[18px] sm:[&>div:not(:last-child)]:border-r">
        <div><Metric label={t(m.top_vote)} caption={t(m.example_votes)} tone="accent" value="5" /></div>
        <div><Metric label={t(m.average)} caption={t(m.points)} value={new Intl.NumberFormat(locale).format(6.5)} /></div>
        <div><Metric label={t(m.median)} caption={t(m.points)} value="5" /></div>
        <div><Metric label={t(m.consensus)} caption={t(m.example_consensus)} value="50%" /></div>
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
