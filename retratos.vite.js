// Retratos de los peloteros LIDOM (retratos/lidom-2026, hechos con generador-de-imagen/): la web los sirve en
// /retratos/lidom-2026/{id}.webp con un índice { [id]: { t: equipo, v: versión } } que lee src/lib/photos.ts
// (y la app, desde la web). Solo van los que no están por rehacer. La versión es un pedazo del hash del archivo:
// cuando se rehace un retrato cambia la dirección y nadie se queda con el viejo guardado.
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const SEASON = 'lidom-2026'
const BASE = `/retratos/${SEASON}/`
// Los nombres de retratos.json con su id de equipo (server/config/constants.js)
const TEAMS = { Águilas: 667, Toros: 668, Estrellas: 669, Gigantes: 670, Escogido: 671, Licey: 672 }

const readIndex = (root) => {
  const dir = resolve(root, 'retratos', SEASON)
  const list = existsSync(join(dir, 'retratos.json')) ? JSON.parse(readFileSync(join(dir, 'retratos.json'), 'utf8')) : []
  const index = {}
  for (const entry of list) {
    const team = TEAMS[entry.equipo]
    const file = join(dir, `${entry.id}.webp`)
    if (entry.por_rehacer || !team || !Number.isInteger(entry.id) || !existsSync(file)) continue
    index[entry.id] = { t: team, v: createHash('sha1').update(readFileSync(file)).digest('hex').slice(0, 8) }
  }
  return { dir, index }
}

export const retratos = () => {
  let root = process.cwd()
  let outDir = resolve(root, 'dist')
  return {
    name: 'el-play-retratos',
    configResolved(config) {
      root = config.root
      outDir = resolve(config.root, config.build.outDir)
    },
    // En desarrollo se sirven directo de retratos/ (el índice se arma en cada pedido: así se ven los rehechos)
    configureServer(server) {
      let current = null
      server.middlewares.use(BASE, (req, res, next) => {
        const name = (req.url || '').split('?')[0].replace(/^\//, '')
        if (name === 'indice.json' || !current) current = readIndex(root)
        if (name === 'indice.json') {
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(current.index))
          return
        }
        const id = /^(\d+)\.webp$/.exec(name)?.[1]
        if (!id || !current.index[id]) return next()
        res.setHeader('Content-Type', 'image/webp')
        res.end(readFileSync(join(current.dir, `${id}.webp`)))
      })
    },
    closeBundle() {
      const { dir, index } = readIndex(root)
      const target = join(outDir, 'retratos', SEASON)
      mkdirSync(target, { recursive: true })
      for (const id of Object.keys(index)) copyFileSync(join(dir, `${id}.webp`), join(target, `${id}.webp`))
      writeFileSync(join(target, 'indice.json'), JSON.stringify(index))
      console.log(`[retratos] ${Object.keys(index).length} retratos en ${BASE}`)
    }
  }
}
