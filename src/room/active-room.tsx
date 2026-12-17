import * as m from "../paraglide/messages.js"
import { useLocale, useTranslate } from "../i18n/messages"
import { Dialog } from "@base-ui/react/dialog"
import { useForm, useStore } from "@tanstack/react-form"
import { useHotkeys } from "@tanstack/react-hotkeys"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useEffect, useRef, useState, type CSSProperties } from "react"
import { ActionButton, AppHeader, notify, notifyUntilDismissed, ConsensusScale, Grid, Icon, InputField, Kbd, MemberRow, Metric, ParticipantTile, RadioGroup, RoleOption, RoomCodeField, SegmentOption, StatusPill, StatusToggle, TopicField, VoteKey, VoteProgress } from "../components"
import { HeaderControls } from "../components/header-controls"
import { DECKS, deckCards, type Deck, type Vote } from "../domain/deck-code"
import type { Role } from "../domain/room"
import type { HistoryRound, RoomSnapshot } from "../domain/snapshot"
import { tryCopyInvite } from "../lib/join"
import { fieldError, focusFirstError, requiredText } from "../lib/form"
import { prefs, usePrefs } from "../lib/prefs"
import { playRoomSound, playCue, type RoomCue } from "../lib/room-sounds"
import { useRoom } from "../lib/use-room-connection"
import { cn } from "../lib/utils"
import { cardsWithShortcuts, distribution, participantStatus, getInitials, resultMark, resumeRoom, type RoomParticipant } from "./room-model"

const surfaceClass = "min-w-0 rounded-xl border bg-card p-5"
const sectionLabel = "mb-3 font-mono text-[11px] leading-[1.45] tracking-[.08em] text-muted-foreground uppercase"
const helpText = "text-[13px] leading-[1.45] text-muted-foreground"
/** At 760px and below, the room switches from desktop to mobile controls. */
const desktopOnly = "max-[760px]:hidden"
const detail = "flex items-center gap-2.5 text-sm"
const historyDetail = "text-[12.5px] text-muted-foreground"
const option = "flex min-h-[38px] w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm leading-[1.3] text-foreground transition-colors duration-120 [&>svg:first-child]:shrink-0 [&>svg:first-child]:text-base [&>svg:first-child]:text-muted-foreground [&>span:first-of-type]:min-w-0 [&>span:first-of-type]:flex-1"
const optionValue = "font-mono text-xs text-muted-foreground"

function useNumberFormat() {
  const locale = useLocale()
  const formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  return (value: number | null) => value === null ? "—" : formatter.format(value)
}
const easeOut = [0.23, 1, 0.32, 1] as const
const entry = { opacity: 1, y: 0 }
const resultStart = { opacity: 0, y: 6 }
const roundStart = { opacity: 0, y: 8 }
const cardDuration = 0.42
/** Stagger between card flips during the reveal. */
const cardStagger = 0.06
const resultDuration = 0.18

function useRoundMotion(snapshot: RoomSnapshot) {
  const { id, revealed } = snapshot.round
  const [motion, setMotion] = useState({
    id, revealed, next: false, cards: new Map<string, number>(), result: null as number | null,
  })
  if (motion.id !== id || motion.revealed !== revealed) {
    // Freeze the sequence at reveal so presence changes do not shift the delays.
    const reveal = motion.id === id && !motion.revealed && revealed
    const voters = reveal ? snapshot.participants.filter((p) => p.role === "Voter" && p.voted) : []
    const cards = new Map(voters.map((p, index) => [p.deviceId, Math.min(index, 7) * cardStagger]))
    setMotion({
      id, revealed, cards,
      next: motion.id !== id && !revealed,
      result: reveal ? (voters.length ? cardDuration * 0.6 + Math.min(voters.length - 1, 7) * cardStagger : 0) : null,
    })
  }
  return motion
}

export function ActiveRoom({ snapshot, self }: { snapshot: RoomSnapshot; self: RoomParticipant }) {
  const t = useTranslate()
  const locale = useLocale()
  const shortcuts = [
    ["1…9", t(m.key_vote)],
    ["Esc", t(m.key_clear)],
    ["D", t(m.has_question)],
    ["A", t(m.be_right_back)],
    ["R", t(m.reveal)],
    ["N", t(m.new_round)],
    ["T", t(m.key_topic)],
    ["H", t(m.round_history)],
    ["M", t(m.key_mute)],
    ["?", t(m.key_shortcuts)],
  ] as const
  const send = useRoom((state) => state.send)
  const status = useRoom((state) => state.status)
  // Wait before showing the reconnect notice to avoid flicker on brief drops.
  useEffect(() => {
    if (status !== "reconnecting") return
    let close: (() => void) | undefined
    const delayTimer = setTimeout(() => { close = notifyUntilDismissed(t(m.reconnecting), t(m.reconnect_help)) }, 800)
    return () => { clearTimeout(delayTimer); close?.() }
  }, [status, locale])
  const optimisticVote = useRoom((state) => state.optimisticVote)
  const muted = usePrefs((state) => state.muted)
  const [panel, setPanel] = useState<"shortcuts" | "profile" | "participants" | "history" | "deck" | null>(null)
  const [item, setDraftTopic] = useState<string | null>(null)
  const leaving = usePrefs((state) => state.queue.some(({ code, action }) =>
    code === snapshot.code && action.deviceId === self.deviceId && action.kind === "leave",
  ))
  const field = useRef<HTMLInputElement>(null)
  const { code, round, result, deck, topic } = snapshot
  const reduceMotion = useReducedMotion()
  const roundMotion = useRoundMotion(snapshot)
  const newJoin = roundMotion.next && !reduceMotion ? roundStart : false
  /** Bring in the result panels after the card flips during the reveal. */
  const afterCards = (extra: number) => roundMotion.result === null || reduceMotion
    ? { initial: false as const }
    : { initial: resultStart, animate: entry, transition: { duration: 0.24, delay: roundMotion.result + extra, ease: easeOut } }
  const cards = cardsWithShortcuts(deck)
  const { vote, voters, votedCount, awayParticipants, questions } = resumeRoom(snapshot, self, optimisticVote)
  const outliers = voters.filter((p) => result?.consensus?.outliers.includes(p.deviceId))
  const ownMark = resultMark(result?.consensus ?? null, self.deviceId)
  const voter = self.role === "Voter"
  if (voter && item !== null) setDraftTopic(null)
  const showReveal = !voter && !round.revealed
  const canReveal = showReveal && votedCount > 0
  const canVote = voter && !round.revealed && !self.away
  const toggleMute = () => {
    prefs.getState().update({ muted: !muted })
    if (muted) void playCue("toggle-on")
  }
  const reveal = () => void send({ kind: "reveal" })
  const newRound = () => void send({ kind: "newRound" })
  const clearVote = () => void send({ kind: "clearVote" })
  const toggleQuestion = () => void send({ kind: "toggleQuestion" })
  const away = () => void send({ kind: "toggleAway" })
  const editTopic = () => {
    if (!voter) setDraftTopic(topic)
  }
  const castVote = (card: Vote) => {
    void send({ kind: "vote", vote: card })
    void playRoomSound("own-vote")
  }

  useEffect(() => {
    if (item !== null && field.current !== document.activeElement) field.current?.focus()
  }, [item])

  useHotkeys(panel || leaving ? [] : [
    ...cards.map(({ vote: card, shortcut }) => ({ hotkey: shortcut, callback: () => castVote(card), options: { enabled: canVote } })),
    { hotkey: "Escape", callback: clearVote, options: { enabled: voter && !round.revealed && vote !== null } },
    { hotkey: "D", callback: toggleQuestion, options: { enabled: voter && !round.revealed } },
    { hotkey: "A", callback: away, options: { enabled: voter } },
    { hotkey: "R", callback: reveal, options: { enabled: canReveal } },
    { hotkey: "N", callback: newRound, options: { enabled: !voter } },
    { hotkey: "T", callback: editTopic, options: { enabled: !voter } },
    { hotkey: "M", callback: toggleMute },
    { hotkey: "H", callback: () => setPanel("history") },
    { hotkey: "?", callback: () => setPanel("shortcuts") },
  ], { ignoreInputs: true, preventDefault: true, requireReset: true })

  function saveTopic() {
    setDraftTopic(null)
    if (!voter && item !== null && item.trim() !== topic) {
      void send({ kind: "changeTopic", topic: item.trim() })
    }
  }

  async function copy() {
    const ok = await tryCopyInvite(code)
    if (ok) notify("success", t(m.link_copied), t(m.paste_link))
    else notify("error", t(m.copy_failed), t(m.copy_address))
    return ok
  }

  const leave = () => void send({ kind: "leave" })

  const href = /^https?:\/\//i.test(topic) && URL.canParse(topic) ? topic : undefined
  async function copyTopicLink(link: string) {
    try {
      await navigator.clipboard.writeText(link)
      notify("success", t(m.topic_copied))
    } catch {
      notify("error", t(m.topic_copy_failed))
    }
  }
  const roundStatus = round.revealed ? t(m.revealed) : t(m.voting_open)
  const progress = <VoteProgress count={votedCount} total={voters.length}
    pct={!round.revealed && awayParticipants.length ? t(m.away_count, { count: awayParticipants.length }) : undefined} />
  const revealButton = showReveal && <ActionButton className="w-full" size="lg" label={t(m.reveal)} kbd="R"
    icon={<Icon name="eye" />} disabled={!canReveal} onClick={reveal} />
  const pendingVoters = snapshot.pendingVoters.length
  const revealNotice = snapshot.revealWarning && <p className={cn(helpText, "text-warning")} role="status">
    {pendingVoters > 0 && t(pendingVoters === 1 ? m.pending_one : m.pending_many, { count: pendingVoters }) + " "}
    {questions.length > 0 && t(m.question_pending)}
  </p>
  const voteControls = <div className="flex gap-2 max-[760px]:gap-1.5 max-[760px]:[&_button]:gap-[5px] max-[760px]:[&_button]:px-2 max-[760px]:[&_button]:text-[12px] max-[760px]:[&_kbd]:hidden">
    {!round.revealed && <StatusToggle label={<><span className={desktopOnly}>{t(m.has_question)}</span><span className="hidden max-[760px]:inline">{t(m.question_short)}</span></>} pressed={self.hasQuestion} onPressedChange={toggleQuestion} />}
    <StatusToggle kind="away" pressed={self.away} onPressedChange={away} />
  </div>
  const displayStatus = (p: RoomParticipant) => participantStatus(p, p.deviceId === self.deviceId ? vote !== null : p.voted)
  const displayName = (p: RoomParticipant) => p.deviceId === self.deviceId ? t(m.self_name, { name: p.name }) : p.name
  const mobileOpen = !round.revealed
  const voting = !round.revealed && voter

  return <div className="relative isolate min-h-dvh">
    {/* Fade out the entry screen's glow and grid
        as the active room appears. */}
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 animate-backdrop-out [background:radial-gradient(40%_40%_at_50%_55%,var(--accent),transparent_70%)]" />
    <Grid className="fixed animate-backdrop-out [mask-image:radial-gradient(60%_60%_at_50%_50%,#000_10%,transparent_75%)]" />
    <AppHeader className="max-[760px]:h-14 max-[760px]:px-4" homeHref="/" center={<div className={cn("flex min-w-0 animate-surge items-center gap-3.5 [&>div]:shrink-0", desktopOnly)}>
      <h1 className="ml-2 truncate border-l border-input pl-3.5 text-sm font-semibold">{snapshot.name}</h1><StatusPill label={roundStatus} tone={round.revealed ? "done" : "live"} />
    </div>} actions={<>
      {!voter && <span className={cn("mr-2 flex min-w-0 animate-surge items-center gap-1.5 text-[13px] text-muted-foreground", desktopOnly)}><Icon name="eye" /> {t(m.spectator)}</span>}
      <div className={cn("animate-surge", desktopOnly)}><RoomCodeField code={code} onCopy={copy} /></div>
      <ActionButton className="hidden animate-surge max-[760px]:inline-flex" size="icon" tone="secondary" aria-label={t(m.copy_link)} icon={<Icon name="share" />} onClick={() => void copy()} />
      <HeaderControls className="max-[760px]:border-input max-[760px]:bg-card" />
      <ActionButton className={cn("animate-surge", desktopOnly)} size="sm" tone="secondary" disabled={leaving} label={leaving ? t(m.leaving) : t(m.leave)} icon={<Icon name="sign-out" />} onClick={leave} />
    </>} />
    <motion.main className={cn("grid gap-4 px-7 pt-6 pb-8 max-[760px]:gap-3.5 max-[760px]:px-4 max-[760px]:pt-[18px] max-[760px]:pb-6", voting && "max-[760px]:pb-[180px]")}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={entry} transition={{ duration: reduceMotion ? 0.2 : 0.26, ease: easeOut }}>
      <div className="hidden gap-1.5 max-[760px]:grid">
        <span className="font-mono text-[11px] text-muted-foreground">{t(m.room_label_upper, { code })}</span>
        <div className="flex items-center justify-between gap-2.5 [&>div]:shrink-0">
          <h1 className="text-[22px] leading-[1.2] font-medium tracking-[-.03em]">{snapshot.name}</h1>
          <StatusPill label={round.revealed ? roundStatus : t(m.open)} tone={round.revealed ? "done" : "live"} />
        </div>
      </div>
      <div className={cn("grid grid-cols-[minmax(0,1fr)_340px] items-start gap-4 max-[760px]:grid-cols-1 max-[760px]:gap-3.5 min-[761px]:max-[1100px]:grid-cols-[minmax(0,1fr)_290px]")}>
        <div className="grid min-w-0 gap-3">
          {item === null
            ? <TopicField mode="read" value={topic || (voter ? t(m.no_topic) : t(m.add_topic))} href={href}
              actions={(href || !voter) && <div className="flex shrink-0 items-center gap-1">
                {href && <>
                  <ActionButton size="icon" tone="ghost" aria-label={t(m.copy_topic)} title={t(m.copy_topic)}
                    icon={<Icon name="copy" />} onClick={() => void copyTopicLink(href)} />
                  <ActionButton size="icon" tone="ghost" aria-label={t(m.open_topic)} title={t(m.open_link)}
                    icon={<Icon name="arrow-square-out" />} nativeButton={false}
                    render={<a href={href} target="_blank" rel="noopener noreferrer" />} />
                </>}
                {!voter && <ActionButton className="max-[760px]:[&_kbd]:hidden" size="sm" tone="ghost"
                  label={t(m.edit)} kbd="T" onClick={editTopic} aria-label={t(m.edit_topic)} />}
              </div>} />
            : <TopicField mode="edit" value={item} ref={field} onValueChange={setDraftTopic}
              placeholder={t(m.topic_placeholder)} onBlur={saveTopic}
              onKeyDown={(event) => {
                if (event.key === "Escape") setDraftTopic(null)
                if (event.key === "Enter") saveTopic()
              }} />}
          {result && <RoomResults key={`result-${round.id}`} snapshot={snapshot} result={result}
            delayMs={reduceMotion ? null : roundMotion.result} />}
          <motion.div key={`cards-${round.id}`} className={cn("grid grid-cols-3 gap-3 max-[1100px]:grid-cols-2", !round.revealed && desktopOnly)}
            initial={newJoin} animate={entry} transition={{ duration: 0.26, ease: easeOut }}>
            {/* Entering participants appear in place. Exiting tiles shrink and the others slide into the gap. */}
            <AnimatePresence initial={false} mode="popLayout">
              {voters.map((p) => {
                const state = displayStatus(p)
                const identity = { name: p.name, initials: getInitials(p.name), you: p.deviceId === self.deviceId }
                return <motion.div key={p.deviceId} className="grid" layout={reduceMotion ? false : "position"}
                  initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.24, ease: easeOut, layout: { type: "spring", duration: 0.35, bounce: 0 } }}>
                  {result
                    ? <ParticipantTile {...identity} disconnected={p.disconnected} state="revealed"
                      value={p.vote ?? null} flag={resultMark(result.consensus, p.deviceId)}
                      revealDelay={reduceMotion ? undefined : roundMotion.cards.get(p.deviceId)} />
                    : <ParticipantTile {...identity} state={state === "spectator" ? "pending" : state}
                      voteFeedback={identity.you ? vote : null} />}
                </motion.div>
              })}
            </AnimatePresence>
          </motion.div>
          {mobileOpen && <div className="hidden gap-3.5 max-[760px]:grid">
            <motion.div key={round.id} className={cn(surfaceClass, "px-4 pt-3.5 pb-4")} initial={newJoin}
              animate={entry} transition={{ duration: 0.26, ease: easeOut }}>{progress}</motion.div>
            <div className={cn(surfaceClass, "px-4 py-1 [&>div:last-of-type]:border-b-0")}>
              {snapshot.participants.map((p) => <MemberRow key={p.deviceId} name={displayName(p)} initials={getInitials(p.name)} status={displayStatus(p)}
                voteFeedback={p.deviceId === self.deviceId ? vote : null} />)}
            </div>
            {revealNotice}
            {revealButton}
          </div>}
          {voting && <section className={cn(surfaceClass, "mt-3 px-7 pt-6 pb-7",
            "max-[760px]:fixed max-[760px]:inset-x-0 max-[760px]:bottom-0 max-[760px]:z-5 max-[760px]:m-0 max-[760px]:rounded-none max-[760px]:border-0 max-[760px]:border-t max-[760px]:border-input",
            "max-[760px]:px-4 max-[760px]:pt-4 max-[760px]:pb-[calc(26px+env(safe-area-inset-bottom))] max-[760px]:shadow-[0_-6px_28px_rgb(15_23_42/.05)]")}>
            <div className="flex justify-between gap-3 max-[760px]:items-center max-[760px]:gap-1.5 min-[761px]:max-[1100px]:flex-wrap">
              <div className={desktopOnly}>
                <h2 className={cn(sectionLabel, "mb-1")}>{t(m.your_vote)}</h2>
                <p className="mb-1 text-[22px] font-medium tracking-[-.03em]">{self.away ? t(m.you_away) : vote !== null ? <>{t(m.you_voted)} <span key={vote} className="inline-block text-primary motion-safe:animate-text-change">{t(vote === 1 ? m.point_count_one : m.point_count_many, { count: vote })}</span>.</> : t(m.choose_card)}</p>
                <p className={helpText}>{self.away ? t(m.turn_off_away) : t(m.hidden_vote)}</p>
              </div>
              <p className={cn(helpText, "hidden max-[760px]:block max-[760px]:text-xs max-[760px]:leading-[1.3]")}>{self.away ? t(m.away_mobile) : vote !== null ? t(vote === 1 ? m.you_voted_one : m.you_voted_many, { count: vote }) : t(m.choose_card)}</p>
              <div>{voteControls}<p className={cn(helpText, desktopOnly, "mt-[7px] text-right min-[761px]:max-[1100px]:text-left")}>{t(m.tell_team)}</p></div>
            </div>
            <div className="mt-7 flex flex-wrap items-end justify-between gap-3 max-[760px]:mt-4">
              <div style={{ "--card-count": cards.length } as CSSProperties} className={cn(
                "grid w-[min(100%,calc(var(--card-count)*114px-10px))] grid-cols-[repeat(var(--card-count),minmax(0,1fr))] gap-2.5 [&_button]:w-full",
                "min-[761px]:max-[1100px]:[&_button]:h-[88px] min-[761px]:max-[1100px]:[&_button]:text-[26px]",
                "max-[760px]:w-full max-[760px]:justify-items-center max-[760px]:gap-1 max-[760px]:[&_button]:h-[62px] max-[760px]:[&_button]:max-w-[50px] max-[760px]:[&_button]:text-[clamp(16px,5.6vw,22px)]",
                "max-[760px]:[&_button>span:first-child]:top-[5px] max-[760px]:[&_button>span:first-child]:left-1.5 max-[760px]:[&_button>span:first-child]:text-[9px]",
              )}>
                {cards.map(({ vote: card, shortcut }) => <VoteKey key={card} value={card} shortcut={shortcut} disabled={!canVote}
                  selected={vote === card} onSelectedChange={(selected) => selected ? castVote(card) : clearVote()} />)}
              </div>
              <div className={cn("ml-auto flex items-center gap-2 whitespace-nowrap", desktopOnly)}>
                <span className={helpText}><Kbd>1</Kbd> – <Kbd>{cards.length}</Kbd> {t(m.vote)}</span>
                <ActionButton size="sm" tone="ghost" label={t(m.clear)} kbd="Esc" disabled={vote === null} onClick={clearVote} />
              </div>
            </div>
          </section>}
        </div>
        <aside className="grid min-w-0 gap-3">
          {result ? <>
            {voter && <motion.section className={cn(surfaceClass, "grid gap-3")} {...afterCards(0)}>
              <h2 className={cn(sectionLabel, "mb-1")}>{t(m.your_vote)}</h2>
              <p className="flex items-baseline gap-2.5 text-sm text-muted-foreground">
                <strong className="text-[44px] leading-[1.1] font-medium text-primary">{vote ?? "—"}</strong>
                {ownMark === "consensus" ? t(m.in_consensus) : ownMark === "outlier" ? t(m.outlier) : vote === null ? t(m.no_vote) : ""}
              </p>
            </motion.section>}
            <motion.section className={cn(surfaceClass, "grid gap-3")} {...afterCards(0.06)}>
              <h2 className={cn(sectionLabel, "mb-1")}>{t(m.next_step)}</h2>
              {(outliers.length > 0 || result.consensus) && <p className="text-xl leading-[1.25] font-medium tracking-[-.025em] text-balance">
                {outliers.length ? t(m.hear_outliers) : t(m.discuss)}
              </p>}
              {outliers.length > 0 && <p className={helpText}>
                {t(outliers.length === 1 ? m.outlier_one : m.outlier_many, { names: outliers.map((p) => `${p.name} (${p.vote})`).join(", ") })}
              </p>}
              {voter && voteControls}
              {!voter && <>
                <ActionButton className="w-full" size="lg" label={t(m.new_round)} kbd="N" icon={<Icon name="refresh" />} onClick={newRound} />
                <p className={helpText}>{t(m.clear_all)}</p>
              </>}
            </motion.section>
          </> : null}
          <section className={cn(surfaceClass, "grid gap-3", !round.revealed && desktopOnly)}>
            <h2 className={cn(sectionLabel, "mb-1")}>{round.revealed ? t(m.participation) : t(m.progress)}</h2>
            {progress}
            {!round.revealed && <>
              {(questions.length > 0 || awayParticipants.length > 0) && <div className="mt-1.5 grid gap-2 border-t pt-3">
                {questions.length > 0 && <><p className={helpText}>{t(m.questions)}</p>{questions.map((p) => <div className={cn(detail, "text-primary")} key={p.deviceId}><Icon name="question" /><span className="flex-1 text-foreground">{displayName(p)}</span><small className="text-right font-mono text-[11px]">{t(m.resolve_questions)}</small></div>)}</>}
                {awayParticipants.length > 0 && <><p className={helpText}>{t(m.be_right_back)}</p>{awayParticipants.map((p) => <div className={cn(detail, "text-muted-foreground")} key={p.deviceId}><Icon name="coffee" /><span className="flex-1 text-foreground">{displayName(p)}</span><small className="text-right font-mono text-[11px]">{t(m.away_not_pending)}</small></div>)}</>}
              </div>}
              {revealNotice}
              {revealButton}
            </>}
          </section>
          <section className={surfaceClass} aria-labelledby="room-settings">
            <h2 className={sectionLabel} id="room-settings">{t(m.settings)}</h2>
            <div className="-mx-2.5 -mt-1 -mb-2.5 grid [&>div+div]:mt-1.5 [&>div+div]:border-t [&>div+div]:pt-1.5">
              <div className="grid">
                {voter
                  ? <div className={option}><Icon name="cards" /><span>{t(m.deck)}</span><span className={optionValue}>{deck}</span></div>
                  : <SettingsOption icon="cards" label={t(m.deck)} value={deck} open onClick={() => setPanel("deck")} />}
                {!voter && !round.revealed && <SettingsOption icon="refresh" label={t(m.new_round)} kbd="N" cue={null} onClick={newRound} />}
                <SettingsOption icon="history" label={t(m.history)} kbd="H" onClick={() => setPanel("history")} />
              </div>
              <div className="grid">
                <SettingsOption icon="users" label={t(m.participants)} value={snapshot.participants.length} open onClick={() => setPanel("participants")} />
                <SettingsOption icon="user" label={t(m.profile)} value={t(voter ? m.voter : m.spectator)} open onClick={() => setPanel("profile")} />
                <SettingsOption className="hidden max-[760px]:flex" icon="sign-out" label={leaving ? t(m.leaving) : t(m.leave)} cue={null} disabled={leaving} onClick={leave} />
              </div>
              <div className="grid">
                <SettingsOption icon={muted ? "speaker-slash" : "speaker"} label={t(m.sound)} value={muted ? t(m.muted) : t(m.sound_on)} kbd="M" pressed={!muted} cue={null} onClick={toggleMute} />
                <SettingsOption icon="keyboard" label={t(m.shortcuts)} kbd="?" onClick={() => setPanel("shortcuts")} />
              </div>
            </div>
          </section>
        </aside>
      </div>
    </motion.main>
    <Dialog.Root open={panel !== null} onOpenChange={(isOpen) => { if (!isOpen) setPanel(null) }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/50 transition-opacity duration-200 ease-out data-ending-style:duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className={cn(
          "fixed top-1/2 left-1/2 z-41 flex max-h-[min(720px,calc(100dvh-32px))] w-[min(460px,calc(100%-32px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-input bg-card text-foreground",
          "transition-[opacity,scale] duration-220 ease-[cubic-bezier(.23,1,.32,1)] data-starting-style:scale-96 data-starting-style:opacity-0",
          "data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-150 motion-reduce:scale-none!",
          panel === "history" && "w-[min(560px,calc(100%-32px))]",
        )}>
          <div className="flex shrink-0 items-center justify-between gap-3 border-b pt-4 pr-4 pb-3 pl-6">
            <Dialog.Title className="text-[17px] font-semibold tracking-[-.01em]">{panel === "shortcuts" ? t(m.shortcuts) : panel === "profile" ? t(m.profile) : panel === "history" ? t(m.round_history) : panel === "deck" ? t(m.deck) : t(m.participants)}</Dialog.Title>
            <Dialog.Close render={<ActionButton size="icon" tone="ghost" aria-label={t(m.close)} icon={<Icon name="x" />} />} />
          </div>
          <div className={cn("grid min-h-0 content-start gap-4 overflow-y-auto overscroll-contain px-6 pt-5 pb-6", panel === "history" && "pt-1 pb-2")}>
          {panel === "history" && <RoundHistory rounds={snapshot.history} />}
          {panel === "deck" && <>
            <RadioGroup aria-label={t(m.deck)} aria-describedby="room-deck-help" value={deck} onValueChange={(nextValue: Deck) => {
              if (nextValue !== deck) {
                prefs.getState().update({ lastDeck: nextValue })
                void send({ kind: "changeDeck", deck: nextValue })
              }
              setPanel(null)
            }} className="grid grid-cols-5 gap-1 rounded-md border border-input bg-secondary p-1 [&>button]:px-0">
              {DECKS.map((value) => <SegmentOption key={value} value={value} label={value} compact />)}
            </RadioGroup>
            <p className={helpText} id="room-deck-help">{t(m.deck_resets)}</p>
          </>}
          {panel === "shortcuts" && <dl>
            {shortcuts.filter(([key]) => !voter || (key !== "R" && key !== "N" && key !== "T")).map(([key, action]) =>
              <div key={key} className="grid grid-cols-[52px_1fr] items-baseline gap-2.5 py-1.5 text-sm"><dt><Kbd>{key}</Kbd></dt><dd>{action}</dd></div>,
            )}
          </dl>}
          {panel === "profile" && <Profile self={self} onSave={(name, role) => {
            if (name !== self.name) void send({ kind: "rename", name })
            if (role !== self.role) void send({ kind: "changeRole", role })
            setPanel(null)
          }} />}
          {panel === "participants" && <div className="[&>div:last-of-type]:border-b-0">
            {snapshot.participants.map((p) => <MemberRow key={p.deviceId} name={displayName(p)} initials={getInitials(p.name)} status={displayStatus(p)}
              onRemove={p.deviceId === self.deviceId ? undefined : () => void send({ kind: "remove", targetId: p.deviceId })} />)}
          </div>}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  </div>
}

function SettingsOption({ icon, label, value, kbd, open, pressed, disabled, className, cue, onClick }: {
  icon: Parameters<typeof Icon>[0]["name"]
  label: string
  value?: string | number
  kbd?: string
  open?: boolean
  pressed?: boolean
  disabled?: boolean
  className?: string
  /** Play a quiet click cue. Pass null for actions with their own sound. */
  cue?: RoomCue | null
  onClick: () => void
}) {
  const cueSound = cue === undefined ? (open ? "open" : "press") : cue
  return <button type="button" className={cn(option, "cursor-pointer enabled:hover:bg-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-50", className)} aria-pressed={pressed}
    aria-haspopup={open ? "dialog" : undefined} disabled={disabled} onClick={() => {
      if (cueSound) void playCue(cueSound)
      onClick()
    }}>
    <Icon name={icon} />
    <span>{label}</span>
    {value !== undefined && <span className={optionValue}>{value}</span>}
    {kbd && <Kbd className={desktopOnly}>{kbd}</Kbd>}
    {open && <Icon name="caret-right" className="text-xs text-muted-foreground" />}
  </button>
}

function RoundHistory({ rounds }: { rounds: readonly HistoryRound[] }) {
  const t = useTranslate()
  const formatNumber = useNumberFormat()
  const timeFormatter = new Intl.DateTimeFormat(useLocale(), { hour: "2-digit", minute: "2-digit" })
  if (rounds.length === 0) return <p className={helpText}>{t(m.no_history)}</p>
  return <ol className="[&>li+li]:border-t">
    {rounds.map(({ id, topic, deck, revealedAt, votes, result: { consensus, metrics } }, i) => {
      const range = metrics.minimum === null || metrics.maximum === null ? null
        : metrics.minimum === metrics.maximum ? null : `${metrics.minimum}–${metrics.maximum}`
      const details = [t(m.history_round, { count: rounds.length - i }), t(m.history_deck, { deck })]
      if (metrics.average !== null) details.push(t(m.history_average, { average: formatNumber(metrics.average) }))
      if (range) details.push(range)
      return <li key={id} className="grid grid-cols-[44px_minmax(0,1fr)] gap-3.5 py-4">
        <div className={cn(
          "grid h-11 place-items-center rounded-md border bg-secondary font-mono text-lg font-medium text-muted-foreground",
          consensus && "border-primary/40 bg-primary/12 text-primary",
        )} aria-label={consensus ? t(m.top_vote_value, { value: consensus.vote }) : t(m.no_consensus)}>{consensus?.vote ?? "—"}</div>
        <div className="grid min-w-0 gap-1">
          <div className="flex items-baseline justify-between gap-3">
            <strong className={cn("min-w-0 truncate text-sm font-medium", !topic && "text-muted-foreground")}>{topic || t(m.no_topic)}</strong>
            <time className="shrink-0 font-mono text-xs text-muted-foreground" dateTime={new Date(revealedAt).toISOString()}>{timeFormatter.format(revealedAt)}</time>
          </div>
          <p className={historyDetail}>{details.join(" · ")}</p>
          {votes.length
            ? <ul className="mt-1.5 flex flex-wrap gap-1">{votes.map((v) => <li key={v.deviceId}
              className="inline-flex h-[22px] items-baseline gap-1.5 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
              {v.name} <b className="font-mono text-xs font-semibold text-foreground">{v.vote}</b></li>)}</ul>
            : <p className={historyDetail}>{t(m.nobody_voted)}</p>}
        </div>
      </li>
    })}
  </ol>
}

function Profile({ self, onSave }: { self: RoomParticipant; onSave: (name: string, role: Role) => void }) {
  const t = useTranslate()
  const form = useForm({
    defaultValues: { name: self.name, role: self.role },
    onSubmitInvalid: focusFirstError,
    onSubmit: ({ value }) => onSave(value.name.trim(), value.role),
  })
  const triedSubmit = useStore(form.store, (state) => state.submissionAttempts > 0)
  return <form className="grid gap-4" noValidate onSubmit={(event) => {
    event.preventDefault()
    void form.handleSubmit()
  }}>
    <form.Field name="name" validators={{ onChange: requiredText }}>
      {(field) => <InputField label={t(m.your_name)} value={field.state.value} required
        error={fieldError(field.state.meta, triedSubmit, t(m.require_profile_name))} onBlur={field.handleBlur} onValueChange={field.handleChange} />}
    </form.Field>
    <form.Field name="role">
      {(field) => (
        <RadioGroup aria-label={t(m.room_role)} value={field.state.value} onValueChange={field.handleChange} className="grid gap-2">
          <RoleOption role="Voter" />
          <RoleOption role="Spectator" />
        </RadioGroup>
      )}
    </form.Field>
    <ActionButton type="submit" label={t(m.save)} />
  </form>
}

function RoomResults({ snapshot, result, delayMs }: {
  snapshot: RoomSnapshot
  result: NonNullable<RoomSnapshot["result"]>
  delayMs: number | null
}) {
  const t = useTranslate()
  const formatNumber = useNumberFormat()
  const { consensus, metrics, unanimity } = result
  const { frequencies, median } = distribution(snapshot)
  const range = metrics.minimum === null || metrics.maximum === null ? "—"
    : metrics.minimum === metrics.maximum ? metrics.minimum : `${metrics.minimum}–${metrics.maximum}`
  const chartDelay = (delayMs ?? 0) + 0.04
  const unanimityDelay = chartDelay + resultDuration
  return <section className={cn(surfaceClass, "overflow-hidden p-0")} aria-label={t(m.round_results)}>
    {unanimity && <motion.div
      className="relative flex items-center gap-2 overflow-hidden bg-accent px-6 py-3 font-semibold text-primary"
      style={{ "--unanimity-delay": `${unanimityDelay}s` } as CSSProperties}
      initial={delayMs === null ? false : { opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.22, delay: unanimityDelay, ease: easeOut }}
      role="status"><Icon name="check" /> {consensus && t(consensus.vote === 1 ? m.unanimous_one : m.unanimous_many, { count: consensus.vote })}
      {delayMs !== null && <span aria-hidden="true" className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(110deg,transparent_25%,currentColor_50%,transparent_75%)] motion-safe:block motion-safe:animate-shine" />}
    </motion.div>}
    <motion.div className={cn(
      "grid grid-cols-4 border-b [&>div]:px-6 [&>div]:py-5 [&>div+div]:border-l min-[761px]:max-[1100px]:[&>div]:px-3",
      "max-[760px]:grid-cols-2 max-[760px]:[&>div]:px-4 max-[760px]:[&>div]:py-3.5 max-[760px]:[&>div:nth-child(n+3)]:border-t max-[760px]:[&>div:nth-child(3)]:border-l-0",
    )} initial={delayMs === null ? false : resultStart}
      animate={entry} transition={{ duration: resultDuration, delay: delayMs ?? 0, ease: easeOut }}>
      <Metric label={t(m.top_vote)} value={consensus?.vote ?? "—"} caption={consensus ? t(metrics.count === 1 ? m.vote_count_one : m.vote_count_many, { count: consensus.inConsensus.length, total: metrics.count }) : t(m.no_consensus)} tone={consensus ? "accent" : "default"} />
      <Metric label={t(m.average)} value={formatNumber(metrics.average)} caption={t(m.points)} />
      <Metric label={t(m.median)} value={formatNumber(median)} caption={t(m.points)} />
      <Metric label={t(m.range)} value={range} caption={metrics.minimum !== metrics.maximum ? t(m.vote_range) : t(m.points)} />
    </motion.div>
    <motion.div className="px-14 pt-10 pb-[30px] max-[760px]:px-1.5 max-[760px]:py-4" initial={delayMs === null ? false : resultStart}
      animate={entry} transition={{ duration: resultDuration, delay: chartDelay, ease: easeOut }}>
      <ConsensusScale deck={deckCards(snapshot.deck)} counts={frequencies} top={consensus?.vote}
        growDelay={delayMs === null ? undefined : chartDelay + 0.08} />
    </motion.div>
  </section>
}
