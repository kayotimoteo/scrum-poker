import { useState, type ReactNode } from "react"
import {
  ActionButton, AppHeader, AwayToggle, ConsensusScale, Icon, InputField, Kbd, MemberRow,
  Metric, MuteToggle, ParticipantTile, RadioGroup, RoleOption, RoomCodeField, SegmentOption,
  StatusPill, StatusToggle, TopicField, VoteKey, VoteProgress,
} from "../components"
import { icons } from "../components/icon"
import { BARALHOS, cartasDoBaralho } from "../domain/codigo-baralho"

const deck = cartasDoBaralho(13)
const sampleCounts = { 3: 1, 5: 3, 8: 1, 13: 1 }
const topic = "PAY-482 · Parcelamento no cartão de crédito"

export function Componentes() {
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
  const [role, setRole] = useState("Votante")
  const [deckMax, setDeckMax] = useState(13)
  const [vote, setVote] = useState(5)
  const [topicValue, setTopicValue] = useState(topic)
  const [tenhoDuvida, setTenhoDuvida] = useState(false)
  const [jaVolto, setJaVolto] = useState(true)
  const [muted, setMuted] = useState(false)
  const [showDisconnected, setShowDisconnected] = useState(true)
  const [copyMessage, setCopyMessage] = useState("")

  async function copyLink(code: string) {
    try {
      await navigator.clipboard.writeText(new URL(`/s/${code}`, window.location.origin).href)
      setCopyMessage("Link copiado")
      return true
    } catch {
      setCopyMessage("Não foi possível copiar o link")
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
              <ActionButton key={tone} tone={tone} label="Revelar" kbd="R" icon={<Icon name="eye" />} />
            ))}
            <ActionButton size="sm" tone="secondary" label="Sair" icon={<Icon name="sign-out" />} />
            <ActionButton size="lg" label="Nova rodada" icon={<Icon name="refresh" />} kbd="N" />
            <ActionButton size="icon" tone="ghost" aria-label="Tema" icon={<Icon name={theme === "tech" ? "sun" : "moon"} />} />
            <ActionButton disabled label="Revelar" />
            <Kbd>Esc</Kbd>
          </div>
          <div className="flex flex-wrap gap-2 text-base">
            {(Object.keys(icons) as Array<keyof typeof icons>).map(name => <span key={name} title={name}><Icon name={name} /></span>)}
          </div>
        </GallerySection>
        <GallerySection title="RoomCodeField · InputField">
          <div><RoomCodeField code="abc234" onCopy={copyLink} /> <span role="status" className="text-xs">{copyMessage}</span></div>
          <InputField label="Seu nome" defaultValue="Kayo" hint="Aparece para todos na sala." />
          <InputField label="Nome da sala" placeholder="Sprint 42 · Checkout" />
          <InputField label="Seu nome · foco" defaultValue="Kayo" className="[&_input]:border-primary [&_input]:ring-3 [&_input]:ring-accent" />
        </GallerySection>
        <GallerySection title="RoleOption · SegmentOption">
          <RadioGroup aria-label="Papel" value={role} onValueChange={setRole} className="flex flex-wrap gap-2.5">
            <RoleOption role="Votante" />
            <RoleOption role="Espectador" />
          </RadioGroup>
          <RadioGroup aria-label="Baralho" value={deckMax} onValueChange={setDeckMax} className="flex gap-1 rounded-md border border-input bg-secondary p-1">
            {BARALHOS.map(max => <SegmentOption key={max} value={max} label={max} caption={`${cartasDoBaralho(max).length} cartas`} />)}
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
            <StatusToggle pressed={tenhoDuvida} onPressedChange={setTenhoDuvida} />
            <StatusToggle pressed={!tenhoDuvida} onPressedChange={pressed => setTenhoDuvida(!pressed)} />
            <StatusToggle kind="jaVolto" pressed={jaVolto} onPressedChange={setJaVolto} />
            <StatusToggle kind="jaVolto" pressed={!jaVolto} onPressedChange={pressed => setJaVolto(!pressed)} />
            <MuteToggle pressed={!muted} onPressedChange={pressed => setMuted(!pressed)} />
          </div>
          <AwayToggle checked={jaVolto} onCheckedChange={setJaVolto} />
          <AwayToggle checked={!jaVolto} onCheckedChange={checked => setJaVolto(!checked)} />
        </GallerySection>
        <GallerySection title="ParticipantTile · MemberRow">
          <div className="grid grid-cols-2 gap-3">
            <ParticipantTile state="voted" name="Kayo" initials="KT" you />
            <ParticipantTile state="pendente" name="Ana" initials="AN" />
            <ParticipantTile state="tenhoDuvida" name="Bruna" initials="BR" />
            <ParticipantTile state="jaVolto" name="Diego" initials="DI" />
            <ParticipantTile state="disconnected" name="Lucas" initials="LU" />
            <ParticipantTile state="revealed" name="Rafa" initials="RA" value={8} />
            <ParticipantTile state="revealed" name="Ana" initials="AN" value={5} flag="consensus" />
            <ParticipantTile state="revealed" name="Diego" initials="DI" value={13} flag="outlier" />
          </div>
          <div>
            <MemberRow status="voted" name="Kayo" initials="KT" />
            <MemberRow status="pendente" name="Ana" initials="AN" />
            <MemberRow status="tenhoDuvida" name="Bruna" initials="BR" />
            <MemberRow status="jaVolto" name="Diego" initials="DI" />
            <MemberRow status="espectador" name="Marina" initials="MA" />
            {showDisconnected && <MemberRow status="disconnected" name="Lucas" initials="LU" onRemove={() => setShowDisconnected(false)} />}
          </div>
        </GallerySection>
        <GallerySection title="Metric · ConsensusScale · VoteProgress">
          <div className="flex gap-8">
            <Metric label="Mais votado" value={5} caption="3 de 6 votos" tone="accent" />
            <Metric label="Média" value="6,5" caption="pontos" />
          </div>
          <ConsensusScale deck={deck} counts={sampleCounts} top={5} />
          <ConsensusScale deck={deck} counts={{ 5: 6, 8: 6 }} />
          <div className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 7 }, (_, count) => <VoteProgress key={count} count={count} total={6} />)}
          </div>
        </GallerySection>
        <GallerySection title="TopicField · StatusPill">
          <TopicField mode="edit" label="Item em discussão · cole um link ou escreva o nome" value={topicValue} meta="linear.app" onValueChange={setTopicValue} />
          <TopicField mode="read" label="Item em discussão · definido por Marina" value={topic} meta="linear.app ↗" href="https://linear.app" />
          <div className="flex flex-wrap gap-2.5">
            <StatusPill label="Votação aberta" />
            <StatusPill tone="pendente" label="Votos pendentes" />
            <StatusPill tone="done" label="Cartas reveladas" />
            <StatusPill tone="reconnecting" />
          </div>
        </GallerySection>
      </div>
    </div>
  )
}
