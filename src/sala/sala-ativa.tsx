import { Dialog } from "@base-ui/react/dialog"
import { useForm, useStore } from "@tanstack/react-form"
import { useHotkeys } from "@tanstack/react-hotkeys"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useEffect, useRef, useState, type CSSProperties } from "react"
import { ActionButton, AppHeader, avisar, avisarEnquanto, ConsensusScale, Grade, Icon, InputField, Kbd, MemberRow, Metric, ParticipantTile, RadioGroup, RoleOption, RoomCodeField, SegmentOption, StatusPill, StatusToggle, TopicField, VoteKey, VoteProgress } from "../components"
import { ThemeButton } from "../components/theme-button"
import { BARALHOS, cartasDoBaralho, type Baralho, type Voto } from "../domain/codigo-baralho"
import type { Papel } from "../domain/sala"
import type { RodadaHistorico, SnapshotSala } from "../domain/snapshot"
import { tentarCopiarConvite } from "../lib/entrada"
import { erroDoCampo, focarPrimeiroErro, obrigatorio } from "../lib/formulario"
import { prefs, usePrefs } from "../lib/prefs"
import { tocarSomDaSala, tocarToque, type ToqueSala } from "../lib/sons-sala"
import { useRoom } from "../lib/use-sala-conexao"
import { cn } from "../lib/utils"
import { cartasComAtalho, distribuicao, estadoParticipante, iniciais, marcaResultado, resumirSala, type ParticipanteSala } from "./sala-modelo"

const superficie = "min-w-0 rounded-xl border bg-card p-5"
const legenda = "mb-3 font-mono text-[11px] leading-[1.45] tracking-[.08em] text-muted-foreground uppercase"
const ajuda = "text-[13px] leading-[1.45] text-muted-foreground"
/** A Sala troca de layout em 760px: abaixo disso some o que é só de desktop e aparece o que é só de celular. */
const soDesktop = "max-[760px]:hidden"
const detalhe = "flex items-center gap-2.5 text-sm"
const detalheHistorico = "text-[12.5px] text-muted-foreground"
const opcao = "flex min-h-[38px] w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm leading-[1.3] text-foreground transition-colors duration-120 [&>svg:first-child]:shrink-0 [&>svg:first-child]:text-base [&>svg:first-child]:text-muted-foreground [&>span:first-of-type]:min-w-0 [&>span:first-of-type]:flex-1"
const valorOpcao = "font-mono text-xs text-muted-foreground"

const atalhos = [
  ["1…9", "Votar na carta correspondente, na ordem do Baralho"],
  ["Esc", "Desfazer o próprio Voto"],
  ["D", "Tenho dúvida"],
  ["A", "Já volto"],
  ["R", "Revelar"],
  ["N", "Nova rodada"],
  ["T", "Editar o Item em discussão"],
  ["H", "Histórico de rodadas"],
  ["M", "Mudo"],
  ["?", "Folha de atalhos"],
] as const

const numero = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 })
const formatar = (valor: number | null) => valor === null ? "—" : numero.format(valor)
const easeOut = [0.23, 1, 0.32, 1] as const
const entrada = { opacity: 1, y: 0 }
const inicioResultado = { opacity: 0, y: 6 }
const inicioRodada = { opacity: 0, y: 8 }
const duracaoCarta = 0.42
/** Intervalo entre uma carta virar e a próxima, na revelação. */
const passoCarta = 0.06
const duracaoResultado = 0.18

function useMovimentoRodada(snapshot: SnapshotSala) {
  const { id, revelada } = snapshot.rodada
  const [movimento, setMovimento] = useState({
    id, revelada, nova: false, cartas: new Map<string, number>(), resultado: null as number | null,
  })
  if (movimento.id !== id || movimento.revelada !== revelada) {
    // Fixe a sequência no instante da revelação para que presença e status não alterem os atrasos.
    const revelar = movimento.id === id && !movimento.revelada && revelada
    const votantes = revelar ? snapshot.participantes.filter((p) => p.papel === "Votante" && p.votou) : []
    const cartas = new Map(votantes.map((p, indice) => [p.aparelhoId, Math.min(indice, 7) * passoCarta]))
    setMovimento({
      id, revelada, cartas,
      nova: movimento.id !== id && !revelada,
      resultado: revelar ? (votantes.length ? duracaoCarta * 0.6 + Math.min(votantes.length - 1, 7) * passoCarta : 0) : null,
    })
  }
  return movimento
}

export function SalaAtiva({ snapshot, eu }: { snapshot: SnapshotSala; eu: ParticipanteSala }) {
  const enviar = useRoom((estado) => estado.enviar)
  const status = useRoom((estado) => estado.status)
  // Quedas curtas não piscam aviso: só avisa se a reconexão passar de um instante.
  useEffect(() => {
    if (status !== "reconectando") return
    let fechar: (() => void) | undefined
    const espera = setTimeout(() => { fechar = avisarEnquanto("Reconectando…", "A sala volta sozinha assim que a conexão voltar.") }, 800)
    return () => { clearTimeout(espera); fechar?.() }
  }, [status])
  const votoOtimista = useRoom((estado) => estado.votoOtimista)
  const mudo = usePrefs((estado) => estado.mudo)
  const [painel, setPainel] = useState<"atalhos" | "perfil" | "participantes" | "historico" | "baralho" | null>(null)
  const [item, setItem] = useState<string | null>(null)
  const saindo = usePrefs((estado) => estado.fila.some(({ codigo, acao }) =>
    codigo === snapshot.codigo && acao.aparelhoId === eu.aparelhoId && acao.tipo === "sair",
  ))
  const campo = useRef<HTMLInputElement>(null)
  const { codigo, rodada, resultado, baralho, itemEmDiscussao } = snapshot
  const reduzirMovimento = useReducedMotion()
  const movimento = useMovimentoRodada(snapshot)
  const novaEntrada = movimento.nova && !reduzirMovimento ? inicioRodada : false
  /** Os painéis do resultado chegam logo depois das cartas virarem, só no instante da revelação. */
  const surgeAposCartas = (extra: number) => movimento.resultado === null || reduzirMovimento
    ? { initial: false as const }
    : { initial: inicioResultado, animate: entrada, transition: { duration: 0.24, delay: movimento.resultado + extra, ease: easeOut } }
  const cartas = cartasComAtalho(baralho)
  const { voto, votantes, votaram, emJaVolto, duvidas } = resumirSala(snapshot, eu, votoOtimista)
  const foraDaCurva = votantes.filter((p) => resultado?.consenso?.foraDaCurva.includes(p.aparelhoId))
  const marcaPropria = marcaResultado(resultado?.consenso ?? null, eu.aparelhoId)
  const votante = eu.papel === "Votante"
  if (votante && item !== null) setItem(null)
  const exibeRevelar = !votante && !rodada.revelada
  const podeRevelar = exibeRevelar && votaram > 0
  const podeVotar = votante && !rodada.revelada && !eu.jaVolto
  const alternarMudo = () => {
    prefs.getState().atualizar({ mudo: !mudo })
    if (mudo) void tocarToque("toggle-on")
  }
  const revelar = () => void enviar({ tipo: "revelar" })
  const novaRodada = () => void enviar({ tipo: "novaRodada" })
  const desfazer = () => void enviar({ tipo: "desfazerVoto" })
  const duvida = () => void enviar({ tipo: "alternarTenhoDuvida" })
  const jaVolto = () => void enviar({ tipo: "alternarJaVolto" })
  const editar = () => {
    if (!votante) setItem(itemEmDiscussao)
  }
  const votar = (carta: Voto) => {
    void enviar({ tipo: "votar", voto: carta })
    void tocarSomDaSala("meu-voto")
  }

  useEffect(() => {
    if (item !== null && campo.current !== document.activeElement) campo.current?.focus()
  }, [item])

  useHotkeys(painel || saindo ? [] : [
    ...cartas.map(({ voto: carta, atalho }) => ({ hotkey: atalho, callback: () => votar(carta), options: { enabled: podeVotar } })),
    { hotkey: "Escape", callback: desfazer, options: { enabled: votante && !rodada.revelada && voto !== null } },
    { hotkey: "D", callback: duvida, options: { enabled: votante } },
    { hotkey: "A", callback: jaVolto, options: { enabled: votante } },
    { hotkey: "R", callback: revelar, options: { enabled: podeRevelar } },
    { hotkey: "N", callback: novaRodada },
    { hotkey: "T", callback: editar, options: { enabled: !votante } },
    { hotkey: "M", callback: alternarMudo },
    { hotkey: "H", callback: () => setPainel("historico") },
    { hotkey: "?", callback: () => setPainel("atalhos") },
  ], { ignoreInputs: true, preventDefault: true, requireReset: true })

  function salvarItem() {
    setItem(null)
    if (!votante && item !== null && item.trim() !== itemEmDiscussao) {
      void enviar({ tipo: "trocarItemEmDiscussao", itemEmDiscussao: item.trim() })
    }
  }

  async function copiar() {
    const ok = await tentarCopiarConvite(codigo)
    if (ok) avisar("sucesso", "Link copiado", "É só colar no chat do time.")
    else avisar("erro", "Não foi possível copiar", "Use o endereço desta página.")
    return ok
  }

  const sair = () => void enviar({ tipo: "sair" })

  const href = /^https?:\/\//i.test(itemEmDiscussao) && URL.canParse(itemEmDiscussao) ? itemEmDiscussao : undefined
  async function copiarLinkDoItem(link: string) {
    try {
      await navigator.clipboard.writeText(link)
      avisar("sucesso", "Link do item copiado")
    } catch {
      avisar("erro", "Não foi possível copiar o link do item")
    }
  }
  const situacao = rodada.revelada ? "Cartas reveladas" : "Votação aberta"
  const progresso = <VoteProgress count={votaram} total={votantes.length}
    pct={!rodada.revelada && emJaVolto.length ? `${emJaVolto.length} já volta` : undefined} />
  const botaoRevelar = exibeRevelar && <ActionButton className="w-full" size="lg" label="Revelar" kbd="R"
    icon={<Icon name="eye" />} disabled={!podeRevelar} onClick={revelar} />
  const pendentes = snapshot.pendentes.length
  const avisoRevelar = snapshot.avisoRevelacao && <p className={cn(ajuda, "text-warning")} role="status">
    {pendentes > 0 && `Há ${pendentes} ${pendentes === 1 ? "pendente" : "pendentes"}. `}
    {duvidas.length > 0 && "Há quem tenha dúvida."}
  </p>
  const controlesVoto = <div className="flex gap-2 max-[760px]:gap-1.5 max-[760px]:[&_button]:gap-[5px] max-[760px]:[&_button]:px-2 max-[760px]:[&_button]:text-[12px] max-[760px]:[&_kbd]:hidden">
    <StatusToggle label={<><span className={soDesktop}>Tenho dúvida</span><span className="hidden max-[760px]:inline">Dúvida</span></>} pressed={eu.tenhoDuvida} onPressedChange={duvida} />
    <StatusToggle kind="jaVolto" pressed={eu.jaVolto} onPressedChange={jaVolto} />
  </div>
  const estadoDe = (p: ParticipanteSala) => estadoParticipante(p, p.aparelhoId === eu.aparelhoId ? voto !== null : p.votou)
  const nomeDe = (p: ParticipanteSala) => p.aparelhoId === eu.aparelhoId ? `${p.nome} (você)` : p.nome
  const abertaNoCelular = !rodada.revelada
  const votando = !rodada.revelada && votante

  return <div className="relative isolate min-h-dvh">
    {/* A tela de entrada tem brilho e grade; a Sala não. Os dois começam visíveis e se dissolvem,
        para o fundo não trocar de uma vez quando a Sala aparece. */}
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 animate-fundo-sai [background:radial-gradient(40%_40%_at_50%_55%,var(--accent),transparent_70%)]" />
    <Grade className="fixed animate-fundo-sai [mask-image:radial-gradient(60%_60%_at_50%_50%,#000_10%,transparent_75%)]" />
    <AppHeader className="max-[760px]:h-14 max-[760px]:px-4" homeHref="/" center={<div className={cn("flex min-w-0 animate-surge items-center gap-3.5 [&>div]:shrink-0", soDesktop)}>
      <h1 className="ml-2 truncate border-l border-input pl-3.5 text-sm font-semibold">{snapshot.nome}</h1><StatusPill label={situacao} tone={rodada.revelada ? "done" : "live"} />
    </div>} actions={<>
      {!votante && <span className={cn("mr-2 flex min-w-0 animate-surge items-center gap-1.5 text-[13px] text-muted-foreground", soDesktop)}><Icon name="eye" /> Espectador</span>}
      <div className={cn("animate-surge", soDesktop)}><RoomCodeField code={codigo} onCopy={copiar} /></div>
      <ActionButton className="hidden animate-surge max-[760px]:inline-flex" size="icon" tone="secondary" aria-label="Copiar link" icon={<Icon name="share" />} onClick={() => void copiar()} />
      <ThemeButton className="max-[760px]:border-input max-[760px]:bg-card" />
      <ActionButton className={cn("animate-surge", soDesktop)} size="sm" tone="secondary" disabled={saindo} label={saindo ? "Saindo…" : "Sair"} icon={<Icon name="sign-out" />} onClick={sair} />
    </>} />
    <motion.main className={cn("grid gap-4 px-7 pt-6 pb-8 max-[760px]:gap-3.5 max-[760px]:px-4 max-[760px]:pt-[18px] max-[760px]:pb-6", votando && "max-[760px]:pb-[180px]")}
      initial={reduzirMovimento ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={entrada} transition={{ duration: reduzirMovimento ? 0.2 : 0.26, ease: easeOut }}>
      <div className="hidden gap-1.5 max-[760px]:grid">
        <span className="font-mono text-[11px] text-muted-foreground">SALA {codigo}</span>
        <div className="flex items-center justify-between gap-2.5 [&>div]:shrink-0">
          <h1 className="text-[22px] leading-[1.2] font-medium tracking-[-.03em]">{snapshot.nome}</h1>
          <StatusPill label={rodada.revelada ? situacao : "aberta"} tone={rodada.revelada ? "done" : "live"} />
        </div>
      </div>
      <div className={cn("grid grid-cols-[minmax(0,1fr)_340px] items-start gap-4 max-[760px]:grid-cols-1 max-[760px]:gap-3.5 min-[761px]:max-[1100px]:grid-cols-[minmax(0,1fr)_290px]")}>
        <div className="grid min-w-0 gap-3">
          {item === null
            ? <TopicField mode="read" value={itemEmDiscussao || (votante ? "Sem item" : "Adicionar item")} href={href}
              actions={(href || !votante) && <div className="flex shrink-0 items-center gap-1">
                {href && <>
                  <ActionButton size="icon" tone="ghost" aria-label="Copiar link do item" title="Copiar link do item"
                    icon={<Icon name="copy" />} onClick={() => void copiarLinkDoItem(href)} />
                  <ActionButton size="icon" tone="ghost" aria-label="Abrir link do item em nova aba" title="Abrir link em nova aba"
                    icon={<Icon name="arrow-square-out" />} nativeButton={false}
                    render={<a href={href} target="_blank" rel="noopener noreferrer" />} />
                </>}
                {!votante && <ActionButton className="max-[760px]:[&_kbd]:hidden" size="sm" tone="ghost"
                  label="Editar" kbd="T" onClick={editar} aria-label="Editar Item em discussão" />}
              </div>} />
            : <TopicField mode="edit" value={item} ref={campo} onValueChange={setItem}
              placeholder="Cole um link ou escreva o nome" onBlur={salvarItem}
              onKeyDown={(event) => {
                if (event.key === "Escape") setItem(null)
                if (event.key === "Enter") salvarItem()
              }} />}
          {resultado && <ResultadoSala key={`resultado-${rodada.id}`} snapshot={snapshot} resultado={resultado}
            atraso={reduzirMovimento ? null : movimento.resultado} />}
          <motion.div key={`cartas-${rodada.id}`} className={cn("grid grid-cols-3 gap-3 max-[1100px]:grid-cols-2", !rodada.revelada && soDesktop)}
            initial={novaEntrada} animate={entrada} transition={{ duration: 0.26, ease: easeOut }}>
            {/* Quem entra surge no lugar; quem sai encolhe e os outros deslizam para fechar o buraco. */}
            <AnimatePresence initial={false} mode="popLayout">
              {votantes.map((p) => {
                const estado = estadoDe(p)
                const identidade = { name: p.nome, initials: iniciais(p.nome), you: p.aparelhoId === eu.aparelhoId }
                return <motion.div key={p.aparelhoId} className="grid" layout={reduzirMovimento ? false : "position"}
                  initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.24, ease: easeOut, layout: { type: "spring", duration: 0.35, bounce: 0 } }}>
                  {resultado
                    ? <ParticipantTile {...identidade} disconnected={p.desconectado} state="revealed"
                      value={p.voto ?? null} flag={marcaResultado(resultado.consenso, p.aparelhoId)}
                      revealDelay={reduzirMovimento ? undefined : movimento.cartas.get(p.aparelhoId)} />
                    : <ParticipantTile {...identidade} state={estado === "espectador" ? "pendente" : estado}
                      voteFeedback={identidade.you ? voto : null} />}
                </motion.div>
              })}
            </AnimatePresence>
          </motion.div>
          {abertaNoCelular && <div className="hidden gap-3.5 max-[760px]:grid">
            <motion.div key={rodada.id} className={cn(superficie, "px-4 pt-3.5 pb-4")} initial={novaEntrada}
              animate={entrada} transition={{ duration: 0.26, ease: easeOut }}>{progresso}</motion.div>
            <div className={cn(superficie, "px-4 py-1 [&>div:last-of-type]:border-b-0")}>
              {snapshot.participantes.map((p) => <MemberRow key={p.aparelhoId} name={nomeDe(p)} initials={iniciais(p.nome)} status={estadoDe(p)}
                voteFeedback={p.aparelhoId === eu.aparelhoId ? voto : null} />)}
            </div>
            {avisoRevelar}
            {botaoRevelar}
          </div>}
          {votando && <section className={cn(superficie, "mt-3 px-7 pt-6 pb-7",
            "max-[760px]:fixed max-[760px]:inset-x-0 max-[760px]:bottom-0 max-[760px]:z-5 max-[760px]:m-0 max-[760px]:rounded-none max-[760px]:border-0 max-[760px]:border-t max-[760px]:border-input",
            "max-[760px]:px-4 max-[760px]:pt-4 max-[760px]:pb-[calc(26px+env(safe-area-inset-bottom))] max-[760px]:shadow-[0_-6px_28px_rgb(15_23_42/.05)]")}>
            <div className="flex justify-between gap-3 max-[760px]:items-center max-[760px]:gap-1.5 min-[761px]:max-[1100px]:flex-wrap">
              <div className={soDesktop}>
                <h2 className={cn(legenda, "mb-1")}>Seu voto</h2>
                <p className="mb-1 text-[22px] font-medium tracking-[-.03em]">{eu.jaVolto ? "Você está fora." : voto !== null ? <>Você votou <span key={voto} className="inline-block text-primary motion-safe:animate-troca">{voto} pontos</span>.</> : "Escolha sua carta."}</p>
                <p className={ajuda}>{eu.jaVolto ? "Desligue Já volto para votar." : "Dá para trocar até a revelação. Ninguém vê o seu voto antes disso."}</p>
              </div>
              <p className={cn(ajuda, "hidden max-[760px]:block max-[760px]:text-xs max-[760px]:leading-[1.3]")}>{eu.jaVolto ? "Você está fora. Desligue para votar." : voto !== null ? `Você votou ${voto} pontos.` : "Escolha sua carta."}</p>
              <div>{controlesVoto}<p className={cn(ajuda, soDesktop, "mt-[7px] text-right min-[761px]:max-[1100px]:text-left")}>Avise o time sem sair da rodada.</p></div>
            </div>
            <div className="mt-7 flex flex-wrap items-end justify-between gap-3 max-[760px]:mt-4">
              <div style={{ "--cartas": cartas.length } as CSSProperties} className={cn(
                "grid w-[min(100%,calc(var(--cartas)*114px-10px))] grid-cols-[repeat(var(--cartas),minmax(0,1fr))] gap-2.5 [&_button]:w-full",
                "min-[761px]:max-[1100px]:[&_button]:h-[88px] min-[761px]:max-[1100px]:[&_button]:text-[26px]",
                "max-[760px]:w-full max-[760px]:justify-items-center max-[760px]:gap-1 max-[760px]:[&_button]:h-[62px] max-[760px]:[&_button]:max-w-[50px] max-[760px]:[&_button]:text-[clamp(16px,5.6vw,22px)]",
                "max-[760px]:[&_button>span:first-child]:top-[5px] max-[760px]:[&_button>span:first-child]:left-1.5 max-[760px]:[&_button>span:first-child]:text-[9px]",
              )}>
                {cartas.map(({ voto: carta, atalho }) => <VoteKey key={carta} value={carta} shortcut={atalho} disabled={!podeVotar}
                  selected={voto === carta} onSelectedChange={(selecionado) => selecionado ? votar(carta) : desfazer()} />)}
              </div>
              <div className={cn("ml-auto flex items-center gap-2 whitespace-nowrap", soDesktop)}>
                <span className={ajuda}><Kbd>1</Kbd> – <Kbd>{cartas.length}</Kbd> votar</span>
                <ActionButton size="sm" tone="ghost" label="Limpar" kbd="Esc" disabled={voto === null} onClick={desfazer} />
              </div>
            </div>
          </section>}
        </div>
        <aside className="grid min-w-0 gap-3">
          {resultado ? <>
            {votante && <motion.section className={cn(superficie, "grid gap-3")} {...surgeAposCartas(0)}>
              <h2 className={cn(legenda, "mb-1")}>Seu voto</h2>
              <p className="flex items-baseline gap-2.5 text-sm text-muted-foreground">
                <strong className="text-[44px] leading-[1.1] font-medium text-primary">{voto ?? "—"}</strong>
                {marcaPropria === "consensus" ? "no consenso" : marcaPropria === "outlier" ? "fora da curva" : voto === null ? "Sem voto" : ""}
              </p>
            </motion.section>}
            <motion.section className={cn(superficie, "grid gap-3")} {...surgeAposCartas(0.06)}>
              <h2 className={cn(legenda, "mb-1")}>Próximo passo</h2>
              {(foraDaCurva.length > 0 || resultado.consenso) && <p className="text-xl leading-[1.25] font-medium tracking-[-.025em] text-balance">
                {foraDaCurva.length ? "Ouça as pontas antes de votar de novo." : "Discuta o resultado com o time."}
              </p>}
              {foraDaCurva.length > 0 && <p className={ajuda}>
                {foraDaCurva.map((p) => `${p.nome} (${p.voto})`).join(", ")} {foraDaCurva.length === 1 ? "ficou" : "ficaram"} longe do consenso.
              </p>}
              {votante && controlesVoto}
              <ActionButton className="w-full" size="lg" label="Nova rodada" kbd="N" icon={<Icon name="refresh" />} onClick={novaRodada} />
              <p className={ajuda}>Zera os votos de todos os participantes.</p>
            </motion.section>
          </> : null}
          <section className={cn(superficie, "grid gap-3", !rodada.revelada && soDesktop)}>
            <h2 className={cn(legenda, "mb-1")}>{rodada.revelada ? "Participação" : "Progresso"}</h2>
            {progresso}
            {!rodada.revelada && <>
              {(duvidas.length > 0 || emJaVolto.length > 0) && <div className="mt-1.5 grid gap-2 border-t pt-3">
                {duvidas.length > 0 && <><p className={ajuda}>Com dúvida</p>{duvidas.map((p) => <div className={cn(detalhe, "text-primary")} key={p.aparelhoId}><Icon name="question" /><span className="flex-1 text-foreground">{nomeDe(p)}</span><small className="text-right font-mono text-[11px]">esclareça antes de revelar</small></div>)}</>}
                {emJaVolto.length > 0 && <><p className={ajuda}>Já volto</p>{emJaVolto.map((p) => <div className={cn(detalhe, "text-muted-foreground")} key={p.aparelhoId}><Icon name="coffee" /><span className="flex-1 text-foreground">{nomeDe(p)}</span><small className="text-right font-mono text-[11px]">não conta como pendente</small></div>)}</>}
              </div>}
              {avisoRevelar}
              {botaoRevelar}
            </>}
          </section>
          <section className={superficie} aria-labelledby="sala-configuracoes">
            <h2 className={legenda} id="sala-configuracoes">Configurações</h2>
            <div className="-mx-2.5 -mt-1 -mb-2.5 grid [&>div+div]:mt-1.5 [&>div+div]:border-t [&>div+div]:pt-1.5">
              <div className="grid">
                {votante
                  ? <div className={opcao}><Icon name="cards" /><span>Baralho</span><span className={valorOpcao}>{baralho}</span></div>
                  : <Opcao icone="cards" rotulo="Baralho" valor={baralho} abre onClick={() => setPainel("baralho")} />}
                {!rodada.revelada && <Opcao icone="refresh" rotulo="Nova rodada" kbd="N" toque={null} onClick={novaRodada} />}
                <Opcao icone="history" rotulo="Histórico" kbd="H" onClick={() => setPainel("historico")} />
              </div>
              <div className="grid">
                <Opcao icone="users" rotulo="Participantes" valor={snapshot.participantes.length} abre onClick={() => setPainel("participantes")} />
                <Opcao icone="user" rotulo="Meu perfil" valor={eu.papel} abre onClick={() => setPainel("perfil")} />
                <Opcao className="hidden max-[760px]:flex" icone="sign-out" rotulo={saindo ? "Saindo…" : "Sair"} toque={null} disabled={saindo} onClick={sair} />
              </div>
              <div className="grid">
                <Opcao icone={mudo ? "speaker-slash" : "speaker"} rotulo="Som" valor={mudo ? "Mudo" : "Ligado"} kbd="M" pressed={!mudo} toque={null} onClick={alternarMudo} />
                <Opcao icone="keyboard" rotulo="Atalhos" kbd="?" onClick={() => setPainel("atalhos")} />
              </div>
            </div>
          </section>
        </aside>
      </div>
    </motion.main>
    <Dialog.Root open={painel !== null} onOpenChange={(aberto) => { if (!aberto) setPainel(null) }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/50 transition-opacity duration-200 ease-out data-ending-style:duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className={cn(
          "fixed top-1/2 left-1/2 z-41 flex max-h-[min(720px,calc(100dvh-32px))] w-[min(460px,calc(100%-32px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-input bg-card text-foreground",
          "transition-[opacity,scale] duration-220 ease-[cubic-bezier(.23,1,.32,1)] data-starting-style:scale-96 data-starting-style:opacity-0",
          "data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-150 motion-reduce:scale-none!",
          painel === "historico" && "w-[min(560px,calc(100%-32px))]",
        )}>
          <div className="flex shrink-0 items-center justify-between gap-3 border-b pt-4 pr-4 pb-3 pl-6">
            <Dialog.Title className="text-[17px] font-semibold tracking-[-.01em]">{painel === "atalhos" ? "Atalhos" : painel === "perfil" ? "Meu perfil" : painel === "historico" ? "Histórico de rodadas" : painel === "baralho" ? "Baralho" : "Participantes"}</Dialog.Title>
            <Dialog.Close render={<ActionButton size="icon" tone="ghost" aria-label="Fechar" icon={<Icon name="x" />} />} />
          </div>
          <div className={cn("grid min-h-0 content-start gap-4 overflow-y-auto overscroll-contain px-6 pt-5 pb-6", painel === "historico" && "pt-1 pb-2")}>
          {painel === "historico" && <Historico rodadas={snapshot.historico} />}
          {painel === "baralho" && <>
            <RadioGroup aria-label="Baralho" aria-describedby="sala-baralho-ajuda" value={baralho} onValueChange={(novo: Baralho) => {
              if (novo !== baralho) {
                prefs.getState().atualizar({ ultimoBaralho: novo })
                void enviar({ tipo: "trocarBaralho", baralho: novo })
              }
              setPainel(null)
            }} className="grid grid-cols-5 gap-1 rounded-md border border-input bg-secondary p-1 [&>button]:px-0">
              {BARALHOS.map((valor) => <SegmentOption key={valor} value={valor} label={valor} compact />)}
            </RadioGroup>
            <p className={ajuda} id="sala-baralho-ajuda">Trocar o Baralho abre uma nova rodada e zera os votos.</p>
          </>}
          {painel === "atalhos" && <dl>
            {atalhos.filter(([tecla]) => !votante || (tecla !== "R" && tecla !== "T")).map(([tecla, acao]) =>
              <div key={tecla} className="grid grid-cols-[52px_1fr] items-baseline gap-2.5 py-1.5 text-sm"><dt><Kbd>{tecla}</Kbd></dt><dd>{acao}</dd></div>,
            )}
          </dl>}
          {painel === "perfil" && <Perfil eu={eu} onSalvar={(nome, papel) => {
            if (nome !== eu.nome) void enviar({ tipo: "renomear", nome })
            if (papel !== eu.papel) void enviar({ tipo: "trocarPapel", papel })
            setPainel(null)
          }} />}
          {painel === "participantes" && <div className="[&>div:last-of-type]:border-b-0">
            {snapshot.participantes.map((p) => <MemberRow key={p.aparelhoId} name={nomeDe(p)} initials={iniciais(p.nome)} status={estadoDe(p)}
              onRemove={p.aparelhoId === eu.aparelhoId ? undefined : () => void enviar({ tipo: "remover", alvoId: p.aparelhoId })} />)}
          </div>}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  </div>
}

function Opcao({ icone, rotulo, valor, kbd, abre, pressed, disabled, className, toque, onClick }: {
  icone: Parameters<typeof Icon>[0]["name"]
  rotulo: string
  valor?: string | number
  kbd?: string
  abre?: boolean
  pressed?: boolean
  disabled?: boolean
  className?: string
  /** Toque sutil ao clicar; null para ações que já têm som próprio. */
  toque?: ToqueSala | null
  onClick: () => void
}) {
  const somDoToque = toque === undefined ? (abre ? "open" : "press") : toque
  return <button type="button" className={cn(opcao, "cursor-pointer enabled:hover:bg-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-50", className)} aria-pressed={pressed}
    aria-haspopup={abre ? "dialog" : undefined} disabled={disabled} onClick={() => {
      if (somDoToque) void tocarToque(somDoToque)
      onClick()
    }}>
    <Icon name={icone} />
    <span>{rotulo}</span>
    {valor !== undefined && <span className={valorOpcao}>{valor}</span>}
    {kbd && <Kbd className={soDesktop}>{kbd}</Kbd>}
    {abre && <Icon name="caret-right" className="text-xs text-muted-foreground" />}
  </button>
}

const hora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" })

function Historico({ rodadas }: { rodadas: readonly RodadaHistorico[] }) {
  if (rodadas.length === 0) return <p className={ajuda}>Nenhuma rodada revelada ainda. Cada rodada aparece aqui quando as cartas são reveladas.</p>
  return <ol className="[&>li+li]:border-t">
    {rodadas.map(({ id, itemEmDiscussao, baralho, reveladaEm, votos, resultado: { consenso, metricas } }, i) => {
      const amplitude = metricas.minimo === null || metricas.maximo === null ? null
        : metricas.minimo === metricas.maximo ? null : `${metricas.minimo}–${metricas.maximo}`
      const detalhes = [`Rodada ${rodadas.length - i}`, `Baralho ${baralho}`]
      if (metricas.media !== null) detalhes.push(`média ${formatar(metricas.media)}`)
      if (amplitude) detalhes.push(amplitude)
      return <li key={id} className="grid grid-cols-[44px_minmax(0,1fr)] gap-3.5 py-4">
        <div className={cn(
          "grid h-11 place-items-center rounded-md border bg-secondary font-mono text-lg font-medium text-muted-foreground",
          consenso && "border-primary/40 bg-primary/12 text-primary",
        )} aria-label={consenso ? `Mais votado: ${consenso.voto}` : "Sem consenso"}>{consenso?.voto ?? "—"}</div>
        <div className="grid min-w-0 gap-1">
          <div className="flex items-baseline justify-between gap-3">
            <strong className={cn("min-w-0 truncate text-sm font-medium", !itemEmDiscussao && "text-muted-foreground")}>{itemEmDiscussao || "Sem item"}</strong>
            <time className="shrink-0 font-mono text-xs text-muted-foreground" dateTime={new Date(reveladaEm).toISOString()}>{hora.format(reveladaEm)}</time>
          </div>
          <p className={detalheHistorico}>{detalhes.join(" · ")}</p>
          {votos.length
            ? <ul className="mt-1.5 flex flex-wrap gap-1">{votos.map((v) => <li key={v.aparelhoId}
              className="inline-flex h-[22px] items-baseline gap-1.5 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
              {v.nome} <b className="font-mono text-xs font-semibold text-foreground">{v.voto}</b></li>)}</ul>
            : <p className={detalheHistorico}>Ninguém votou.</p>}
        </div>
      </li>
    })}
  </ol>
}

function Perfil({ eu, onSalvar }: { eu: ParticipanteSala; onSalvar: (nome: string, papel: Papel) => void }) {
  const form = useForm({
    defaultValues: { nome: eu.nome, papel: eu.papel },
    onSubmitInvalid: focarPrimeiroErro,
    onSubmit: ({ value }) => onSalvar(value.nome.trim(), value.papel),
  })
  const tentouEnviar = useStore(form.store, (estado) => estado.submissionAttempts > 0)
  return <form className="grid gap-4" noValidate onSubmit={(event) => {
    event.preventDefault()
    void form.handleSubmit()
  }}>
    <form.Field name="nome" validators={{ onChange: obrigatorio("Seu nome não pode ficar vazio.") }}>
      {(field) => <InputField label="Seu nome" value={field.state.value} required
        error={erroDoCampo(field.state.meta, tentouEnviar)} onBlur={field.handleBlur} onValueChange={field.handleChange} />}
    </form.Field>
    <form.Field name="papel">
      {(field) => (
        <RadioGroup aria-label="Papel na sala" value={field.state.value} onValueChange={field.handleChange} className="grid gap-2">
          <RoleOption role="Votante" />
          <RoleOption role="Espectador" />
        </RadioGroup>
      )}
    </form.Field>
    <ActionButton type="submit" label="Salvar" />
  </form>
}

function ResultadoSala({ snapshot, resultado, atraso }: {
  snapshot: SnapshotSala
  resultado: NonNullable<SnapshotSala["resultado"]>
  atraso: number | null
}) {
  const { consenso, metricas, unanimidade } = resultado
  const { frequencias, mediana } = distribuicao(snapshot)
  const amplitude = metricas.minimo === null || metricas.maximo === null ? "—"
    : metricas.minimo === metricas.maximo ? metricas.minimo : `${metricas.minimo}–${metricas.maximo}`
  const atrasoGrafico = (atraso ?? 0) + 0.04
  const atrasoUnanimidade = atrasoGrafico + duracaoResultado
  return <section className={cn(superficie, "overflow-hidden p-0")} aria-label="Resultado da rodada">
    {unanimidade && <motion.div
      className="relative flex items-center gap-2 overflow-hidden bg-accent px-6 py-3 font-semibold text-primary"
      style={{ "--atraso-unanimidade": `${atrasoUnanimidade}s` } as CSSProperties}
      initial={atraso === null ? false : { opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.22, delay: atrasoUnanimidade, ease: easeOut }}
      role="status"><Icon name="check" /> Unanimidade · {consenso?.voto} pontos
      {atraso !== null && <span aria-hidden="true" className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(110deg,transparent_25%,currentColor_50%,transparent_75%)] motion-safe:block motion-safe:animate-brilho" />}
    </motion.div>}
    <motion.div className={cn(
      "grid grid-cols-4 border-b [&>div]:px-6 [&>div]:py-5 [&>div+div]:border-l min-[761px]:max-[1100px]:[&>div]:px-3",
      "max-[760px]:grid-cols-2 max-[760px]:[&>div]:px-4 max-[760px]:[&>div]:py-3.5 max-[760px]:[&>div:nth-child(n+3)]:border-t max-[760px]:[&>div:nth-child(3)]:border-l-0",
    )} initial={atraso === null ? false : inicioResultado}
      animate={entrada} transition={{ duration: duracaoResultado, delay: atraso ?? 0, ease: easeOut }}>
      <Metric label="Mais votado" value={consenso?.voto ?? "—"} caption={consenso ? `${consenso.noConsenso.length} de ${metricas.quantidade} votos` : "Sem consenso"} tone={consenso ? "accent" : "default"} />
      <Metric label="Média" value={formatar(metricas.media)} caption="pontos" />
      <Metric label="Mediana" value={formatar(mediana)} caption="pontos" />
      <Metric label="Amplitude" value={amplitude} caption={metricas.minimo !== metricas.maximo ? "intervalo dos votos" : "pontos"} />
    </motion.div>
    <motion.div className="px-14 pt-10 pb-[30px] max-[760px]:px-1.5 max-[760px]:py-4" initial={atraso === null ? false : inicioResultado}
      animate={entrada} transition={{ duration: duracaoResultado, delay: atrasoGrafico, ease: easeOut }}>
      <ConsensusScale deck={cartasDoBaralho(snapshot.baralho)} counts={frequencias} top={consenso?.voto}
        growDelay={atraso === null ? undefined : atrasoGrafico + 0.08} />
    </motion.div>
  </section>
}
