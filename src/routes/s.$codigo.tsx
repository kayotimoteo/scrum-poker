import { createFileRoute, Link, redirect } from "@tanstack/react-router"
import { useEffect, useState, type FormEvent } from "react"
import { ActionButton, AppHeader, Icon, InputField, MemberRow, RadioGroup, RoleOption, RoomCodeField, StatusPill } from "../components"
import { ThemeButton } from "../components/theme-button"
import { normalizarCodigoSala } from "../domain/codigo-baralho"
import type { Papel } from "../domain/sala"
import { copiarConvite } from "../lib/entrada"
import { consultarConvite } from "../lib/funcoes-sala"
import { usePrefs } from "../lib/prefs"
import { useRoom, useSalaConexao } from "../lib/use-sala-conexao"

export const Route = createFileRoute("/s/$codigo")({
  loader: ({ params }) => {
    const codigo = normalizarCodigoSala(params.codigo)
    if (!codigo) return null
    if (params.codigo !== codigo) throw redirect({ to: "/s/$codigo", params: { codigo }, replace: true })
    return consultarConvite({ data: codigo })
  },
  component: Sala,
  errorComponent: () => <><AppHeader homeHref="/" actions={<ThemeButton />} /><ErroSala mensagem="Não foi possível consultar a sala. Confira sua conexão e tente novamente." /></>,
})

type Convite = NonNullable<Awaited<ReturnType<typeof consultarConvite>>>

function Sala() {
  const { codigo } = Route.useParams()
  const convite = Route.useLoaderData()
  const valido = normalizarCodigoSala(codigo)
  return (
    <div className="entry-invite">
      <AppHeader homeHref="/" actions={<ThemeButton />} />
      {valido ? <ConexaoSala key={valido} codigo={valido} convite={convite} /> :
        <ErroSala mensagem="O código da sala deve ter 6 caracteres válidos. Confira o link e tente novamente." />}
    </div>
  )
}

function ConexaoSala({ codigo, convite }: { codigo: string; convite: Convite | null }) {
  useSalaConexao(codigo)
  const { entrada, salaPerdida, status, snapshot, entrarComo } = useRoom((estado) => estado)
  const aparelhoId = usePrefs((estado) => estado.aparelhoId)
  if (salaPerdida || (entrada === "formulario" && !convite)) {
    return <ErroSala mensagem="A sala não existe ou expirou. Confira o código ou crie uma nova sala." />
  }
  if (entrada === "formulario" && convite) {
    return <FormularioConvite codigo={codigo} inicial={convite} entrarComo={entrarComo} />
  }
  const participante = snapshot?.participantes.find((p) => p.aparelhoId === aparelhoId)
  return (
    <main className="entry-create">
      {status === "reconectando" && <StatusPill tone="reconnecting" />}
      {status === "conectado" && snapshot?.codigo === codigo && participante ? (
        <>
          <h1>{snapshot.nome}</h1>
          <p className="entry-help mt-2">Sala {codigo} · {participante.nome} · {participante.papel}</p>
          <p className="mt-5 text-sm">Baralho de 1 a {snapshot.baralho} · {snapshot.participantes.length} na sala · {snapshot.rodada.revelada ? "Cartas reveladas" : "Rodada em andamento"}</p>
          <ul className="mt-4 list-inside list-disc text-sm">
            {snapshot.participantes.map((p) => <li key={p.aparelhoId}>{p.nome} · {p.papel}</li>)}
          </ul>
        </>
      ) : status !== "reconectando" && <p role="status">Conectando à sala…</p>}
    </main>
  )
}

function ErroSala({ mensagem }: { mensagem: string }) {
  return <main className="entry-create">
    <h1>Sala indisponível</h1>
    <p className="entry-help mt-2" role="alert">{mensagem}</p>
    <Link to="/" className="mt-6 inline-block text-primary underline underline-offset-4">Voltar para o início</Link>
  </main>
}

function FormularioConvite({ codigo, inicial, entrarComo }: {
  codigo: string
  inicial: Convite
  entrarComo: (identidade: { nome: string; papel: Papel }) => void
}) {
  const [convite, setConvite] = useState<Convite | null>(inicial)
  const [nome, setNome] = useState("")
  const papelSalvo = usePrefs((estado) => estado.papel)
  const [papel, setPapel] = useState(papelSalvo)
  const [aviso, setAviso] = useState("")
  useEffect(() => {
    let ativo = true
    const timer = setInterval(() => {
      void consultarConvite({ data: codigo }).then((atual) => {
        if (ativo) setConvite(atual)
      }).catch(() => {})
    }, 5_000)
    return () => { ativo = false; clearInterval(timer) }
  }, [codigo])

  function entrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!nome.trim()) {
      setAviso("Digite seu nome para entrar.")
      return
    }
    entrarComo({ nome, papel })
  }

  if (!convite) return <ErroSala mensagem="A sala não existe ou expirou." />
  const presentes = convite.participantes.filter((p) => !p.desconectado)
  const votantes = presentes.filter((p) => p.papel === "Votante")
  const votaram = votantes.filter((p) => p.votou).length
  return (
    <main className="entry-invite-card entry-panel">
      <form className="entry-invite-form" onSubmit={entrar}>
        <div className="flex flex-col gap-2.5">
          <span className="entry-eyebrow">Convite para a sala</span>
          <h1>Entre na estimativa do time.</h1>
          <div className="mt-1"><RoomCodeField code={codigo} onCopy={() => {
            void copiarConvite(codigo).then(() => setAviso("Link copiado."), () => setAviso("Não foi possível copiar. Use o endereço desta página."))
          }} /></div>
        </div>
        <div className="entry-field-pair gap-3.5">
          <InputField label="Nome da sala" value={convite.nome} readOnly />
          <InputField label="Seu nome" required autoFocus autoComplete="nickname" value={nome} onValueChange={setNome} />
        </div>
        <div className="flex flex-col gap-2.5">
          <span id="papel-convite" className="text-[13px] font-medium">Como você quer participar?</span>
          <RadioGroup aria-labelledby="papel-convite" value={papel} onValueChange={setPapel} className="entry-field-pair gap-3">
            <RoleOption role="Votante" description="Vota nas estimativas. O voto fica oculto até revelar." icon={<Icon name="users" />} />
            <RoleOption role="Espectador" description="Acompanha as estimativas e participa da rodada sem votar." />
          </RadioGroup>
        </div>
        <ActionButton className="mt-1 w-full" size="lg" type="submit" icon={<Icon name="arrow-right" />} kbd="↵" label="Entrar na sala" />
        {aviso && <p role="status" className="entry-help text-center">{aviso}</p>}
        <p className="entry-help text-center">Não é essa sala? <Link to="/criar" className="text-foreground underline underline-offset-[3px]">Criar uma nova</Link></p>
      </form>
      <aside className="entry-invite-aside">
        <div className="flex items-center justify-between">
          <h2 className="entry-eyebrow">Na sala agora</h2>
          <StatusPill label="ao vivo" />
        </div>
        <div>
          {presentes.map((p, indice) => <MemberRow key={indice} name={p.nome}
            initials={p.nome.trim().split(/\s+/).slice(0, 2).map((parte) => parte[0]).join("").toUpperCase()}
            status={p.papel === "Espectador" ? "spectator" : p.jaVolto ? "away" : p.tenhoDuvida ? "doubt" : p.votou ? "voted" : "waiting"} />)}
          {!presentes.length && <p className="entry-help">Ninguém conectado agora.</p>}
        </div>
        <div className="mt-auto flex flex-col gap-3 rounded-xl border bg-card p-4">
          <strong className="text-[13px] font-semibold">{convite.revelada ? "Cartas reveladas" : "Rodada em andamento"}</strong>
          <p className="entry-help">
            {convite.revelada
              ? "Você pode votar na próxima rodada."
              : <>{votantes.length > 0 && `${votaram} de ${votantes.length} votaram. `}Você entra a tempo de votar nesta rodada.</>}
          </p>
        </div>
      </aside>
    </main>
  )
}
