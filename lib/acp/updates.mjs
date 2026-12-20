import { realpathSync } from 'node:fs'
import { basename } from 'node:path'
import { resolveProgram, runCommand, templateForAgent } from './agent-check.mjs'

// Only shipped template metadata can choose a release endpoint. Never send
// command lines, account details, credentials or even local versions upstream.
function source(template) {
  const pkg = /^npm install -g (@[\w-]+\/[\w-]+)$/.exec(template.installCommand)?.[1]
  if (pkg) return `https://registry.npmjs.org/${pkg.replace('/', '%2F')}/latest`
  if (template.id === 'kimi-code') return 'https://pypi.org/pypi/kimi-cli/json'
  if (template.id === 'grok-build') return 'https://x.ai/cli/stable'
  if (template.id === 'antigravity') {
    const os = { win32: 'windows', darwin: 'darwin', linux: 'linux' }[process.platform]
    const arch = { x64: 'amd64', arm64: 'arm64' }[process.arch]
    if (os && arch) return `https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/${os}_${arch}.json`
  }
}

const releases = new Map()
async function fetchRelease(url) {
  // Retry a dropped connection once, never follow redirects or retry invalid metadata.
  const get = () => fetch(url, { signal: AbortSignal.timeout(5000), redirect: 'error' })
  const response = await get().catch(get)
  if (!response.ok) throw new Error('release lookup failed')
  let raw
  if (url.endsWith('/stable')) raw = (await response.text()).trim()
  else {
    const data = await response.json()
    raw = url.startsWith('https://pypi.org/') ? data.info?.version : data.version
  }
  const version = typeof raw === 'string' && /^v?(\d+\.\d+\.\d+)$/.exec(raw)?.[1]
  if (!version) throw new Error('invalid stable release')
  return version
}

async function latestVersion(url) {
  const cached = releases.get(url)
  if (cached?.until > Date.now()) return cached.request
  const request = fetchRelease(url)
  // One bounded entry per official URL, shared across accounts and concurrent checks.
  releases.set(url, { request, until: Date.now() + 300_000 })
  try { return await request } catch (error) {
    releases.delete(url)
    throw error
  }
}

function hasUpdate(current, latest) {
  const [core, prerelease] = current.split('-')
  const parts = core.split('.')
  for (const [i, value] of latest.split('.').entries()) {
    const diff = Number(value) - Number(parts[i])
    if (diff) return diff > 0
  }
  return Boolean(prerelease)
}

export async function checkUpdate(agent) {
  const template = templateForAgent(agent)
  if (!template) return { status: 'unsupported' }
  let current
  try {
    const path = resolveProgram(agent.command, agent.env)
    if (!path) return { status: 'not-installed' }
    const name = basename(path).replace(/\.(exe|cmd|bat|com)$/i, '')
    if (name.toLowerCase() !== (template.command ?? 'codex').toLowerCase()) return { status: 'unsupported' }
    const bundled = template.id === 'codex' && /\/(?:ChatGPT|Codex)\.app\/Contents\/Resources\//i.test(realpathSync(path).replaceAll('\\', '/'))
    const run = await runCommand([path, '--version'], { env: agent.env, timeoutMs: 5000 })
    if (run.code === 0) current = /\bv?(\d+\.\d+\.\d+(?:-[\w.-]+)?)(?![\w.])/i.exec(`${run.stdout}\n${run.stderr}`)?.[1]
    if (bundled) return current ? { status: 'bundled', current } : { status: 'bundled' }
    if (!current) return { status: 'error' }
    const url = source(template)
    if (!url) return { status: 'unsupported', current }
    const latest = await latestVersion(url)
    return { status: hasUpdate(current, latest) ? 'available' : 'current', current, latest }
  } catch {
    return current ? { status: 'error', current } : { status: 'error' }
  }
}
