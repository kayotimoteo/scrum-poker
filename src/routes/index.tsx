import { createFileRoute, Link } from "@tanstack/react-router"
import { useHotkey } from "@tanstack/react-hotkeys"
import { useForm } from "@tanstack/react-form"
import { useEffect, useState } from "react"
import { ActionButton, AppHeader, ConsensusScale, Grade, Icon, InputField, Metric, painelEntrada, ParticipantTile, StatusPill } from "../components"
import { cn } from "../lib/utils"
import { ThemeButton } from "../components/theme-button"
import { cartasDoBaralho, normalizarCodigoSala } from "../domain/codigo-baralho"
import { erroDoCampo, focarPrimeiroErro } from "../lib/formulario"
import { usePrefs, type UltimaSala } from "../lib/prefs"
import { obterSalaParaVoltar } from "../lib/use-sala-conexao"

export const Route = createFileRoute("/")({ component: Inicio })

const repositorio = "https://github.com/kayotimoteo/scrum-poker"

function Inicio() {
  const navigate = Route.useNavigate()
  const ultimaSala = usePrefs((estado) => estado.ultimaSala)
  const [salaDisponivel, setSalaDisponivel] = useState<UltimaSala | null>(null)
  const [digitando, setDigitando] = useState(false)
  const criar = () => void navigate({ to: "/criar" })
  const entrarComCodigo = () => setDigitando(true)

  useHotkey("N", criar)
  useEffect(() => {
    let ativo = true
    void obterSalaParaVoltar().then((sala) => { if (ativo) setSalaDisponivel(sala) })
    return () => { ativo = false }
  }, [ultimaSala])

  const form = useForm({
    defaultValues: { codigo: "" },
    onSubmitInvalid: focarPrimeiroErro,
    onSubmit: ({ value }) => {
      const canonico = normalizarCodigoSala(value.codigo)
      if (canonico) void navigate({ to: "/s/$codigo", params: { codigo: canonico } })
    },
  })

  return (
    <div className="relative isolate min-h-svh [background:radial-gradient(45%_55%_at_74%_42%,var(--accent),transparent_70%),var(--background)]">
      <Grade className="[background-position:-1px_-1px] [mask-image:radial-gradient(70%_70%_at_70%_40%,#000_20%,transparent_75%)]" />
      <AppHeader className="px-[max(24px,calc((100%-1320px)/2))] max-[540px]:px-6 min-[1368px]:ps-[calc((100%-1320px)/2+4px)]" center={<nav className="hidden gap-0.5 pl-6 md:flex" aria-label="Sobre o Scrum Poker">
        <ActionButton render={<a href={repositorio} />} nativeButton={false} tone="ghost" size="sm" label="GitHub" />
      </nav>} actions={<>
        <ThemeButton />
        <ActionButton className="hidden sm:inline-flex" tone="secondary" size="sm" label="Entrar com código" onClick={entrarComCodigo} />
        <ActionButton size="sm" label="Criar sala" onClick={criar} />
      </>} />
      <main className="mx-auto grid min-h-[calc(100svh-64px)] w-[min(calc(100%-48px),1320px)] grid-cols-[minmax(0,600fr)_minmax(0,680fr)] grid-rows-[1fr_auto] items-center gap-x-9 gap-y-12 pt-[60px] pb-14 max-[1100px]:grid-cols-1 max-[1100px]:grid-rows-[auto] min-[1368px]:grid-cols-[minmax(0,600px)_minmax(0,680px)] min-[1368px]:ps-1">
        <section className="flex flex-col gap-7 text-center">
          <span className="inline-flex h-[30px] items-center gap-2.5 self-center rounded-full border border-input bg-card px-3 font-mono text-xs text-muted-foreground">
            <span className="size-[7px] animate-led motion-reduce:animate-none rounded-full bg-success" />Tempo real via SSE · sem cadastro
          </span>
          <h1 className="text-[clamp(34px,4.17vw,60px)] leading-[1.06] font-medium tracking-[-0.045em]">Estimativas rápidas.<br /><span className="text-muted-foreground">Decisões em minutos.</span></h1>
          <div className="flex flex-wrap justify-center gap-3">
            <ActionButton size="lg" label="Criar uma nova sala" icon={<Icon name="plus" />} kbd="N" onClick={criar} />
            <ActionButton size="lg" tone="secondary" label="Entrar com código" icon={<Icon name="arrow-right" />} onClick={entrarComCodigo}
              aria-expanded={digitando} aria-controls={digitando ? "entrar-com-codigo" : undefined} />
          </div>
          {digitando && <div id="entrar-com-codigo" className="grid w-full max-w-96 grid-rows-[1fr] self-center motion-safe:animate-code-open motion-reduce:animate-[fade-in_160ms_ease]"><form noValidate onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }} className="flex min-h-0 flex-wrap items-start gap-2 overflow-clip text-left [overflow-clip-margin:6px] motion-safe:animate-code-content">
            {/* O erro de código só aparece ao enviar e some ao voltar a digitar: um código pela metade não é erro. */}
            <form.Field name="codigo" validators={{
              onSubmit: ({ value }) => normalizarCodigoSala(value) ? undefined : "O código tem 6 letras ou números, como ABC234.",
            }}>
              {(field) => <InputField className="min-w-40 flex-1" id="codigo-sala" label="Código da sala" value={field.state.value} placeholder="ABC234"
                autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false}
                error={erroDoCampo(field.state.meta, true)} onBlur={field.handleBlur}
                onValueChange={(valor) => field.handleChange(valor.toUpperCase())} />}
            </form.Field>
            <ActionButton label="Entrar" type="submit" className="mt-7 h-11" />
          </form></div>}
          {/* A consulta da sala termina depois da primeira pintura: a linha fica reservada para o link
              entrar só com opacidade, sem empurrar o hero (centralizado) nem o exemplo abaixo. */}
          <div className="flex min-h-5 justify-center">
            {salaDisponivel && salaDisponivel.codigo === ultimaSala?.codigo && (
              <Link className="animate-fade-in text-sm text-primary underline-offset-4 hover:underline" to="/s/$codigo"
                params={{ codigo: salaDisponivel.codigo }}>Voltar para a sala {salaDisponivel.codigo}</Link>
            )}
          </div>
        </section>
        <ExemploResultado />
        <footer className="col-span-full grid w-[min(100%,580px)] gap-[18px] justify-self-center border-t pt-[22px] text-center text-muted-foreground">
          <div className="grid grid-cols-2 justify-self-center text-[13px] *:px-7 max-[540px]:*:px-3 [&>div+div]:border-s">
            <div><strong className={fato}>0</strong>cadastros ou senhas</div>
            <div><strong className={fato}>1 link</strong>para o time inteiro</div>
          </div>
          <div className="flex flex-wrap justify-center gap-x-[18px] gap-y-2 font-mono text-xs">
            <span>Construído com</span><span>TanStack Start</span><span>Bun</span><span>SQLite</span><span>TypeScript</span>
          </div>
        </footer>
      </main>
    </div>
  )
}

const fato = "block text-[22px] leading-[1.35] font-medium tracking-[-0.03em] text-foreground"

function ExemploResultado() {
  return (
    <section className={cn(painelEntrada, "max-[1100px]:max-w-[680px]")} aria-label="Exemplo de resultado de uma rodada">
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
