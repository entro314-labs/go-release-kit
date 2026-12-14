#!/usr/bin/env node
/**
 * Stage the binaries GoReleaser just built into the npm package, and set its version.
 *
 * Reads `dist/artifacts.json` rather than globbing `dist/` — GoReleaser's directory layout
 * (`<id>_<goos>_<goarch>_<variant>`) is an implementation detail that has changed between
 * releases, while the manifest is a documented output. Every binary is copied to
 * `npm/dist/<platform>-<arch>` using Node's names for both, which is what the launcher
 * asks for at runtime.
 *
 *   node npm/prepare.mjs <version>
 */
import { copyFileSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const version = process.argv[2]?.replace(/^v/, '')
if (!version) {
  console.error('usage: node npm/prepare.mjs <version>')
  process.exit(1)
}

/** GoReleaser's names for a platform, and Node's. */
const PLATFORMS = { linux: 'linux', darwin: 'darwin', windows: 'win32' }
const ARCHS = { amd64: 'x64', arm64: 'arm64', '386': 'ia32' }

// A failed restage must not leave the previous version publishable.
rmSync(join(here, 'package.json'), { force: true })
const manifest = JSON.parse(readFileSync(join(here, 'package.json.tmpl'), 'utf8'))
const expected = new Set(manifest.os.flatMap(os => manifest.cpu.map(cpu => `${os}-${cpu}`)))
const artifacts = JSON.parse(readFileSync(join(here, '../dist/artifacts.json'), 'utf8'))
const staging = join(here, 'dist')
rmSync(staging, { recursive: true, force: true })
mkdirSync(staging, { recursive: true })

const staged = new Map()
for (const artifact of artifacts) {
  if (artifact.type !== 'Binary') continue
  const platform = PLATFORMS[artifact.goos]
  if (!platform) continue

  // A universal macOS binary carries both architectures, and `replace: true` means the
  // per-arch ones are gone. It has to be staged under each name the launcher may ask for.
  // goreleaser lists it as a Binary with goarch "all", not under a type of its own.
  const archs =
    platform === 'darwin' && artifact.goarch === 'all' ? ['x64', 'arm64'] : [ARCHS[artifact.goarch]].filter(Boolean)

  for (const arch of archs) {
    const key = `${platform}-${arch}`
    if (!expected.has(key)) continue
    if (staged.has(key)) throw new Error(`duplicate binary for ${key}`)
    const file = statSync(artifact.path)
    if (!file.isFile() || !file.size) throw new Error(`empty or invalid binary for ${key}`)
    if (platform !== 'win32' && !(file.mode & 0o111)) throw new Error(`non-executable binary for ${key}`)
    staged.set(key, artifact.path)
  }
}

const missing = [...expected].filter(key => !staged.has(key))
if (!expected.size || missing.length) throw new Error(`missing binaries: ${missing.join(', ')}`)
for (const [key, path] of staged) {
  copyFileSync(path, join(staging, key.startsWith('win32-') ? key + '.exe' : key))
}
manifest.version = version
writeFileSync(join(here, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`)
console.log(`wrote npm/package.json at ${version} with ${staged.size} binaries`)
