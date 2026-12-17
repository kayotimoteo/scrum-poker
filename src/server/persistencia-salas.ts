import "@tanstack/react-start/server-only"
import { Database } from "bun:sqlite"
import { mkdirSync } from "node:fs"
import { dirname } from "node:path"
import type { Sala } from "../domain/sala"

export interface PersistenciaSalas {
  carregar(): Sala[]
  gravar(sala: Sala): void
  remover(codigo: string): void
}

export function abrirPersistenciaSalas(
  caminho = process.env.DATABASE_PATH ?? "./data/scrum-poker.sqlite",
): PersistenciaSalas & { fechar(): void } {
  if (caminho !== ":memory:") mkdirSync(dirname(caminho), { recursive: true })
  const banco = new Database(caminho)
  try {
    banco.exec("PRAGMA journal_mode = WAL")
    banco.exec("CREATE TABLE IF NOT EXISTS salas (codigo TEXT PRIMARY KEY, estado TEXT NOT NULL)")
    const listar = banco.query<{ estado: string }, []>("SELECT estado FROM salas")
    const gravar = banco.query<never, [string, string]>(`
      INSERT INTO salas (codigo, estado) VALUES (?, ?)
      ON CONFLICT (codigo) DO UPDATE SET estado = excluded.estado
    `)
    const remover = banco.query<never, [string]>("DELETE FROM salas WHERE codigo = ?")

    return {
      carregar: () => listar.all().map(({ estado }) => JSON.parse(estado) as Sala),
      gravar: (sala) => { gravar.run(sala.codigo, JSON.stringify(sala)) },
      remover: (codigo) => { remover.run(codigo) },
      fechar: () => banco.close(),
    }
  } catch (erro) {
    banco.close()
    throw erro
  }
}
