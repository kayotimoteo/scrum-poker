import { useForm, useStore } from "@tanstack/react-form"
import { createFileRoute } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { ActionButton, AppHeader, avisar, FieldError, Icon, InputField, larguraEntrada, parDeCampos, RadioGroup, SegmentOption, textoAjuda, tituloEntrada, VoteKey } from "../components"
import { cn } from "../lib/utils"
import { ThemeButton } from "../components/theme-button"
import { BARALHOS, cartasDoBaralho } from "../domain/codigo-baralho"
import { preencherCriacao, tentarCopiarConvite } from "../lib/entrada"
import { erroDoCampo, focarPrimeiroErro, obrigatorio } from "../lib/formulario"
import { criarSala } from "../lib/funcoes-sala"
import { prefs } from "../lib/prefs"

export const Route = createFileRoute("/criar")({ component: CriarSala })


/**
 * As preferências vêm do localStorage, que só existe no navegador. Até lê-las, a tela mostra
 * o esqueleto do formulário em vez de valores padrão que trocariam logo em seguida.
 */
function CriarSala() {
  const [inicial, setInicial] = useState<ReturnType<typeof preencherCriacao> | null>(null)
  useEffect(() => {
    prefs.getState().inicializar()
    setInicial(preencherCriacao(prefs.getState()))
  }, [])

  return (
    <>
      <AppHeader homeHref="/" actions={<ThemeButton />} />
      <main className={larguraEntrada}>
        <h1 className={tituloEntrada}>Nova sala</h1>
        <p className={cn(textoAjuda, "mt-2 text-[15px] leading-normal")}>Dê um nome, escolha o baralho e mande o link para o time.</p>
        {inicial ? <FormularioCriacao inicial={inicial} /> : <EsqueletoCriacao />}
      </main>
    </>
  )
}

/** Mesmas medidas do formulário, para a troca não mover nada na tela. */
function EsqueletoCriacao() {
  const bloco = "rounded-md bg-muted motion-safe:animate-skeleton"
  return (
    <div role="status" aria-label="Carregando suas preferências" className="animate-[fade-in_200ms_ease_150ms_both]">
      <div className={cn(parDeCampos, "mt-9 gap-4")}>
        {[0, 1].map((i) => <div key={i} className="flex flex-col gap-2">
          <div className={`${bloco} h-5 w-24`} />
          <div className={`${bloco} h-11`} />
        </div>)}
      </div>
      <div className="mt-10 flex flex-col gap-3.5">
        <div className="flex justify-between"><div className={`${bloco} h-5 w-16`} /><div className={`${bloco} h-5 w-24`} /></div>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 9 }, (_, i) => <div key={i} className={`${bloco} h-[72px] w-16 rounded-lg`} />)}
        </div>
        <div className={`${bloco} h-5 w-4/5`} />
      </div>
      <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1"><div className={`${bloco} h-5 w-32`} /><div className={`${bloco} h-[19px] w-56`} /></div>
        <div className={`${bloco} h-[46px] w-56`} />
      </div>
      <div className="mt-9 flex flex-wrap items-center justify-between gap-4 border-t pt-6">
        <div className={`${bloco} h-[19px] w-52`} />
        <div className={`${bloco} h-[46px] w-64`} />
      </div>
    </div>
  )
}

function FormularioCriacao({ inicial }: { inicial: ReturnType<typeof preencherCriacao> }) {
  const navigate = Route.useNavigate()
  const [erro, setErro] = useState("")
  const form = useForm({
    defaultValues: inicial,
    onSubmitInvalid: focarPrimeiroErro,
    onSubmit: async ({ value }) => {
      setErro("")
      const nomeSala = value.nomeSala.trim()
      const nome = value.nome.trim()
      const { baralho, papel } = value
      try {
        const aparelhoId = prefs.getState().inicializar()
        const codigo = await criarSala({ data: { nome: nomeSala, baralho, criador: { aparelhoId, nome, papel } } })
        prefs.getState().atualizar({ nome, papel, ultimoNomeSala: nomeSala, ultimoBaralho: baralho,
          ultimaSala: { codigo, nome: nomeSala, baralho, itemEmDiscussao: "" } })
        const copiou = await tentarCopiarConvite(codigo)
        await navigate({ to: "/s/$codigo", params: { codigo } })
        if (copiou) avisar("sucesso", "Sala criada e link copiado", "É só colar no chat do time.")
        else avisar("erro", "Sala criada, mas o link não foi copiado", "Use o botão Copiar link no topo da sala.")
      } catch {
        setErro("Não foi possível criar a sala. Tente novamente.")
      }
    },
  })
  const enviando = useStore(form.store, (estado) => estado.isSubmitting)
  const tentouEnviar = useStore(form.store, (estado) => estado.submissionAttempts > 0)

  useEffect(() => { document.getElementById("nova-sala-nome")?.focus() }, [])

  return (
        <form className="animate-fade-in" noValidate onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}>
          <div className={cn(parDeCampos, "mt-9 gap-4")}>
            <form.Field name="nomeSala" validators={{ onChange: obrigatorio("Dê um nome para a sala.") }}>
              {(field) => <InputField id="nova-sala-nome" label="Nome da sala" required value={field.state.value} disabled={enviando}
                error={erroDoCampo(field.state.meta, tentouEnviar)} onBlur={field.handleBlur} onValueChange={field.handleChange} />}
            </form.Field>
            <form.Field name="nome" validators={{ onChange: obrigatorio("Diga como o time vai te ver.") }}>
              {(field) => <InputField label="Seu nome" autoComplete="nickname" required value={field.state.value} disabled={enviando}
                error={erroDoCampo(field.state.meta, tentouEnviar)} onBlur={field.handleBlur} onValueChange={field.handleChange} />}
            </form.Field>
          </div>
          <form.Field name="baralho">
            {(field) => (
              <section aria-labelledby="baralho-label" className="mt-10 flex flex-col gap-3.5">
                <div className="flex items-baseline justify-between text-sm">
                  <span id="baralho-label" className="font-medium">Baralho</span>
                  <span className="text-muted-foreground"><b className="font-medium text-primary">1 a {field.state.value}</b> · {cartasDoBaralho(field.state.value).length} cartas</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {cartasDoBaralho(8).filter((carta) => carta < 8).map((carta) => (
                    <VoteKey key={carta} value={carta} shortcut="" size="md" preview />
                  ))}
                  {BARALHOS.map((carta) => <VoteKey key={carta} value={carta} shortcut="" size="md"
                    label={`Baralho de 1 a ${carta}`} selected={field.state.value === carta} subdued={carta > field.state.value}
                    disabled={enviando}
                    onSelectedChange={() => field.handleChange(carta)} />)}
                </div>
                <p className={textoAjuda}>Clique na carta mais alta que o time poderá usar. Muitos times param no 13 e quebram o que passar disso.</p>
              </section>
            )}
          </form.Field>
          <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span id="papel-criacao" className="text-sm font-medium">Na sala, você vai</span>
              <span className={textoAjuda}>O Espectador acompanha a rodada sem votar.</span>
            </div>
            <form.Field name="papel">
              {(field) => (
                <RadioGroup aria-labelledby="papel-criacao" disabled={enviando} value={field.state.value}
                  onValueChange={field.handleChange} className="inline-flex gap-0.5 rounded-md border bg-secondary p-[3px]">
                  <SegmentOption value="Votante" label="Votante" compact />
                  <SegmentOption value="Espectador" label="Espectador" compact />
                </RadioGroup>
              )}
            </form.Field>
          </div>
          <footer className="mt-9 flex flex-wrap items-center justify-between gap-4 border-t pt-6">
            <span className={textoAjuda}>Dá para trocar o baralho entre rodadas.</span>
            <ActionButton size="lg" type="submit" label={enviando ? "Criando sala…" : "Criar sala e copiar link"} icon={<Icon name="plus" />} kbd="↵" disabled={enviando} />
          </footer>
          {erro && <FieldError className="mt-4 justify-end">{erro}</FieldError>}
        </form>
  )
}
