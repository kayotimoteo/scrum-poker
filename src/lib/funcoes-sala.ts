import { createServerFn } from "@tanstack/react-start"
import { createHash } from "node:crypto"
import { BARALHOS, cartasDoBaralho, normalizarCodigoSala, type Baralho } from "../domain/codigo-baralho"
import type { AcaoSala, DadosSala, Papel } from "../domain/sala"
import { projetarSala } from "../domain/snapshot"
import { obterRegistroSalas, type DadosCriador } from "../server/registro-salas"

export type CriacaoSala = { nome: string; baralho: Baralho; criador: DadosCriador }
export type AcaoNaSala = { codigo: string; acao: AcaoSala }
export type EntradaNaSala = { codigo: string } & Omit<Extract<AcaoSala, { tipo: "entrar" }>, "tipo">
export type RecriacaoSala = Omit<DadosSala, "rodadaId">

function invalido(campo: string): never {
  throw new Error(`Campo inválido: ${campo}`)
}

function objeto(valor: unknown, campo: string): Record<string, unknown> {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) invalido(campo)
  return valor as Record<string, unknown>
}

function texto(valor: unknown, campo: string): string {
  if (typeof valor !== "string") invalido(campo)
  return valor
}

function obrigatorio(valor: unknown, campo: string): string {
  const valorTexto = texto(valor, campo)
  if (!valorTexto.trim()) invalido(campo)
  return valorTexto
}

function codigoSala(valor: unknown): string {
  return normalizarCodigoSala(texto(valor, "codigo")) ?? invalido("codigo")
}

function validarBaralho(valor: unknown): Baralho {
  return BARALHOS.find((baralho) => baralho === valor) ?? invalido("baralho")
}

function validarPapel(valor: unknown): Papel {
  if (valor !== "Votante" && valor !== "Espectador") invalido("papel")
  return valor
}

function validarAcao(valor: unknown): AcaoSala {
  const dados = objeto(valor, "acao")
  const base = {
    id: obrigatorio(dados.id, "id"),
    aparelhoId: obrigatorio(dados.aparelhoId, "aparelhoId"),
    rodadaId: obrigatorio(dados.rodadaId, "rodadaId"),
  }
  const { tipo } = dados
  switch (tipo) {
    case "entrar":
      return { ...base, tipo, nome: obrigatorio(dados.nome, "nome"), papel: validarPapel(dados.papel) }
    case "remover":
      return { ...base, tipo, alvoId: obrigatorio(dados.alvoId, "alvoId") }
    case "renomear":
      return { ...base, tipo, nome: obrigatorio(dados.nome, "nome") }
    case "trocarPapel":
      return { ...base, tipo, papel: validarPapel(dados.papel) }
    case "votar": {
      const voto = cartasDoBaralho(100).find((carta) => carta === dados.voto) ?? invalido("voto")
      return { ...base, tipo, voto }
    }
    case "trocarItemEmDiscussao":
      return { ...base, tipo, itemEmDiscussao: texto(dados.itemEmDiscussao, "itemEmDiscussao") }
    case "trocarBaralho":
      return { ...base, tipo, baralho: validarBaralho(dados.baralho) }
    case "sair":
    case "desfazerVoto":
    case "alternarTenhoDuvida":
    case "alternarJaVolto":
    case "revelar":
    case "novaRodada":
      return { ...base, tipo }
    default:
      return invalido("tipo")
  }
}

export const criarSala = createServerFn({ method: "POST" })
  .validator((entrada: CriacaoSala): CriacaoSala => {
    const dados = objeto(entrada, "sala")
    const criador = objeto(dados.criador, "criador")
    return {
      nome: obrigatorio(dados.nome, "nome"),
      baralho: validarBaralho(dados.baralho),
      criador: {
        aparelhoId: obrigatorio(criador.aparelhoId, "aparelhoId"),
        nome: obrigatorio(criador.nome, "nome"),
        papel: validarPapel(criador.papel),
      },
    }
  })
  .handler(({ data: { nome, baralho, criador } }) =>
    obterRegistroSalas().criarSala({ nome, baralho, itemEmDiscussao: "" }, criador),
  )

export const entrar = createServerFn({ method: "POST" })
  .validator((entrada: EntradaNaSala) => {
    const dados = objeto(entrada, "entrada")
    return { codigo: codigoSala(dados.codigo), acao: validarAcao({ ...dados, tipo: "entrar" }) }
  })
  .handler(({ data: { codigo, acao } }) => {
    const registro = obterRegistroSalas()
    const sala = registro.aplicar(codigo, acao)
    return sala
      ? { status: "ok" as const, snapshot: projetarSala(sala, acao.aparelhoId, Date.now()) }
      : { status: registro.motivoAusencia(codigo) }
  })

export const enviarAcao = createServerFn({ method: "POST" })
  .validator((entrada: AcaoNaSala): AcaoNaSala => {
    const dados = objeto(entrada, "entrada")
    return { codigo: codigoSala(dados.codigo), acao: validarAcao(dados.acao) }
  })
  .handler(({ data: { codigo, acao } }) => {
    const registro = obterRegistroSalas()
    const sala = registro.aplicar(codigo, acao)
    if (!sala) return { status: registro.motivoAusencia(codigo) }
    return {
      status: "ok" as const,
      ...(acao.tipo === "sair" ? { saiu: !sala.participantes.some((p) => p.aparelhoId === acao.aparelhoId) } : {}),
    }
  })

export const recriarSala = createServerFn({ method: "POST" })
  .validator((entrada: RecriacaoSala): RecriacaoSala => {
    const dados = objeto(entrada, "sala")
    return {
      codigo: codigoSala(dados.codigo),
      nome: obrigatorio(dados.nome, "nome"),
      baralho: validarBaralho(dados.baralho),
      itemEmDiscussao: texto(dados.itemEmDiscussao, "itemEmDiscussao"),
    }
  })
  .handler(({ data }) => {
    const sala = obterRegistroSalas().recriarSePerdida(data)
    return sala
      ? { status: "ok" as const, codigo: sala.codigo, rodadaId: sala.rodada.id }
      : { status: "sala-expirada" as const }
  })

export const salaExiste = createServerFn({ method: "GET" })
  .validator((codigo: string) => codigoSala(codigo))
  .handler(({ data: codigo }) => obterRegistroSalas().obter(codigo) !== undefined)

export const consultarConvite = createServerFn({ method: "GET" })
  .validator((codigo: string) => codigoSala(codigo))
  .handler(({ data: codigo }) => {
    const registro = obterRegistroSalas()
    const sala = registro.obter(codigo)
    if (!sala) return registro.motivoAusencia(codigo) === "sala-expirada" ? "sala-expirada" as const : null
    const { participantes, rodada } = projetarSala(sala, null, Date.now())
    return {
      nome: sala.nome,
      revelada: rodada.revelada,
      participantes: participantes.map(({ aparelhoId, nome, papel, votou, desconectado, tenhoDuvida, jaVolto }) => ({
        chave: createHash("sha256").update(aparelhoId).digest("hex"),
        nome, papel, votou, desconectado, tenhoDuvida, jaVolto,
      })),
    }
  })
