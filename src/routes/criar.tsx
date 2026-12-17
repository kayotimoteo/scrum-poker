import { createFileRoute } from "@tanstack/react-router"
import { useEffect, useState, type FormEvent } from "react"
import { ActionButton, AppHeader, Icon, InputField, RadioGroup, SegmentOption, VoteKey } from "../components"
import { ThemeButton } from "../components/theme-button"
import { cartasDoBaralho, type Baralho } from "../domain/codigo-baralho"
import { copiarConvite, preencherCriacao } from "../lib/entrada"
import { criarSala } from "../lib/funcoes-sala"
import { prefs } from "../lib/prefs"

export const Route = createFileRoute("/criar")({ component: CriarSala })

const limites: readonly Baralho[] = [8, 13, 20, 40, 100]

function CriarSala() {
  const navigate = Route.useNavigate()
  const [dados, setDados] = useState(() => preencherCriacao(prefs.getInitialState()))
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")
  useEffect(() => {
    prefs.getState().inicializar()
    setDados(preencherCriacao(prefs.getState()))
    document.getElementById("nova-sala-nome")?.focus()
  }, [])

  async function criar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (enviando) return
    const nomeSala = dados.nomeSala.trim()
    const nome = dados.nome.trim()
    if (!nomeSala || !nome) {
      setErro("Preencha o nome da sala e o seu nome.")
      return
    }
    setEnviando(true)
    setErro("")
    const { baralho, papel } = dados
    try {
      const aparelhoId = prefs.getState().inicializar()
      const codigo = await criarSala({ data: { nome: nomeSala, baralho, criador: { aparelhoId, nome, papel } } })
      prefs.getState().atualizar({ nome, papel, ultimoNomeSala: nomeSala, ultimoBaralho: baralho,
        ultimaSala: { codigo, nome: nomeSala, baralho, itemEmDiscussao: "" } })
      void copiarConvite(codigo).catch(() => {})
      await navigate({ to: "/s/$codigo", params: { codigo } })
    } catch {
      setErro("Não foi possível criar a sala. Tente novamente.")
      setEnviando(false)
    }
  }

  return (
    <>
      <AppHeader homeHref="/" actions={<ThemeButton />} />
      <main className="entry-create">
        <h1>Nova sala</h1>
        <p className="entry-help entry-create-intro mt-2">Dê um nome, escolha o baralho e mande o link para o time.</p>
        <form onSubmit={criar}>
          <div className="entry-field-pair mt-9 gap-4">
            <InputField id="nova-sala-nome" label="Nome da sala" required value={dados.nomeSala} disabled={enviando}
              onValueChange={(nomeSala) => setDados((atual) => ({ ...atual, nomeSala }))} />
            <InputField label="Seu nome" autoComplete="nickname" required value={dados.nome} disabled={enviando}
              onValueChange={(nome) => setDados((atual) => ({ ...atual, nome }))} />
          </div>
          <section aria-labelledby="baralho-label" className="mt-10 flex flex-col gap-3.5">
            <div className="flex items-baseline justify-between text-sm">
              <span id="baralho-label" className="font-medium">Baralho</span>
              <span className="text-muted-foreground"><b className="font-medium text-primary">1 a {dados.baralho}</b> · {cartasDoBaralho(dados.baralho).length} cartas</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {cartasDoBaralho(8).filter((carta) => carta < 8).map((carta) => (
                <VoteKey key={carta} value={carta} shortcut="" size="md" preview />
              ))}
              {limites.map((carta) => <VoteKey key={carta} value={carta} shortcut="" size="md"
                label={`Baralho de 1 a ${carta}`} selected={dados.baralho === carta} subdued={carta > dados.baralho}
                disabled={enviando}
                onSelectedChange={() => setDados((atual) => ({ ...atual, baralho: carta }))} />)}
            </div>
            <p className="entry-help">Clique na carta mais alta que o time poderá usar. Muitos times param no 13 e quebram o que passar disso.</p>
          </section>
          <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span id="papel-criacao" className="text-sm font-medium">Na sala, você vai</span>
              <span className="entry-help">O Espectador acompanha a rodada sem votar.</span>
            </div>
            <RadioGroup aria-labelledby="papel-criacao" disabled={enviando} value={dados.papel}
              onValueChange={(papel) => setDados((atual) => ({ ...atual, papel }))} className="inline-flex gap-0.5 rounded-md border bg-secondary p-[3px]">
              <SegmentOption value="Votante" label="Votante" compact />
              <SegmentOption value="Espectador" label="Espectador" compact />
            </RadioGroup>
          </div>
          <footer className="mt-9 flex flex-wrap items-center justify-between gap-4 border-t pt-6">
            <span className="entry-help">Dá para trocar o baralho entre rodadas.</span>
            <ActionButton size="lg" type="submit" label={enviando ? "Criando sala…" : "Criar sala e copiar link"} icon={<Icon name="plus" />} kbd="↵" disabled={enviando} />
          </footer>
          {erro && <p role="alert" className="mt-4 text-sm text-destructive">{erro}</p>}
        </form>
      </main>
    </>
  )
}
