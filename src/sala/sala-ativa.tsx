import { Dialog } from "@base-ui/react/dialog"
import { useHotkeys } from "@tanstack/react-hotkeys"
import { motion, useReducedMotion } from "motion/react"
import { useEffect, useRef, useState, type CSSProperties } from "react"
import { ActionButton, AppHeader, ConsensusScale, Icon, InputField, Kbd, MemberRow, Metric, ParticipantTile, RadioGroup, RoleOption, RoomCodeField, SegmentOption, StatusPill, StatusToggle, TopicField, VoteKey, VoteProgress } from "../components"
import { ThemeButton } from "../components/theme-button"
import { BARALHOS, cartasDoBaralho, type Baralho, type Voto } from "../domain/codigo-baralho"
import type { Papel } from "../domain/sala"
import type { SnapshotSala } from "../domain/snapshot"
import { copiarConvite } from "../lib/entrada"
import { prefs, usePrefs } from "../lib/prefs"
import { tocarSomDaSala } from "../lib/sons-sala"
import { useRoom } from "../lib/use-sala-conexao"
import { cartasComAtalho, distribuicao, estadoParticipante, iniciais, marcaResultado, resumirSala, type ParticipanteSala } from "./sala-modelo"
import "./sala.css"

const atalhos = [
  ["1…9", "Votar na carta correspondente, na ordem do Baralho"],
  ["Esc", "Desfazer o próprio Voto"],
  ["D", "Tenho dúvida"],
  ["A", "Já volto"],
  ["R", "Revelar"],
  ["N", "Nova rodada"],
  ["T", "Focar o Item em discussão"],
  ["M", "Mudo"],
  ["?", "Folha de atalhos"],
] as const

const numero = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 })
const formatar = (valor: number | null) => valor === null ? "—" : numero.format(valor)
const easeOut = [0.23, 1, 0.32, 1] as const
const entrada = { opacity: 1, y: 0 }
const inicioResultado = { opacity: 0, y: 6 }
const inicioRodada = { opacity: 0.65, y: 4 }
const duracaoCarta = 0.2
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
    const cartas = new Map(votantes.map((p, indice) => [p.aparelhoId, Math.min(indice, 7) * 0.035]))
    setMovimento({
      id, revelada, cartas,
      nova: movimento.id !== id && !revelada,
      resultado: revelar ? (votantes.length ? duracaoCarta + Math.min(votantes.length - 1, 7) * 0.035 : 0) : null,
    })
  }
  return movimento
}

export function SalaAtiva({ snapshot, eu }: { snapshot: SnapshotSala; eu: ParticipanteSala }) {
  const enviar = useRoom((estado) => estado.enviar)
  const status = useRoom((estado) => estado.status)
  const votoOtimista = useRoom((estado) => estado.votoOtimista)
  const mudo = usePrefs((estado) => estado.mudo)
  const [painel, setPainel] = useState<"atalhos" | "perfil" | "participantes" | null>(null)
  const [item, setItem] = useState<string | null>(null)
  const [aviso, setAviso] = useState("")
  const saindo = usePrefs((estado) => estado.fila.some(({ codigo, acao }) =>
    codigo === snapshot.codigo && acao.aparelhoId === eu.aparelhoId && acao.tipo === "sair",
  ))
  const campo = useRef<HTMLInputElement>(null)
  const { codigo, rodada, resultado, baralho, itemEmDiscussao } = snapshot
  const reduzirMovimento = useReducedMotion()
  const movimento = useMovimentoRodada(snapshot)
  const novaEntrada = movimento.nova && !reduzirMovimento ? inicioRodada : false
  const cartas = cartasComAtalho(baralho)
  const { voto, votantes, espectadores, votaram, emJaVolto, duvidas } = resumirSala(snapshot, eu, votoOtimista)
  const foraDaCurva = votantes.filter((p) => resultado?.consenso?.foraDaCurva.includes(p.aparelhoId))
  const marcaPropria = marcaResultado(resultado?.consenso ?? null, eu.aparelhoId)
  const votante = eu.papel === "Votante"
  const podeVotar = votante && !rodada.revelada && !eu.jaVolto
  const alternarMudo = () => prefs.getState().atualizar({ mudo: !mudo })
  const revelar = () => void enviar({ tipo: "revelar" })
  const novaRodada = () => void enviar({ tipo: "novaRodada" })
  const desfazer = () => void enviar({ tipo: "desfazerVoto" })
  const duvida = () => void enviar({ tipo: "alternarTenhoDuvida" })
  const jaVolto = () => void enviar({ tipo: "alternarJaVolto" })
  const editar = () => setItem(itemEmDiscussao)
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
    { hotkey: "R", callback: revelar, options: { enabled: !rodada.revelada } },
    { hotkey: "N", callback: novaRodada },
    { hotkey: "T", callback: editar },
    { hotkey: "M", callback: alternarMudo },
    { hotkey: "?", callback: () => setPainel("atalhos") },
  ], { ignoreInputs: true, preventDefault: true, requireReset: true })

  function salvarItem() {
    setItem(null)
    if (item !== null && item.trim() !== itemEmDiscussao) {
      void enviar({ tipo: "trocarItemEmDiscussao", itemEmDiscussao: item.trim() })
    }
  }

  function copiar() {
    void copiarConvite(codigo).then(
      () => setAviso("Link copiado."),
      () => setAviso("Não foi possível copiar. Use o endereço desta página."),
    )
  }

  const sair = () => void enviar({ tipo: "sair" })

  const href = /^https?:\/\//i.test(itemEmDiscussao) ? itemEmDiscussao : undefined
  const situacao = rodada.revelada ? "Cartas reveladas" : "Votação aberta"
  const progresso = <VoteProgress count={votaram} total={votantes.length}
    pct={!rodada.revelada && emJaVolto.length ? `${emJaVolto.length} já volta` : undefined} />
  const botaoRevelar = <ActionButton className="w-full" size="lg" label="Revelar" kbd="R" icon={<Icon name="eye" />} onClick={revelar} />
  const pendentes = snapshot.pendentes.length
  const avisoRevelar = snapshot.avisoRevelacao && <p className="sala-ajuda text-warning" role="status">
    {pendentes > 0 && `Há ${pendentes} ${pendentes === 1 ? "pendente" : "pendentes"}. `}
    {duvidas.length > 0 && "Há quem tenha dúvida."}
  </p>
  const controlesVoto = <div className="sala-estados">
    <StatusToggle label={<><span className="sala-desktop">Tenho dúvida</span><span className="sala-mobile">Dúvida</span></>} pressed={eu.tenhoDuvida} onPressedChange={duvida} />
    <StatusToggle kind="jaVolto" pressed={eu.jaVolto} onPressedChange={jaVolto} />
  </div>
  const estadoDe = (p: ParticipanteSala) => estadoParticipante(p, p.aparelhoId === eu.aparelhoId ? voto !== null : p.votou)
  const nomeDe = (p: ParticipanteSala) => p.aparelhoId === eu.aparelhoId ? `${p.nome} (você)` : p.nome

  return <div className="sala">
    <AppHeader homeHref="/" center={<div className="sala-header-centro">
      <h1>{snapshot.nome}</h1><StatusPill label={situacao} tone={rodada.revelada ? "done" : "live"} />
    </div>} actions={<>
      {!votante && <span className="sala-desktop sala-papel"><Icon name="eye" /> Espectador</span>}
      <div className="sala-desktop"><RoomCodeField code={codigo} onCopy={copiar} /></div>
      <ActionButton className="sala-mobile" size="icon" tone="secondary" aria-label="Copiar link" icon={<Icon name="share" />} onClick={copiar} />
      <ThemeButton />
      <ActionButton className="sala-desktop" size="sm" tone="secondary" disabled={saindo} label={saindo ? "Saindo…" : "Sair"} icon={<Icon name="sign-out" />} onClick={sair} />
    </>} />
    <motion.main className="sala-corpo"
      initial={reduzirMovimento ? false : { opacity: 0.6, y: 6 }}
      animate={entrada} transition={{ duration: 0.2, ease: easeOut }}>
      {status === "reconectando" && <StatusPill tone="reconnecting" />}
      {aviso && <p className="sala-ajuda" role="status">{aviso}</p>}
      <div className="sala-mobile sala-mobile-titulo">
        <span>SALA {codigo}</span>
        <div><h1>{snapshot.nome}</h1><StatusPill label={rodada.revelada ? situacao : "aberta"} tone={rodada.revelada ? "done" : "live"} /></div>
      </div>
      <div className={`sala-item${item !== null ? " sala-editando" : ""}`}>
        {item === null
          ? <TopicField mode="read" value={itemEmDiscussao || "Adicionar item"} href={href} />
          : <TopicField mode="edit" value={item} ref={campo} onValueChange={setItem}
            placeholder="Cole um link ou escreva o nome" onBlur={salvarItem}
            onKeyDown={(event) => {
              if (event.key === "Escape") setItem(null)
              if (event.key === "Enter") salvarItem()
            }} />}
        {item === null && <ActionButton size="sm" tone="ghost" label="Editar" kbd="T" onClick={editar} aria-label="Editar Item em discussão" />}
      </div>
      <div className="sala-colunas">
        <div className="sala-principal">
          {resultado && <ResultadoSala key={rodada.id} snapshot={snapshot} resultado={resultado}
            atraso={reduzirMovimento ? null : movimento.resultado} />}
          <motion.div key={rodada.id} className={`sala-tiles${rodada.revelada ? "" : " sala-desktop"}`}
            initial={novaEntrada} animate={entrada} transition={{ duration: 0.16, ease: easeOut }}>
            {votantes.map((p) => {
              const estado = estadoDe(p)
              const identidade = { name: p.nome, initials: iniciais(p.nome), you: p.aparelhoId === eu.aparelhoId }
              return resultado
                ? <ParticipantTile key={p.aparelhoId} {...identidade} disconnected={p.desconectado} state="revealed"
                  value={p.voto ?? null} flag={marcaResultado(resultado.consenso, p.aparelhoId)}
                  revealDelay={reduzirMovimento ? undefined : movimento.cartas.get(p.aparelhoId)} />
                : <ParticipantTile key={p.aparelhoId} {...identidade} state={estado === "espectador" ? "pendente" : estado}
                  voteFeedback={identidade.you ? voto : null} />
            })}
          </motion.div>
          {!rodada.revelada && <div className="sala-mobile sala-aberta-mobile">
            <motion.div key={rodada.id} className="sala-painel" initial={novaEntrada}
              animate={entrada} transition={{ duration: 0.16, ease: easeOut }}>{progresso}</motion.div>
            <div className="sala-painel sala-lista">
              {snapshot.participantes.map((p) => <MemberRow key={p.aparelhoId} name={nomeDe(p)} initials={iniciais(p.nome)} status={estadoDe(p)}
                voteFeedback={p.aparelhoId === eu.aparelhoId ? voto : null} />)}
            </div>
            <div className="sala-mobile-acoes">
              {botaoRevelar}
              <ActionButton tone="secondary" size="lg" label="Editar item" onClick={editar} />
            </div>
            {avisoRevelar}
          </div>}
          {!rodada.revelada && votante && <section className="sala-painel sala-voto">
            <div className="sala-voto-topo">
              <div className="sala-desktop">
                <h2 className="sala-legenda">Seu voto</h2>
                <p className="sala-voto-titulo">{eu.jaVolto ? "Você está fora." : voto !== null ? <>Você votou <span>{voto} pontos</span>.</> : "Escolha sua carta."}</p>
                <p className="sala-ajuda">{eu.jaVolto ? "Desligue Já volto para votar." : "Dá para trocar até a revelação. Ninguém vê o seu voto antes disso."}</p>
              </div>
              <p className="sala-mobile sala-ajuda">{eu.jaVolto ? "Você está fora. Desligue para votar." : voto !== null ? `Você votou ${voto} pontos.` : "Escolha sua carta."}</p>
              <div>{controlesVoto}<p className="sala-desktop sala-ajuda sala-estados-ajuda">Avise o time sem sair da rodada.</p></div>
            </div>
            <div className="sala-voto-base">
              <div className="sala-cartas" style={{ "--cartas": cartas.length } as CSSProperties}>
                {cartas.map(({ voto: carta, atalho }) => <VoteKey key={carta} value={carta} shortcut={atalho} disabled={!podeVotar}
                  selected={voto === carta} onSelectedChange={(selecionado) => selecionado ? votar(carta) : desfazer()} />)}
              </div>
              <div className="sala-desktop sala-teclas">
                <span className="sala-ajuda"><Kbd>1</Kbd> – <Kbd>{cartas.length}</Kbd> votar</span>
                <ActionButton size="sm" tone="ghost" label="Limpar" kbd="Esc" disabled={voto === null} onClick={desfazer} />
              </div>
            </div>
          </section>}
        </div>
        <aside className="sala-lateral">
          {resultado ? <>
            {votante && <section className="sala-painel sala-proximo">
              <h2 className="sala-legenda">Seu voto</h2>
              <p className="sala-voto-revelado">
                <strong>{voto ?? "—"}</strong>
                {marcaPropria === "consensus" ? "no consenso" : marcaPropria === "outlier" ? "fora da curva" : voto === null ? "Sem voto" : ""}
              </p>
            </section>}
            <section className="sala-painel sala-proximo">
              <h2 className="sala-legenda">Próximo passo</h2>
              <p className="sala-proximo-titulo">{foraDaCurva.length ? "Ouça as pontas antes de votar de novo." : resultado.consenso ? "Discuta o resultado com o time." : "Conversem antes de votar de novo."}</p>
              {foraDaCurva.length > 0 && <p className="sala-ajuda">
                {foraDaCurva.map((p) => `${p.nome} (${p.voto})`).join(", ")} {foraDaCurva.length === 1 ? "ficou" : "ficaram"} longe do consenso.
              </p>}
              {votante && controlesVoto}
              <ActionButton className="w-full" size="lg" label="Nova rodada" kbd="N" icon={<Icon name="refresh" />} onClick={novaRodada} />
              <p className="sala-ajuda">Zera os votos de todos os participantes.</p>
            </section>
          </> : null}
          <section className={`sala-painel sala-progresso${rodada.revelada ? "" : " sala-desktop"}`}>
            <h2 className="sala-legenda">{rodada.revelada ? "Participação" : "Progresso"}</h2>
            {progresso}
            {!rodada.revelada && <>
              {(duvidas.length > 0 || emJaVolto.length > 0) && <div className="sala-progresso-detalhes">
                {duvidas.length > 0 && <><p className="sala-ajuda">Com dúvida</p>{duvidas.map((p) => <div className="text-primary" key={p.aparelhoId}><Icon name="question" /><span>{nomeDe(p)}</span><small>esclareça antes de revelar</small></div>)}</>}
                {emJaVolto.length > 0 && <><p className="sala-ajuda">Já volto</p>{emJaVolto.map((p) => <div className="text-muted-foreground" key={p.aparelhoId}><Icon name="coffee" /><span>{nomeDe(p)}</span><small>não conta como pendente</small></div>)}</>}
              </div>}
              {botaoRevelar}
              {avisoRevelar}
            </>}
          </section>
          {espectadores.length > 0 && <section className="sala-desktop sala-painel sala-lista">
            <h2 className="sala-legenda">Espectadores · {espectadores.length}</h2>
            {espectadores.map((p) => <MemberRow key={p.aparelhoId} name={nomeDe(p)} initials={iniciais(p.nome)} status={estadoDe(p)} />)}
            {!rodada.revelada && <p className="sala-ajuda mt-2">Espectadores acompanham a rodada sem votar.</p>}
          </section>}
          {!rodada.revelada && <section className="sala-desktop sala-painel">
            <h2 className="sala-legenda">Convidar o time</h2>
            <div className="sala-convite"><span>{window.location.host}/s/{codigo}</span><ActionButton size="sm" tone="secondary" label="Copiar" onClick={copiar} /></div>
          </section>}
          <section className="sala-painel sala-opcoes">
            <h2 className="sala-legenda">Baralho</h2>
            <RadioGroup aria-label="Baralho" value={baralho} onValueChange={(novo: Baralho) => {
              if (novo !== baralho) {
                prefs.getState().atualizar({ ultimoBaralho: novo })
                void enviar({ tipo: "trocarBaralho", baralho: novo })
              }
            }} className="sala-baralho">
              {BARALHOS.map((valor) => <SegmentOption key={valor} value={valor} label={valor} compact />)}
            </RadioGroup>
            <p className="sala-ajuda">Trocar o Baralho abre uma nova rodada e zera os votos.</p>
            <div className="sala-opcoes-botoes">
              {!rodada.revelada && <ActionButton size="sm" tone="secondary" label="Nova rodada" kbd="N" onClick={novaRodada} />}
              <ActionButton size="sm" tone="secondary" label="Participantes" icon={<Icon name="users" />} onClick={() => setPainel("participantes")} />
              <ActionButton size="sm" tone="secondary" label="Meu perfil" onClick={() => setPainel("perfil")} />
              <StatusToggle kind="mute" pressed={mudo} onPressedChange={alternarMudo} />
              <ActionButton size="sm" tone="secondary" label="Atalhos" kbd="?" onClick={() => setPainel("atalhos")} />
              <ActionButton className="sala-mobile" size="sm" tone="secondary" label={saindo ? "Saindo…" : "Sair"} disabled={saindo} onClick={sair} icon={<Icon name="sign-out" />} />
            </div>
          </section>
        </aside>
      </div>
    </motion.main>
    <Dialog.Root open={painel !== null} onOpenChange={(aberto) => { if (!aberto) setPainel(null) }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Popup className="sala-dialog">
          <Dialog.Title>{painel === "atalhos" ? "Atalhos" : painel === "perfil" ? "Meu perfil" : "Participantes"}</Dialog.Title>
          {painel === "atalhos" && <dl className="sala-atalhos">
            {atalhos.map(([tecla, acao]) => <div key={tecla}><dt><Kbd>{tecla}</Kbd></dt><dd>{acao}</dd></div>)}
          </dl>}
          {painel === "perfil" && <Perfil eu={eu} onSalvar={(nome, papel) => {
            if (nome !== eu.nome) void enviar({ tipo: "renomear", nome })
            if (papel !== eu.papel) void enviar({ tipo: "trocarPapel", papel })
            setPainel(null)
          }} />}
          {painel === "participantes" && <div className="sala-lista">
            {snapshot.participantes.map((p) => <MemberRow key={p.aparelhoId} name={nomeDe(p)} initials={iniciais(p.nome)} status={estadoDe(p)}
              onRemove={p.aparelhoId === eu.aparelhoId ? undefined : () => void enviar({ tipo: "remover", alvoId: p.aparelhoId })} />)}
          </div>}
          <Dialog.Close render={<ActionButton size="sm" tone="secondary" label="Fechar" />} />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  </div>
}

function Perfil({ eu, onSalvar }: { eu: ParticipanteSala; onSalvar: (nome: string, papel: Papel) => void }) {
  const [nome, setNome] = useState(eu.nome)
  const [papel, setPapel] = useState(eu.papel)
  return <form className="grid gap-4" onSubmit={(event) => {
    event.preventDefault()
    if (nome.trim()) onSalvar(nome.trim(), papel)
  }}>
    <InputField label="Seu nome" value={nome} onValueChange={setNome} required />
    <RadioGroup aria-label="Papel na sala" value={papel} onValueChange={setPapel} className="grid gap-2">
      <RoleOption role="Votante" />
      <RoleOption role="Espectador" />
    </RadioGroup>
    <ActionButton type="submit" label="Salvar" disabled={!nome.trim()} />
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
  return <section className="sala-painel sala-resultado" aria-label="Resultado da rodada">
    {unanimidade && <motion.div
      className={`sala-unanimidade${atraso === null ? "" : " sala-unanimidade-celebrar"}`}
      style={{ "--atraso-unanimidade": `${atrasoUnanimidade}s` } as CSSProperties}
      initial={atraso === null ? false : { opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.22, delay: atrasoUnanimidade, ease: easeOut }}
      role="status"><Icon name="check" /> Unanimidade · {consenso?.voto} pontos</motion.div>}
    <motion.div className="sala-metricas" initial={atraso === null ? false : inicioResultado}
      animate={entrada} transition={{ duration: duracaoResultado, delay: atraso ?? 0, ease: easeOut }}>
      <Metric label="Mais votado" value={consenso?.voto ?? "—"} caption={consenso ? `${consenso.noConsenso.length} de ${metricas.quantidade} votos` : "Sem consenso"} tone={consenso ? "accent" : "default"} />
      <Metric label="Média" value={formatar(metricas.media)} caption="pontos" />
      <Metric label="Mediana" value={formatar(mediana)} caption="pontos" />
      <Metric label="Amplitude" value={amplitude} caption={metricas.minimo !== metricas.maximo ? "intervalo dos votos" : "pontos"} />
    </motion.div>
    <motion.div className="sala-grafico" initial={atraso === null ? false : inicioResultado}
      animate={entrada} transition={{ duration: duracaoResultado, delay: atrasoGrafico, ease: easeOut }}>
      <ConsensusScale deck={cartasDoBaralho(snapshot.baralho)} counts={frequencias} top={consenso?.voto} />
    </motion.div>
  </section>
}
