import { createFileRoute, Link } from "@tanstack/react-router"
import { useHotkey } from "@tanstack/react-hotkeys"
import { useEffect, useState, type FormEvent } from "react"
import { ActionButton, AppHeader, ConsensusScale, Icon, InputField, Metric, ParticipantTile, StatusPill } from "../components"
import { ThemeButton } from "../components/theme-button"
import { cartasDoBaralho, normalizarCodigoSala } from "../domain/codigo-baralho"
import { usePrefs, type UltimaSala } from "../lib/prefs"
import { obterSalaParaVoltar } from "../lib/use-sala-conexao"

export const Route = createFileRoute("/")({ component: Inicio })

const repositorio = "https://github.com/kayotimoteo/scrum-poker"

function Inicio() {
  const navigate = Route.useNavigate()
  const ultimaSala = usePrefs((estado) => estado.ultimaSala)
  const [salaDisponivel, setSalaDisponivel] = useState<UltimaSala | null>(null)
  const [digitando, setDigitando] = useState(false)
  const [codigo, setCodigo] = useState("")
  const [erro, setErro] = useState(false)
  const criar = () => void navigate({ to: "/criar" })

  useHotkey("N", criar)
  useEffect(() => {
    let ativo = true
    void obterSalaParaVoltar().then((sala) => { if (ativo) setSalaDisponivel(sala) })
    return () => { ativo = false }
  }, [ultimaSala])

  function entrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const canonico = normalizarCodigoSala(codigo)
    if (!canonico) {
      setErro(true)
      return
    }
    void navigate({ to: "/s/$codigo", params: { codigo: canonico } })
  }

  return (
    <div className="entry-home">
      <AppHeader center={<nav className="hidden gap-0.5 pl-6 md:flex" aria-label="Sobre o Scrum Poker">
        <ActionButton render={<a href="#como-funciona" />} nativeButton={false} tone="ghost" size="sm" label="Como funciona" />
        <ActionButton render={<a href={repositorio} />} nativeButton={false} tone="ghost" size="sm" label="Código aberto" />
      </nav>} actions={<>
        <ThemeButton />
        <ActionButton className="hidden sm:inline-flex" tone="secondary" size="sm" label="Entrar com código" onClick={() => {
          setDigitando(true)
          document.getElementById("codigo-sala")?.focus()
        }} />
        <ActionButton size="sm" label="Criar sala" onClick={criar} />
      </>} />
      <main className="entry-landing">
        <section className="entry-hero">
          <span className="inline-flex h-[30px] items-center gap-2.5 self-start rounded-full border border-input bg-card px-3 font-mono text-xs text-muted-foreground">
            <span className="entry-led size-[7px] rounded-full bg-success" />Tempo real via SSE · sem cadastro
          </span>
          <h1>Estimativas honestas.<br /><span className="text-muted-foreground">Decisões em minutos.</span></h1>
          <p id="como-funciona" tabIndex={-1}>Os votos ficam ocultos até a revelação, então ninguém vai na onda do mais sênior. Crie uma sala, mande o link e o time estima junto.</p>
          <div className="flex flex-wrap gap-3">
            <ActionButton size="lg" label="Criar uma nova sala" icon={<Icon name="plus" />} kbd="N" onClick={criar} />
            <ActionButton size="lg" tone="secondary" label="Entrar com código" icon={<Icon name="arrow-right" />} onClick={() => {
              setDigitando(true)
              document.getElementById("codigo-sala")?.focus()
            }} />
          </div>
          {digitando && <form onSubmit={entrar} className="flex max-w-96 flex-wrap items-end gap-2">
            <InputField className="min-w-40 flex-1" id="codigo-sala" label="Código da sala" value={codigo} placeholder="ABC234"
              autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-invalid={erro}
              aria-describedby={erro ? "codigo-erro" : undefined}
              onValueChange={(valor) => { setCodigo(valor.toUpperCase()); setErro(false) }} />
            <ActionButton label="Entrar" type="submit" className="h-11" />
            {erro && <span id="codigo-erro" className="w-full text-sm text-destructive" role="alert">Digite um código válido de 6 caracteres.</span>}
          </form>}
          {salaDisponivel && salaDisponivel.codigo === ultimaSala?.codigo && (
            <Link className="self-start text-sm text-primary underline-offset-4 hover:underline" to="/s/$codigo"
              params={{ codigo: salaDisponivel.codigo }}>Voltar para a sala {salaDisponivel.codigo}</Link>
          )}
        </section>
        <ExemploResultado />
        <footer className="entry-home-footer text-muted-foreground">
          <div className="entry-facts">
            <div><strong>0</strong>cadastros ou senhas</div>
            <div><strong>1 link</strong>para o time inteiro</div>
            <div><strong>100%</strong>código aberto</div>
          </div>
          <div className="flex flex-wrap gap-x-[18px] gap-y-2 font-mono text-xs">
            <span>Construído com</span><span>TanStack Start</span><span>Bun</span><span>SQLite</span><span>TypeScript</span>
          </div>
        </footer>
      </main>
    </div>
  )
}

function ExemploResultado() {
  return (
    <section className="entry-example entry-panel" aria-label="Exemplo de resultado de uma rodada">
      <div className="flex min-h-[52px] flex-wrap items-center gap-3 border-b px-[18px] py-2">
        <span className="text-sm font-semibold tracking-[-0.01em]">Sprint 42 · Checkout</span>
        <StatusPill label="Cartas reveladas" tone="done" />
        <span className="ml-auto font-mono text-xs text-muted-foreground">AZ3KP9</span>
      </div>
      <div className="grid grid-cols-2 border-b sm:grid-cols-4 [&>div]:px-5 [&>div]:py-[18px] sm:[&>div:not(:last-child)]:border-r">
        <div><Metric label="Mais votado" caption="3 de 6 votos" tone="accent" value="5" /></div>
        <div><Metric label="Média" caption="pontos" value="6,5" /></div>
        <div><Metric label="Mediana" caption="pontos" value="5" /></div>
        <div><Metric label="Consenso" caption="no valor 5" value="50%" /></div>
      </div>
      <div className="px-[30px] pt-[26px] pb-3.5">
        <ConsensusScale deck={cartasDoBaralho(13)} counts={{ 3: 1, 5: 3, 8: 1, 13: 1 }} top={5} />
      </div>
      <div className="grid gap-2.5 px-[18px] pt-2 pb-[18px] sm:grid-cols-3">
        <ParticipantTile name="Ana" initials="AN" state="revealed" value={5} flag="consensus" />
        <ParticipantTile name="Diego" initials="DI" state="revealed" value={13} flag="outlier" />
        <ParticipantTile name="Rafa" initials="RA" state="revealed" value={3} flag="outlier" />
      </div>
    </section>
  )
}
