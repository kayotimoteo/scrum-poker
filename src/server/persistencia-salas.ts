import "@tanstack/react-start/server-only"
import { Database } from "bun:sqlite"
import { mkdirSync } from "node:fs"
import { dirname } from "node:path"
import type { Sala } from "../domain/sala"

export interface PersistenciaSalas {
  carregar(): Sala[]
  gravar(sala: Sala): void
  expirar(codigo: string, expiradaEm: number): void
  estaExpirada(codigo: string): boolean
  podarExpiradas(ate: number): void
}

export function abrirPersistenciaSalas(
  caminho = process.env.DATABASE_PATH ?? "./data/scrum-poker.sqlite",
): PersistenciaSalas & { fechar(): void } {
  if (caminho !== ":memory:") mkdirSync(dirname(caminho), { recursive: true })
  const banco = new Database(caminho)
  try {
    banco.exec("PRAGMA journal_mode = WAL")
    banco.exec("CREATE TABLE IF NOT EXISTS salas (codigo TEXT PRIMARY KEY, estado TEXT NOT NULL)")
    banco.exec("CREATE TABLE IF NOT EXISTS salas_expiradas (codigo TEXT PRIMARY KEY, expirada_em INTEGER NOT NULL)")
    const listar = banco.query<{ estado: string }, []>("SELECT estado FROM salas")
    const gravar = banco.query<never, [string, string]>(`
      INSERT INTO salas (codigo, estado) VALUES (?, ?)
      ON CONFLICT (codigo) DO UPDATE SET estado = excluded.estado
    `)
    const remover = banco.query<never, [string]>("DELETE FROM salas WHERE codigo = ?")
    const marcarExpirada = banco.query<never, [string, number]>("INSERT INTO salas_expiradas VALUES (?, ?)")
    const expirada = banco.query<{ codigo: string }, [string]>("SELECT codigo FROM salas_expiradas WHERE codigo = ?")
    const podar = banco.query<never, [number]>("DELETE FROM salas_expiradas WHERE expirada_em <= ?")

    return {
      carregar: () => listar.all().map(({ estado }) => ({ historico: [], ...JSON.parse(estado) }) as Sala),
      gravar: (sala) => { gravar.run(sala.codigo, JSON.stringify(sala)) },
      expirar: banco.transaction((codigo, expiradaEm) => {
        marcarExpirada.run(codigo, expiradaEm)
        remover.run(codigo)
      }),
      estaExpirada: (codigo) => expirada.get(codigo) !== null,
      podarExpiradas: (ate) => { podar.run(ate) },
      fechar: () => banco.close(),
    }
  } catch (erro) {
    banco.close()
    throw erro
  }
}
