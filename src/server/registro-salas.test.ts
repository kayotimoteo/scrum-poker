import { afterEach, expect, test } from "bun:test"
import type { Sala } from "../domain/sala"
import { abrirPersistenciaSalas } from "./persistencia-salas"
import { RegistroSalas, type OpcoesRegistroSalas } from "./registro-salas"

const dados = { nome: "Planejamento", baralho: 13, itemEmDiscussao: "Próxima entrega" } as const
const bancos: ReturnType<typeof abrirPersistenciaSalas>[] = []

function prepararRegistro(aleatorio?: OpcoesRegistroSalas["aleatorio"]) {
  const banco = abrirPersistenciaSalas(":memory:")
  bancos.push(banco)
  let tempo = 0
  const opcoes = { agora: () => tempo, aleatorio }
  return {
    registro: new RegistroSalas(banco, opcoes),
    reiniciar: () => new RegistroSalas(banco, opcoes),
    avancar: (ms: number) => { tempo += ms },
  }
}

afterEach(() => {
  for (const banco of bancos.splice(0)) banco.fechar()
})

test("subscribe recebe um estado por mudança até cancelar a assinatura", () => {
  const { registro } = prepararRegistro()
  const codigo = registro.criarSala(dados)
  const rodadaId = registro.obter(codigo)!.rodada.id
  const recebidas: Sala[] = []
  const cancelar = registro.subscribe(codigo.toLowerCase(), (sala: Sala) => recebidas.push(sala))
  const entrada = {
    id: "entrada", aparelhoId: "ana", rodadaId, tipo: "entrar", nome: "Ana", papel: "Votante",
  } as const
  const atualizada = registro.aplicar(codigo, entrada)!
  registro.aplicar(codigo, entrada)
  expect(recebidas).toEqual([atualizada])
  cancelar()
  registro.aplicar(codigo, { ...entrada, id: "saída", tipo: "sair" })
  expect(recebidas).toEqual([atualizada])
})

test("registrar conexão e desconexão avisa assinantes sem renovar a expiração", () => {
  const { registro, reiniciar, avancar } = prepararRegistro()
  const codigo = registro.criarSala(dados)
  const rodadaId = registro.obter(codigo)!.rodada.id
  registro.aplicar(codigo, {
    aparelhoId: "ana", rodadaId, id: "entrada", tipo: "entrar", nome: "Ana", papel: "Votante",
  })
  const presencas: boolean[] = []
  registro.subscribe(codigo, (sala) => presencas.push(sala.participantes[0].conectado))

  avancar(1_000)
  registro.registrarConexao(codigo, "ana", false)
  registro.registrarConexao(codigo, "ana", true)
  registro.registrarConexao(codigo, "ana", false)
  avancar(10_000)
  registro.registrarConexao(codigo, "ana", false)

  expect(presencas).toEqual([false, true, false])
  expect(reiniciar().obter(codigo)).toMatchObject({
    ultimaAcaoEm: 0,
    participantes: [{ conectado: false, vistoEm: 1_000 }],
  })
})

test("a criação tenta outro Código da sala quando o primeiro já existe no SQLite", () => {
  let sorteios = 0
  const { registro, reiniciar } = prepararRegistro(() => sorteios++ < 12 ? 0 : 0.99)
  const primeiro = registro.criarSala(dados)
  const recarregado = reiniciar()
  const segundo = recarregado.criarSala({ ...dados, nome: "Outra Sala" })
  expect(primeiro).toBe("AAAAAA")
  expect(segundo).toBe("999999")
  expect(recarregado.obter(primeiro)?.nome).toBe(dados.nome)
})

test("o primeiro aparelho recria uma Sala perdida com uma Rodada vazia", () => {
  const { registro, reiniciar } = prepararRegistro()
  const codigo = "AB23YZ"
  const recriada = registro.recriarSePerdida({ ...dados, codigo: " ab23yz " })
  expect(recriada).toMatchObject({
    ...dados,
    codigo,
    participantes: [],
    acoesRecentes: [],
    rodada: { revelada: false },
  })
  registro.aplicar(codigo, {
    id: "entrada", aparelhoId: "ana", rodadaId: recriada!.rodada.id,
    tipo: "entrar", nome: "Ana", papel: "Votante",
  })
  const recarregado = reiniciar()
  expect(recarregado.recriarSePerdida({ ...dados, codigo, nome: "Nome antigo", baralho: 8 }))
    .toMatchObject({ ...dados, rodada: recriada!.rodada, participantes: [{ aparelhoId: "ana" }] })
})

test("a varredura e o carregamento removem Salas após 12 h sem ação", () => {
  const { registro, reiniciar, avancar } = prepararRegistro()
  const prazo = 12 * 60 * 60 * 1_000
  const codigo = registro.criarSala(dados)
  const outroCodigo = registro.criarSala(dados)

  avancar(prazo - 1)
  registro.varrerExpiradas()
  expect(registro.obter(codigo)?.codigo).toBe(codigo)
  avancar(1)
  expect(registro.obter(outroCodigo)).toBeUndefined()
  registro.varrerExpiradas()
  expect(registro.obter(codigo)).toBeUndefined()

  // Com o relógio recuado, só uma exclusão real no SQLite impede o retorno.
  avancar(-1)
  expect(reiniciar().obter(codigo)).toBeUndefined()
  expect(reiniciar().obter(outroCodigo)).toBeUndefined()

  const codigoExpiradoNoBoot = registro.criarSala(dados)
  avancar(prazo)
  expect(reiniciar().obter(codigoExpiradoNoBoot)).toBeUndefined()
  avancar(-1)
  expect(reiniciar().obter(codigoExpiradoNoBoot)).toBeUndefined()
})

test("uma Sala e sua Rodada continuam no SQLite após reiniciar o registro", () => {
  const { registro, reiniciar, avancar } = prepararRegistro()
  const codigo = registro.criarSala(dados)
  const sala = registro.obter(codigo.toLowerCase())!
  expect(sala).toMatchObject({ codigo, ...dados })

  const acao = { aparelhoId: "ana", rodadaId: sala.rodada.id }
  registro.aplicar(codigo, { ...acao, id: "entrada", tipo: "entrar", nome: "Ana", papel: "Votante" })
  avancar(1_000)
  registro.aplicar(codigo, { ...acao, id: "voto", tipo: "votar", voto: 8 })

  const recarregada = reiniciar().obter(codigo)
  expect(recarregada).toMatchObject({
    ...dados,
    rodada: sala.rodada,
    ultimaAcaoEm: 1_000,
    acoesRecentes: ["entrada", "voto"],
    participantes: [{ aparelhoId: "ana", voto: 8, conectado: false }],
  })
})

test("uma Sala expirada no reinício não pode ser recriada nem ter seu código reutilizado", () => {
  let sorteios = 0
  const { registro, reiniciar, avancar } = prepararRegistro(() => sorteios++ < 12 ? 0 : 0.99)
  const codigo = registro.criarSala(dados)
  avancar(12 * 60 * 60 * 1_000)
  const recarregado = reiniciar()
  expect(recarregado.recriarSePerdida({ ...dados, codigo: codigo.toLowerCase() })).toBeUndefined()
  expect(reiniciar().criarSala(dados)).toBe("999999")
})
