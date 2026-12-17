import { expect, test } from "bun:test"
import type { SnapshotSala } from "../domain/snapshot"
import { conectar, type StatusConexaoSala } from "./conectar-sala"

class Fonte extends EventTarget {
  fechada = false
  enviados: string[] = []
  send(dados: string) { this.enviados.push(dados) }
  close() { this.fechada = true }
  emitir(evento: string, dados = {}) {
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify({ evento, dados }) }))
  }
  pong() {
    this.dispatchEvent(new MessageEvent("message", { data: "pong" }))
  }
}

function preparar() {
  let agora = 0
  const agendados = new Map<() => void, number>()
  const janela = new EventTarget()
  const documento = Object.assign(new EventTarget(), { visibilityState: "hidden" as DocumentVisibilityState })
  const fontes: Fonte[] = []
  const enderecos: string[] = []
  const estados: StatusConexaoSala[] = []
  const snapshots: SnapshotSala[] = []
  let perdas = 0
  const fechar = conectar("ABC234", "ana e bia",
    (snapshot) => snapshots.push(snapshot),
    (estado) => estados.push(estado), {
      janela, documento,
      criarSocket(url) {
        enderecos.push(url)
        const fonte = new Fonte()
        fontes.push(fonte)
        return fonte
      },
      agendar(ms, executar) {
        agendados.set(executar, agora + ms)
        return () => { agendados.delete(executar) }
      },
      onSalaPerdida: () => { perdas++ },
    })
  return {
    fontes, enderecos, estados, snapshots, documento, janela, fechar, perdas: () => perdas,
    avancar(ms: number) {
      const destino = agora + ms
      for (;;) {
        const proximo = [...agendados].sort((a, b) => a[1] - b[1])[0]
        if (!proximo || proximo[1] > destino) break
        const [executar, instante] = proximo
        agora = instante
        agendados.delete(executar)
        executar()
      }
      agora = destino
    },
  }
}

test("reconecta após 35 s sem pong, mesmo quando chegam snapshots", () => {
  const { fontes, avancar, estados, enderecos, snapshots, fechar } = preparar()
  expect(estados).toEqual(["conectando"])
  expect(enderecos).toEqual(["/api/salas/ABC234/eventos?aparelho=ana+e+bia"])
  fontes[0].emitir("snapshot", { codigo: "ABC234" })
  expect(estados).toEqual(["conectando", "conectado"])
  fontes[0].dispatchEvent(new Event("open"))
  avancar(15_000)
  expect(fontes[0].enviados).toEqual(["ping"])
  fontes[0].pong()
  avancar(34_999)
  fontes[0].emitir("snapshot", { codigo: "ABC234" })
  expect(fontes).toHaveLength(1)
  avancar(1)
  expect(fontes[0].fechada).toBe(true)
  expect(fontes).toHaveLength(2)
  expect(estados.at(-1)).toBe("reconectando")
  fontes[0].emitir("snapshot", { codigo: "ANTIGA" })
  fontes[1].emitir("snapshot", { codigo: "ABC234" })
  expect(snapshots.map((s) => s.codigo)).toEqual(["ABC234", "ABC234", "ABC234"])
  expect(estados.at(-1)).toBe("conectado")
  fechar()
})

test("ao ficar visível, confere a conexão com ping e só reconecta se o pong não vier", () => {
  const { fontes, estados, documento, avancar } = preparar()
  fontes[0]!.dispatchEvent(new Event("open"))
  fontes[0]!.emitir("snapshot")
  documento.visibilityState = "visible"
  documento.dispatchEvent(new Event("visibilitychange"))
  expect(fontes[0]!.enviados).toEqual(["ping"])
  fontes[0]!.pong()
  avancar(3_000)
  expect(fontes).toHaveLength(1)
  expect(estados.at(-1)).toBe("conectado")

  documento.dispatchEvent(new Event("visibilitychange"))
  avancar(2_999)
  expect(fontes).toHaveLength(1)
  expect(estados.at(-1)).toBe("conectado")
  avancar(1)
  expect(fontes).toHaveLength(2)
  expect(estados.at(-1)).toBe("reconectando")
})

test("retoma imediatamente ao voltar à rede ou sair do bfcache", () => {
  const { fontes, janela, documento, fechar, avancar } = preparar()
  documento.dispatchEvent(new Event("visibilitychange"))
  janela.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: false }))
  expect(fontes).toHaveLength(1)
  documento.visibilityState = "visible"
  documento.dispatchEvent(new Event("visibilitychange"))
  avancar(3_000)
  expect(fontes).toHaveLength(2)
  janela.dispatchEvent(new Event("online"))
  expect(fontes).toHaveLength(3)
  janela.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }))
  expect(fontes).toHaveLength(4)
  fechar()
  janela.dispatchEvent(new Event("online"))
  avancar(35_000)
  expect(fontes).toHaveLength(4)
  expect(fontes.every((fonte) => fonte.fechada)).toBe(true)
})

test("tenta novamente quando a conexão cai e entrega Sala perdida para o fluxo de recriação", () => {
  const { fontes, estados, avancar, perdas, janela, fechar } = preparar()
  fontes[0].dispatchEvent(new Event("close"))
  expect(estados.at(-1)).toBe("reconectando")
  expect(fontes[0].fechada).toBe(true)
  avancar(1_000)
  expect(fontes).toHaveLength(2)
  fontes[1].emitir("sala-perdida")
  expect(perdas()).toBe(1)
  expect(fontes[1].fechada).toBe(true)
  janela.dispatchEvent(new Event("online"))
  avancar(35_000)
  expect(fontes).toHaveLength(2)
  fechar()
})
