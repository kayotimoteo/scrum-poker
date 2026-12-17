import { useForm, useStore } from "@tanstack/react-form"
import { createFileRoute } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { ActionButton, AppHeader, notify, FieldError, Icon, InputField, entryWidth, fieldPair, RadioGroup, SegmentOption, helperText, entryTitle, VoteKey } from "../components"
import { cn } from "../lib/utils"
import { ThemeButton } from "../components/theme-button"
import { DECKS, deckCards } from "../domain/deck-code"
import { preencherCriacao, tryCopyInvite } from "../lib/join"
import { fieldError, focusFirstError, requiredText } from "../lib/form"
import { createRoom } from "../lib/room-functions"
import { prefs } from "../lib/prefs"

export const Route = createFileRoute("/create")({ component: CreateRoom })


/**
 * Show a skeleton while the browser loads preferences from localStorage
 * to avoid briefly showing different defaults.
 */
function CreateRoom() {
  const [initial, setInitial] = useState<ReturnType<typeof preencherCriacao> | null>(null)
  useEffect(() => {
    prefs.getState().initialize()
    setInitial(preencherCriacao(prefs.getState()))
  }, [])

  return (
    <>
      <AppHeader homeHref="/" actions={<ThemeButton />} />
      <main className={entryWidth}>
        <h1 className={entryTitle}>New room</h1>
        <p className={cn(helperText, "mt-2 text-[15px] leading-normal")}>Name your room, choose a deck, and share the link with your team.</p>
        {initial ? <CreateRoomForm initial={initial} /> : <CreateRoomSkeleton />}
      </main>
    </>
  )
}

/** Match the form's dimensions to avoid a layout shift. */
function CreateRoomSkeleton() {
  const block = "rounded-md bg-muted motion-safe:animate-skeleton"
  return (
    <div role="status" aria-label="Loading your preferences" className="animate-[fade-in_200ms_ease_150ms_both]">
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
  const navigate = Route.useNavigate()
  const [errorMessage, setErrorMessage] = useState("")
  const form = useForm({
    defaultValues: initial,
    onSubmitInvalid: focusFirstError,
    onSubmit: async ({ value }) => {
      setErrorMessage("")
      const roomName = value.roomName.trim()
      const name = value.name.trim()
      const { deck, role } = value
      try {
        const deviceId = prefs.getState().initialize()
        const code = await createRoom({ data: { name: roomName, deck, creator: { deviceId, name, role } } })
        prefs.getState().update({ name, role, lastRoomName: roomName, lastDeck: deck,
          lastRoom: { code, name: roomName, deck, topic: "" } })
        const copiedLink = await tryCopyInvite(code)
        await navigate({ to: "/s/$code", params: { code } })
        if (copiedLink) notify("success", "Room created and link copied", "Paste it in your team's chat.")
        else notify("error", "Room created. Link could not be copied.", "Use Copy link at the top of the room.")
      } catch {
        setErrorMessage("Couldn't create the room. Try again.")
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
            <form.Field name="roomName" validators={{ onChange: requiredText("Enter a room name.") }}>
              {(field) => <InputField id="new-room-name" label="Room name" required value={field.state.value} disabled={submitting}
                error={fieldError(field.state.meta, triedSubmit)} onBlur={field.handleBlur} onValueChange={field.handleChange} />}
            </form.Field>
            <form.Field name="name" validators={{ onChange: requiredText("Enter the name your team will see.") }}>
              {(field) => <InputField label="Your name" autoComplete="nickname" required value={field.state.value} disabled={submitting}
                error={fieldError(field.state.meta, triedSubmit)} onBlur={field.handleBlur} onValueChange={field.handleChange} />}
            </form.Field>
          </div>
          <form.Field name="deck">
            {(field) => (
              <section aria-labelledby="deck-label" className="mt-10 flex flex-col gap-3.5">
                <div className="flex items-baseline justify-between text-sm">
                  <span id="deck-label" className="font-medium">Deck</span>
                  <span className="text-muted-foreground"><b className="font-medium text-primary">1 to {field.state.value}</b> · {deckCards(field.state.value).length} cards</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {deckCards(8).filter((card) => card < 8).map((card) => (
                    <VoteKey key={card} value={card} shortcut="" size="md" preview />
                  ))}
                  {DECKS.map((card) => <VoteKey key={card} value={card} shortcut="" size="md"
                    label={`Deck from 1 to ${card}`} selected={field.state.value === card} subdued={card > field.state.value}
                    disabled={submitting}
                    onSelectedChange={() => field.handleChange(card)} />)}
                </div>
                <p className={helperText}>Choose the highest card your team can use. Many teams stop at 13 and split larger items.</p>
              </section>
            )}
          </form.Field>
          <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span id="create-role" className="text-sm font-medium">Your role</span>
              <span className={helperText}>Spectators follow the round without voting.</span>
            </div>
            <form.Field name="role">
              {(field) => (
                <RadioGroup aria-labelledby="create-role" disabled={submitting} value={field.state.value}
                  onValueChange={field.handleChange} className="inline-flex gap-0.5 rounded-md border bg-secondary p-[3px]">
                  <SegmentOption value="Voter" label="Voter" compact />
                  <SegmentOption value="Spectator" label="Spectator" compact />
                </RadioGroup>
              )}
            </form.Field>
          </div>
          <footer className="mt-9 flex flex-wrap items-center justify-between gap-4 border-t pt-6">
            <span className={helperText}>You can change the deck between rounds.</span>
            <ActionButton size="lg" type="submit" label={submitting ? "Creating room…" : "Create room and copy link"} icon={<Icon name="plus" />} kbd="↵" disabled={submitting} />
          </footer>
          {errorMessage && <FieldError className="mt-4 justify-end">{errorMessage}</FieldError>}
        </form>
  )
}
