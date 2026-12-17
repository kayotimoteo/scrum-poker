import { useState, type ReactNode } from "react"
import {
  ActionButton, AppHeader, AwayToggle, ConsensusScale, Icon, InputField, Kbd, MemberRow,
  Metric, MuteToggle, ParticipantTile, RadioGroup, RoleOption, RoomCodeField, SegmentOption,
  StatusPill, StatusToggle, TopicField, VoteKey, VoteProgress,
} from "../components"
import { icons } from "../components/icon"
import { DECKS, deckCards } from "../domain/deck-code"

const deck = deckCards(13)
const sampleCounts = { 3: 1, 5: 3, 8: 1, 13: 1 }
const topic = "PAY-482 · Credit card installments"

export function ComponentGallery() {
  return (
    <main className="grid items-start xl:grid-cols-2">
      <ThemeGallery theme="tech" />
      <ThemeGallery theme="tech-light" />
    </main>
  )
}

function GallerySection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 rounded-xl border p-4 sm:p-6">
      <h2 className="font-mono text-xs text-muted-foreground">{title}</h2>
      {children}
    </section>
  )
}

function ThemeGallery({ theme }: { theme: "tech" | "tech-light" }) {
  const [role, setRole] = useState("Voter")
  const [deckMax, setDeckMax] = useState(13)
  const [vote, setVote] = useState(5)
  const [topicValue, setTopicValue] = useState(topic)
  const [hasQuestion, setQuestion] = useState(false)
  const [away, setAway] = useState(true)
  const [muted, setMuted] = useState(false)
  const [showDisconnected, setShowDisconnected] = useState(true)
  const [copyMessage, setCopyMessage] = useState("")

  async function copyLink(code: string) {
    try {
      await navigator.clipboard.writeText(new URL(`/s/${code}`, window.location.origin).href)
      setCopyMessage("Link copied")
      return true
    } catch {
      setCopyMessage("Couldn't copy the link")
      return false
    }
  }

  return (
    <div data-theme={theme} className="min-w-0 bg-background text-foreground">
      <AppHeader center={<span className="hidden truncate sm:inline">Sprint 42 · Checkout</span>}
        actions={<MuteToggle pressed={muted} onPressedChange={setMuted} />} />
      <div className="grid gap-4 p-4 sm:p-6">
        <h1 className="text-xl font-semibold">{theme}</h1>
        <GallerySection title="ActionButton · Kbd · Icon">
          <div className="flex flex-wrap items-center gap-3">
            {(["primary", "secondary", "ghost"] as const).map(tone => (
              <ActionButton key={tone} tone={tone} label="Reveal" kbd="R" icon={<Icon name="eye" />} />
            ))}
            <ActionButton size="sm" tone="secondary" label="Leave" icon={<Icon name="sign-out" />} />
            <ActionButton size="lg" label="New round" icon={<Icon name="refresh" />} kbd="N" />
            <ActionButton size="icon" tone="ghost" aria-label="Theme" icon={<Icon name={theme === "tech" ? "sun" : "moon"} />} />
            <ActionButton disabled label="Reveal" />
            <Kbd>Esc</Kbd>
          </div>
          <div className="flex flex-wrap gap-2 text-base">
            {(Object.keys(icons) as Array<keyof typeof icons>).map(name => <span key={name} title={name}><Icon name={name} /></span>)}
          </div>
        </GallerySection>
        <GallerySection title="RoomCodeField · InputField">
          <div><RoomCodeField code="abc234" onCopy={copyLink} /> <span role="status" className="text-xs">{copyMessage}</span></div>
          <InputField label="Your name" defaultValue="Kayo" hint="Everyone in the room can see it." />
          <InputField label="Room name" placeholder="Sprint 42 · Checkout" />
          <InputField label="Your name · focused" defaultValue="Kayo" className="[&_input]:border-primary [&_input]:ring-3 [&_input]:ring-accent" />
        </GallerySection>
        <GallerySection title="RoleOption · SegmentOption">
          <RadioGroup aria-label="Role" value={role} onValueChange={setRole} className="flex flex-wrap gap-2.5">
            <RoleOption role="Voter" />
            <RoleOption role="Spectator" />
          </RadioGroup>
          <RadioGroup aria-label="Deck" value={deckMax} onValueChange={setDeckMax} className="flex gap-1 rounded-md border border-input bg-secondary p-1">
            {DECKS.map(max => <SegmentOption key={max} value={max} label={max} caption={`${deckCards(max).length} cards`} />)}
          </RadioGroup>
        </GallerySection>
        <GallerySection title="VoteKey · StatusToggle · AwayToggle · MuteToggle">
          {(["lg", "md", "sm"] as const).map(size => (
            <div key={size} className="flex flex-wrap gap-2.5 pt-1">
              {[3, 5, 8].map((value, index) => (
                <VoteKey key={value} size={size} value={value} shortcut={String(index + 3)} selected={vote === value} disabled={value === 8} onSelectedChange={selected => setVote(selected ? value : 0)} />
              ))}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <StatusToggle pressed={hasQuestion} onPressedChange={setQuestion} />
            <StatusToggle pressed={!hasQuestion} onPressedChange={pressed => setQuestion(!pressed)} />
            <StatusToggle kind="away" pressed={away} onPressedChange={setAway} />
            <StatusToggle kind="away" pressed={!away} onPressedChange={pressed => setAway(!pressed)} />
            <MuteToggle pressed={!muted} onPressedChange={pressed => setMuted(!pressed)} />
          </div>
          <AwayToggle checked={away} onCheckedChange={setAway} />
          <AwayToggle checked={!away} onCheckedChange={checked => setAway(!checked)} />
        </GallerySection>
        <GallerySection title="ParticipantTile · MemberRow">
          <div className="grid grid-cols-2 gap-3">
            <ParticipantTile state="voted" name="Kayo" initials="KT" you />
            <ParticipantTile state="pending" name="Ana" initials="AN" />
            <ParticipantTile state="hasQuestion" name="Bruna" initials="BR" />
            <ParticipantTile state="away" name="Diego" initials="DI" />
            <ParticipantTile state="disconnected" name="Lucas" initials="LU" />
            <ParticipantTile state="revealed" name="Rafa" initials="RA" value={8} />
            <ParticipantTile state="revealed" name="Ana" initials="AN" value={5} flag="consensus" />
            <ParticipantTile state="revealed" name="Diego" initials="DI" value={13} flag="outlier" />
          </div>
          <div>
            <MemberRow status="voted" name="Kayo" initials="KT" />
            <MemberRow status="pending" name="Ana" initials="AN" />
            <MemberRow status="hasQuestion" name="Bruna" initials="BR" />
            <MemberRow status="away" name="Diego" initials="DI" />
            <MemberRow status="spectator" name="Marina" initials="MA" />
            {showDisconnected && <MemberRow status="disconnected" name="Lucas" initials="LU" onRemove={() => setShowDisconnected(false)} />}
          </div>
        </GallerySection>
        <GallerySection title="Metric · ConsensusScale · VoteProgress">
          <div className="flex gap-8">
            <Metric label="Top vote" value={5} caption="3 of 6 votes" tone="accent" />
            <Metric label="Average" value="6.5" caption="points" />
          </div>
          <ConsensusScale deck={deck} counts={sampleCounts} top={5} />
          <ConsensusScale deck={deck} counts={{ 5: 6, 8: 6 }} />
          <div className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 7 }, (_, count) => <VoteProgress key={count} count={count} total={6} />)}
          </div>
        </GallerySection>
        <GallerySection title="TopicField · StatusPill">
          <TopicField mode="edit" label="Topic · paste a link or enter a name" value={topicValue} meta="linear.app" onValueChange={setTopicValue} />
          <TopicField mode="read" label="Topic · set by Marina" value={topic} meta="linear.app ↗" href="https://linear.app" />
          <div className="flex flex-wrap gap-2.5">
            <StatusPill label="Voting open" />
            <StatusPill tone="pending" label="Pending votes" />
            <StatusPill tone="done" label="Cards revealed" />
            <StatusPill tone="reconnecting" />
          </div>
        </GallerySection>
      </div>
    </div>
  )
}
