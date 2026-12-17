import { createFileRoute, Link, redirect } from "@tanstack/react-router"
import { useForm, useStore } from "@tanstack/react-form"
import { useEffect, useState, type ReactNode } from "react"
import { ActionButton, AppHeader, avisar, Grade, Icon, InputField, larguraEntrada, MemberRow, painelEntrada, parDeCampos, RadioGroup, RoleOption, RoomCodeField, sobretitulo, StatusPill, textoAjuda, tituloEntrada } from "../components"
import { cn } from "../lib/utils"
import { ThemeButton } from "../components/theme-button"
import { normalizarCodigoSala } from "../domain/codigo-baralho"
import type { Papel } from "../domain/sala"
import { tentarCopiarConvite } from "../lib/entrada"
import { erroDoCampo, focarPrimeiroErro, obrigatorio } from "../lib/formulario"
import { consultarConvite } from "../lib/funcoes-sala"
import { usePrefs } from "../lib/prefs"
import { useRoom, useSalaConexao } from "../lib/use-sala-conexao"
import { SalaAtiva } from "../sala/sala-ativa"
import { estadoParticipante, iniciais } from "../sala/sala-modelo"

export const Route = createFileRoute("/s/$codigo")({
  loader: ({ params }) => {
    const codigo = normalizarCodigoSala(params.codigo)
    if (!codigo) return null
    if (params.codigo !== codigo) throw redirect({ to: "/s/$codigo", params: { codigo }, replace: true })
    return consultarConvite({ data: codigo })
  },
  component: Sala,
  pendingComponent: SalaPendente,
  errorComponent: () => <><AppHeader homeHref="/" actions={<ThemeButton />} /><ErroSala mensagem="Não foi possível consultar a sala. Confira sua conexão e tente novamente." /></>,
})

const cartaDoMonte = "h-[58px] w-11 rounded-[9px] border border-input bg-secondary"

type ConsultaConvite = Awaited<ReturnType<typeof consultarConvite>>
type Convite = Exclude<ConsultaConvite, "sala-expirada" | null>

function Sala() {
  const { codigo } = Route.useParams()
  const convite = Route.useLoaderData()
  const valido = normalizarCodigoSala(codigo)
  return valido ? <ConexaoSala key={valido} codigo={valido} convite={convite} /> :
    <EntradaSala><ErroSala mensagem="O código da sala deve ter 6 caracteres válidos. Confira o link e tente novamente." /></EntradaSala>
}

function ConexaoSala({ codigo, convite }: { codigo: string; convite: ConsultaConvite }) {
  useSalaConexao(codigo, convite === "sala-expirada")
  const { entrada, salaPerdida, salaExpirada, status, snapshot, entrarComo } = useRoom((estado) => estado)
  const aparelhoId = usePrefs((estado) => estado.aparelhoId)
  if (salaExpirada || convite === "sala-expirada") return <EntradaSala><SalaExpirada /></EntradaSala>
  if (salaPerdida || (entrada === "formulario" && !convite)) {
    return <EntradaSala><ErroSala mensagem="A sala não existe ou expirou. Confira o código ou crie uma nova sala." /></EntradaSala>
  }
  if (entrada === "formulario" && convite) {
    return <EntradaSala><FormularioConvite codigo={codigo} inicial={convite} entrarComo={entrarComo} /></EntradaSala>
  }
  const participante = snapshot?.participantes.find((p) => p.aparelhoId === aparelhoId)
  if (snapshot?.codigo === codigo && participante) {
    return <SalaAtiva snapshot={snapshot} eu={participante} />
  }
  if (snapshot?.codigo === codigo && status === "conectado") {
    return <EntradaSala><ErroSala mensagem="Você saiu da sala." /></EntradaSala>
  }
  return <SalaPendente nome={typeof convite === "object" ? convite?.nome : undefined} reconectando={status === "reconectando"} />
}

function EntradaSala({ children }: { children: ReactNode }) {
  return <div className="relative isolate min-h-svh [background:radial-gradient(40%_40%_at_50%_55%,var(--accent),transparent_70%),var(--background)]">
    <Grade className="[mask-image:radial-gradient(60%_60%_at_50%_50%,#000_10%,transparent_75%)]" />
    <AppHeader homeHref="/" actions={<ThemeButton />} />{children}
  </div>
}

function SalaPendente({ nome, reconectando = false }: { nome?: string; reconectando?: boolean }) {
  const { codigo } = Route.useParams()
  const codigoValido = normalizarCodigoSala(codigo)
  return (
    <EntradaSala>
      <main className="grid min-h-[calc(100svh-64px)] place-items-center px-4 py-6">
        <div className={cn(painelEntrada, "grid w-[min(100%,392px)] justify-items-center gap-6 px-5 py-[clamp(28px,6vw,44px)] text-center motion-safe:animate-connecting-in motion-reduce:animate-[fade-in_200ms_ease_220ms_both]")}>
          <div className="relative isolate grid h-[66px] w-[78px] place-items-center" aria-hidden="true">
            <span className={cn(cartaDoMonte, "absolute -z-10 -translate-x-[13px] -rotate-12")} />
            <span className={cn(cartaDoMonte, "absolute -z-10 translate-x-[13px] rotate-12")} />
            <span className={cn(cartaDoMonte, "grid place-items-center border-primary bg-primary text-[22px] text-primary-foreground")}><Icon name="spade" /></span>
          </div>
          <div className="max-w-full min-w-0 wrap-anywhere">
            <h1 className={cn(tituloEntrada, "text-[clamp(22px,5vw,27px)] leading-[1.1]")}><span role="status">{reconectando ? "Reconectando à sala…" : "Entrando na sala…"}</span></h1>
            {(nome || codigoValido) && <p className={cn(textoAjuda, "mt-2")}>{nome || `Sala ${codigoValido}`}</p>}
          </div>
          <div className="grid h-[3px] w-28 place-items-center overflow-hidden rounded-full bg-border" aria-hidden="true">
            <span className="h-full w-8 rounded-full bg-primary motion-safe:animate-connecting-sweep" />
          </div>
        </div>
      </main>
    </EntradaSala>
  )
}

function ErroSala({ mensagem }: { mensagem: string }) {
  return <main className={larguraEntrada}>
    <h1 className={tituloEntrada}>Sala indisponível</h1>
    <p className={cn(textoAjuda, "mt-2")} role="alert">{mensagem}</p>
    <Link to="/" className="mt-6 inline-block text-primary underline underline-offset-4">Voltar para o início</Link>
  </main>
}

function SalaExpirada() {
  return <ErroSala mensagem="Esta sala expirou." />
}

function FormularioConvite({ codigo, inicial, entrarComo }: {
  codigo: string
  inicial: Convite
  entrarComo: (identidade: { nome: string; papel: Papel }) => void
}) {
  const [convite, setConvite] = useState<ConsultaConvite>(inicial)
  const papelSalvo = usePrefs((estado) => estado.papel)
  const form = useForm({
    defaultValues: { nome: "", papel: papelSalvo },
    onSubmitInvalid: focarPrimeiroErro,
    onSubmit: ({ value }) => entrarComo({ nome: value.nome.trim(), papel: value.papel }),
  })
  const tentouEnviar = useStore(form.store, (estado) => estado.submissionAttempts > 0)
  useEffect(() => {
    let ativo = true
    const timer = setInterval(() => {
      void consultarConvite({ data: codigo }).then((atual) => {
        if (ativo) setConvite(atual)
      }).catch(() => {})
    }, 5_000)
    return () => { ativo = false; clearInterval(timer) }
  }, [codigo])


  if (convite === "sala-expirada") return <SalaExpirada />
  if (!convite) return <ErroSala mensagem="A sala não existe ou expirou." />
  const presentes = convite.participantes.filter((p) => !p.desconectado)
  const votantes = presentes.filter((p) => p.papel === "Votante")
  const votaram = votantes.filter((p) => p.votou).length
  return (
    <main className={cn(painelEntrada, "mx-auto mt-28 mb-14 grid min-h-[540px] w-[min(calc(100%-48px),980px)] grid-cols-[minmax(0,1fr)_380px] max-[800px]:mt-12 max-[800px]:grid-cols-1")}>
      <form className="flex flex-col gap-[22px] px-10 py-9 max-[540px]:p-6 [&_label]:leading-4" noValidate onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}>
        <div className="flex flex-col gap-2.5">
          <span className={sobretitulo}>Convite para a sala</span>
          <h1 className={cn(tituloEntrada, "text-[32px] leading-[1.1] tracking-[-0.035em]")}>Entre na estimativa do time.</h1>
          <div className="mt-1"><RoomCodeField code={codigo} onCopy={async () => {
            const ok = await tentarCopiarConvite(codigo)
            if (ok) avisar("sucesso", "Link copiado", "É só colar no chat do time.")
            else avisar("erro", "Não foi possível copiar", "Use o endereço desta página.")
            return ok
          }} /></div>
        </div>
        <div className={cn(parDeCampos, "gap-3.5")}>
          <InputField label="Nome da sala" value={convite.nome} readOnly />
          <form.Field name="nome" validators={{ onChange: obrigatorio("Digite seu nome para entrar.") }}>
            {(field) => <InputField label="Seu nome" required autoFocus autoComplete="nickname" value={field.state.value}
              error={erroDoCampo(field.state.meta, tentouEnviar)} onBlur={field.handleBlur} onValueChange={field.handleChange} />}
          </form.Field>
        </div>
        <div className="flex flex-col gap-2.5">
          <span id="papel-convite" className="text-[13px] leading-4 font-medium">Como você quer participar?</span>
          <form.Field name="papel">
            {(field) => (
              <RadioGroup aria-labelledby="papel-convite" value={field.state.value} onValueChange={field.handleChange} className={cn(parDeCampos, "gap-3")}>
                <RoleOption role="Votante" description="Vota nas estimativas. O voto fica oculto até revelar." icon={<Icon name="users" />} />
                <RoleOption role="Espectador" description="Acompanha as estimativas e participa da rodada sem votar." />
              </RadioGroup>
            )}
          </form.Field>
        </div>
        <ActionButton className="mt-1 w-full" size="lg" type="submit" icon={<Icon name="arrow-right" />} kbd="↵" label="Entrar na sala" />
        <p className={cn(textoAjuda, "text-center")}>Não é essa sala? <Link to="/criar" className="text-foreground underline underline-offset-[3px]">Criar uma nova</Link></p>
      </form>
      <aside className="flex flex-col gap-[18px] border-s bg-secondary px-8 py-9 max-[800px]:border-s-0 max-[800px]:border-t max-[540px]:p-6">
        <div className="flex items-center justify-between">
          <h2 className={sobretitulo}>Na sala agora</h2>
          <StatusPill label="ao vivo" />
        </div>
        <div>
          {presentes.map((p) => <MemberRow key={p.chave} name={p.nome}
            initials={iniciais(p.nome)} status={estadoParticipante(p)} />)}
          {!presentes.length && <p className={textoAjuda}>Ninguém conectado agora.</p>}
        </div>
        <div className="mt-auto flex flex-col gap-3 rounded-xl border bg-card p-4">
          <strong className="text-[13px] font-semibold">{convite.revelada ? "Cartas reveladas" : "Rodada em andamento"}</strong>
          <p className={textoAjuda}>
            {convite.revelada
              ? "Você pode votar na próxima rodada."
              : <>{votantes.length > 0 && `${votaram} de ${votantes.length} votaram. `}Você entra a tempo de votar nesta rodada.</>}
          </p>
        </div>
      </aside>
    </main>
  )
}
