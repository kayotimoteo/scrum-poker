import { parseLocaleParams } from "../i18n/locale"
import * as m from "../paraglide/messages.js"
import { useTranslate } from "../i18n/messages"
import { useForm, useStore } from "@tanstack/react-form"
import { createFileRoute } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { ActionButton, AppHeader, notify, FieldError, Icon, InputField, entryWidth, fieldPair, RadioGroup, SegmentOption, helperText, entryTitle, VoteKey } from "../components"
import { cn } from "../lib/utils"
import { HeaderControls } from "../components/header-controls"
import { DECKS, deckCards } from "../domain/deck-code"
import { preencherCriacao, tryCopyInvite } from "../lib/join"
import { fieldError, focusFirstError, requiredText } from "../lib/form"
import { createRoom } from "../lib/room-functions"
import { prefs } from "../lib/prefs"

export const Route = createFileRoute("/{-$locale}/create")({ params: { parse: parseLocaleParams }, component: CreateRoom })


/**
 * Show a skeleton while the browser loads preferences from localStorage
 * to avoid briefly showing different defaults.
 */
function CreateRoom() {
  const t = useTranslate()
  const [initial, setInitial] = useState<ReturnType<typeof preencherCriacao> | null>(null)
  useEffect(() => {
    prefs.getState().initialize()
    setInitial(preencherCriacao(prefs.getState()))
  }, [])

  return (
    <>
      <AppHeader homeHref="/" actions={<HeaderControls />} />
      <main className={entryWidth}>
        <h1 className={entryTitle}>{t(m.new_room)}</h1>
        <p className={cn(helperText, "mt-2 text-[15px] leading-normal")}>{t(m.create_intro)}</p>
        {initial ? <CreateRoomForm initial={initial} /> : <CreateRoomSkeleton />}
      </main>
    </>
  )
}

/** Match the form's dimensions to avoid a layout shift. */
function CreateRoomSkeleton() {
  const t = useTranslate()
  const block = "rounded-md bg-muted motion-safe:animate-skeleton"
  return (
    <div role="status" aria-label={t(m.loading_prefs)} className="animate-[fade-in_200ms_ease_150ms_both]">
      <div className={cn(fieldPair, "mt-9 gap-4")}>
        {[0, 1].map((i) => <div key={i} className="flex flex-col gap-2">
          <div className={`${block} h-5 w-24`} />
          <div className={`${block} h-11`} />
        </div>)}
      </div>
      <div className="mt-10 flex flex-col gap-3.5">
        <div className="flex justify-between"><div className={`${block} h-5 w-16`} /><div className={`${block} h-5 w-24`} /></div>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 9 }, (_, i) => <div key={i} className={`${block} h-[72px] w-16 rounded-lg`} />)}
        </div>
        <div className={`${block} h-5 w-4/5`} />
      </div>
      <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1"><div className={`${block} h-5 w-32`} /><div className={`${block} h-[19px] w-56`} /></div>
        <div className={`${block} h-[46px] w-56`} />
      </div>
      <div className="mt-9 flex flex-wrap items-center justify-between gap-4 border-t pt-6">
        <div className={`${block} h-[19px] w-52`} />
        <div className={`${block} h-[46px] w-64`} />
      </div>
    </div>
  )
}

function CreateRoomForm({ initial }: { initial: ReturnType<typeof preencherCriacao> }) {
  const t = useTranslate()
  const navigate = Route.useNavigate()
  const { locale } = Route.useParams()
  const [createFailed, setCreateFailed] = useState(false)
  const form = useForm({
    defaultValues: initial,
    onSubmitInvalid: focusFirstError,
    onSubmit: async ({ value }) => {
      setCreateFailed(false)
      const roomName = value.roomName.trim()
      const name = value.name.trim()
      const { deck, role } = value
      try {
        const deviceId = prefs.getState().initialize()
        const code = await createRoom({ data: { name: roomName, deck, creator: { deviceId, name, role } } })
        prefs.getState().update({ name, role, lastRoomName: roomName, lastDeck: deck,
          lastRoom: { code, name: roomName, deck, topic: "" } })
        const copiedLink = await tryCopyInvite(code)
        await navigate({ to: "/{-$locale}/s/$code", params: { locale, code } })
        if (copiedLink) notify("success", t(m.created_copied), t(m.paste_link))
        else notify("error", t(m.created_copy_failed), t(m.copy_from_header))
      } catch {
        setCreateFailed(true)
      }
    },
  })
  const submitting = useStore(form.store, (state) => state.isSubmitting)
  const triedSubmit = useStore(form.store, (state) => state.submissionAttempts > 0)

  useEffect(() => { document.getElementById("new-room-name")?.focus() }, [])

  return (
        <form className="animate-fade-in" noValidate onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}>
          <div className={cn(fieldPair, "mt-9 gap-4")}>
            <form.Field name="roomName" validators={{ onChange: requiredText }}>
              {(field) => <InputField id="new-room-name" label={t(m.room_name)} required value={field.state.value} disabled={submitting}
                error={fieldError(field.state.meta, triedSubmit, t(m.require_room_name))} onBlur={field.handleBlur} onValueChange={field.handleChange} />}
            </form.Field>
            <form.Field name="name" validators={{ onChange: requiredText }}>
              {(field) => <InputField label={t(m.your_name)} autoComplete="nickname" required value={field.state.value} disabled={submitting}
                error={fieldError(field.state.meta, triedSubmit, t(m.require_display_name))} onBlur={field.handleBlur} onValueChange={field.handleChange} />}
            </form.Field>
          </div>
          <form.Field name="deck">
            {(field) => (
              <section aria-labelledby="deck-label" className="mt-10 flex flex-col gap-3.5">
                <div className="flex items-baseline justify-between text-sm">
                  <span id="deck-label" className="font-medium">{t(m.deck)}</span>
                  <span className="text-muted-foreground"><b className="font-medium text-primary">{t(m.deck_to, { card: field.state.value })}</b> · {t(m.card_count, { count: deckCards(field.state.value).length })}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {deckCards(8).filter((card) => card < 8).map((card) => (
                    <VoteKey key={card} value={card} shortcut="" size="md" preview />
                  ))}
                  {DECKS.map((card) => <VoteKey key={card} value={card} shortcut="" size="md"
                    label={t(m.deck_choice, { card })} selected={field.state.value === card} subdued={card > field.state.value}
                    disabled={submitting}
                    onSelectedChange={() => field.handleChange(card)} />)}
                </div>
                <p className={helperText}>{t(m.deck_help)}</p>
              </section>
            )}
          </form.Field>
          <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span id="create-role" className="text-sm font-medium">{t(m.your_role)}</span>
              <span className={helperText}>{t(m.spectator_help)}</span>
            </div>
            <form.Field name="role">
              {(field) => (
                <RadioGroup aria-labelledby="create-role" disabled={submitting} value={field.state.value}
                  onValueChange={field.handleChange} className="inline-flex gap-0.5 rounded-md border bg-secondary p-[3px]">
                  <SegmentOption value="Voter" label={t(m.voter)} compact />
                  <SegmentOption value="Spectator" label={t(m.spectator)} compact />
                </RadioGroup>
              )}
            </form.Field>
          </div>
          <footer className="mt-9 flex flex-wrap items-center justify-between gap-4 border-t pt-6">
            <span className={helperText}>{t(m.change_deck_help)}</span>
            <ActionButton size="lg" type="submit" label={submitting ? t(m.creating) : t(m.create_and_copy)} icon={<Icon name="plus" />} kbd="↵" disabled={submitting} />
          </footer>
          {createFailed && <FieldError className="mt-4 justify-end">{t(m.create_failed)}</FieldError>}
        </form>
  )
}
