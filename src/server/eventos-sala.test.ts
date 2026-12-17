import { afterEach, expect, test } from "bun:test"
import { criarEventosSala } from "./eventos-sala"
import { abrirPersistenciaSalas } from "./persistencia-salas"
import { RegistroSalas } from "./registro-salas"

const bancos: ReturnType<typeof abrirPersistenciaSalas>[] = []
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.fechar()
})

function preparar() {
  const banco = abrirPersistenciaSalas(":memory:")
  bancos.push(banco)
  let agora = 0
  const registro = new RegistroSalas(banco, { agora: () => agora })
  const codigo = registro.criarSala({ nome: "Sala", baralho: 13, itemEmDiscussao: "" })
  const rodadaId = registro.obter(codigo)!.rodada.id
  const ana = { aparelhoId: "ana", rodadaId }
  registro.aplicar(codigo, { ...ana, id: "1", tipo: "entrar", nome: "Ana", papel: "Votante" })
  registro.aplicar(codigo, {
    aparelhoId: "bia", rodadaId, id: "2", tipo: "entrar", nome: "Bia", papel: "Votante",
  })
  const pulsos = new Set<() => void>()
  const agendados = new Map<() => void, number>()
  const eventos = criarEventosSala(registro, {
    agora: () => agora,
    aCada(ms, emitir) {
      expect(ms).toBe(15_000)
      pulsos.add(emitir)
      return () => { pulsos.delete(emitir) }
    },
    depois(ms, emitir) {
      agendados.set(emitir, agora + ms)
      return () => { agendados.delete(emitir) }
    },
  })
  return {
    registro, codigo, ana, eventos,
    avancar(ms: number) {
      agora += ms
      for (const [emitir, instante] of [...agendados]) {
        if (instante <= agora && agendados.delete(emitir)) emitir()
      }
    },
    pulsar: () => { for (const emitir of pulsos) emitir() },
  }
}

const decodificar = (valor?: Uint8Array) => new TextDecoder().decode(valor)

test("envia snapshot inicial e projeta cada mudança para o aparelho que a recebe", async () => {
  const { codigo, eventos, registro, ana } = preparar()
  const eva = { aparelhoId: "eva", rodadaId: ana.rodadaId }
  registro.aplicar(codigo, { ...eva, id: "eva-entra", tipo: "entrar", nome: "Eva", papel: "Espectador" })
  const leitorAna = eventos(codigo, "ana").getReader()
  const leitorBia = eventos(codigo, "bia").getReader()
  for (const leitor of [leitorAna, leitorBia]) {
    expect(decodificar((await leitor.read()).value)).toContain('event: snapshot\ndata: {"codigo":')
  }

  registro.aplicar(codigo, { ...ana, id: "3", tipo: "votar", voto: 8 })
  expect(decodificar((await leitorAna.read()).value)).toContain('"voto":8')
  const paraBia = decodificar((await leitorBia.read()).value)
  expect(paraBia).toContain('"votou":true')
  expect(paraBia).not.toContain('"voto":8')

  registro.aplicar(codigo, { ...eva, id: "4", tipo: "revelar" })
  expect(decodificar((await leitorBia.read()).value)).toContain('"voto":8')
  await leitorAna.cancel()
  await leitorBia.cancel()
})

test("emite sinal de vida e só desconecta o aparelho ao fechar sua última aba", async () => {
  const { codigo, eventos, registro, pulsar } = preparar()
  registro.registrarConexao(codigo, "ana", false)
  const abortar = new AbortController()
  const primeira = eventos(codigo.toLowerCase(), "ana", abortar.signal).getReader()
  const segunda = eventos(codigo, "ana").getReader()
  await segunda.read()
  expect(registro.obter(codigo)?.participantes[0].conectado).toBe(true)

  abortar.abort()
  expect(registro.obter(codigo)?.participantes[0].conectado).toBe(true)
  pulsar()
  expect(decodificar((await segunda.read()).value)).toBe("event: sinal-de-vida\ndata: {}\n\n")
  await segunda.cancel()
  expect(registro.obter(codigo)?.participantes[0].conectado).toBe(false)
})

test("distingue Sala perdida de Sala expirada no acesso inicial e no stream ativo", async () => {
  const { codigo, eventos, avancar, pulsar } = preparar()
  const ausente = eventos("ZZZZZZ", "ana").getReader()
  expect(decodificar((await ausente.read()).value)).toContain("event: sala-perdida")
  expect((await ausente.read()).done).toBe(true)
  const ativo = eventos(codigo, "ana").getReader()
  await ativo.read()
  avancar(12 * 60 * 60 * 1_000)
  pulsar()
  expect(decodificar((await ativo.read()).value)).toContain("event: sala-expirada")
  expect((await ativo.read()).done).toBe(true)
})

test("publica o fim da tolerância de desconexão mesmo sem ações na Sala", async () => {
  const { codigo, eventos, avancar } = preparar()
  const ana = eventos(codigo, "ana").getReader()
  const bia = eventos(codigo, "bia").getReader()
  await bia.read()
  await ana.cancel()
  const duranteTolerancia = decodificar((await bia.read()).value)
  expect(duranteTolerancia).toContain('"pendentes":["ana","bia"]')
  avancar(10_001)
  const depoisDaTolerancia = decodificar((await bia.read()).value)
  expect(depoisDaTolerancia).toContain('"pendentes":["bia"]')
  expect(depoisDaTolerancia).toContain('"desconectado":true')
  await bia.cancel()
})
