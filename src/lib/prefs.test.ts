import { expect, test } from "bun:test"
import { criarPrefs } from "./prefs"

function armazenamentoEmMemoria(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  const dados = new Map<string, string>()
  return {
    getItem: (chave) => dados.get(chave) ?? null,
    setItem: (chave, valor) => { dados.set(chave, valor) },
    removeItem: (chave) => { dados.delete(chave) },
  }
}

test("preferências começam com os padrões e mantêm a identidade do aparelho ao recarregar", () => {
  const storage = armazenamentoEmMemoria()
  const prefs = criarPrefs(storage)
  expect(prefs.getState()).toMatchObject({
    aparelhoId: null, nome: "", papel: "Votante", tema: "sistema",
    mudo: false, volume: 0.2, ultimaSala: null,
  })

  const id = prefs.getState().inicializar()
  const recargaSemEdicao = criarPrefs(storage)
  expect(recargaSemEdicao.getState().inicializar()).toBe(id)
  prefs.getState().atualizar({
    nome: "João", papel: "Espectador", tema: "claro", mudo: true, volume: 0.4,
    ultimoNomeSala: "Time", ultimoBaralho: 20,
    ultimaSala: { codigo: "ABC234", nome: "Time", baralho: 20, itemEmDiscussao: "Revisão" },
  })

  const recarga = criarPrefs(storage)
  expect(recarga.getState().inicializar()).toBe(id)
  expect(recarga.getState()).toMatchObject({
    aparelhoId: id, nome: "João", papel: "Espectador", tema: "claro", mudo: true, volume: 0.4,
    ultimoNomeSala: "Time", ultimoBaralho: 20,
    ultimaSala: { codigo: "ABC234", nome: "Time", baralho: 20, itemEmDiscussao: "Revisão" },
  })
})
