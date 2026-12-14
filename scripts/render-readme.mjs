/**
 * Renders the profile README's identity block from the CV site's profile.json.
 *
 * The CV repo is the single source of truth for name, headline, summary, and
 * contacts. This script pulls `profile.json` from the deployed site and rewrites
 * only the text between the `<!-- cv:begin -->` and `<!-- cv:end -->` markers,
 * so the stats section below them (and anything else added by hand) is left
 * alone.
 *
 *   node scripts/render-readme.mjs            # rewrite README.md in place
 *   node scripts/render-readme.mjs --dry-run  # print the block and exit
 *
 * A failed fetch is deliberately not an error: the site being down should leave
 * the current README alone rather than blank it out. A missing marker pair *is*
 * an error, because silently appending a second copy is worse than failing loudly.
 */
import { readFileSync, writeFileSync } from 'node:fs'

const PROFILE_URL = process.env.PROFILE_URL ?? 'https://cv.fanqidi.com/profile.json'
const README_PATH = process.env.README_PATH ?? 'README.md'
const BEGIN = '<!-- cv:begin -->'
const END = '<!-- cv:end -->'
const DRY_RUN = process.argv.includes('--dry-run')

function render(profile) {
  const person = profile.person ?? {}
  if (!person.name || !person.headline) {
    throw new Error('profile.json is missing person.name or person.headline')
  }

  const contact = (kind) => (person.contacts ?? []).find((entry) => entry.kind === kind)
  const email = contact('email')
  const site = (profile.canonicalUrl ?? '').replace(/\/$/, '')

  const lines = [`### ${person.name} · ${person.headline}`, '', person.summary ?? '']

  const meta = []
  if (person.location) meta.push(`📍 ${person.location}`)
  if (site) meta.push(`🌐 ${site}`)
  if (email?.label) meta.push(`✉️ ${email.label}`)
  if (meta.length > 0) lines.push('', ...meta)

  lines.push('', `<!-- generated from ${PROFILE_URL} — do not edit by hand -->`)
  return lines.join('\n')
}

function replaceBlock(readme, block) {
  const begin = readme.indexOf(BEGIN)
  const end = readme.indexOf(END)
  if (begin === -1 || end === -1 || end < begin) {
    throw new Error(
      `${README_PATH} must contain ${BEGIN} before ${END}.` +
        ' Restore the markers rather than letting this script guess where the block goes.',
    )
  }
  return `${readme.slice(0, begin + BEGIN.length)}\n${block}\n${readme.slice(end)}`
}

async function main() {
  let profile
  try {
    const response = await fetch(PROFILE_URL, { headers: { accept: 'application/json' } })
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`)
    profile = await response.json()
  } catch (error) {
    console.error(`Could not read ${PROFILE_URL}: ${error.message}`)
    console.error('Leaving README.md untouched.')
    return
  }

  const block = render(profile)

  if (DRY_RUN) {
    console.log(block)
    return
  }

  const before = readFileSync(README_PATH, 'utf8')
  const after = replaceBlock(before, block)

  if (after === before) {
    console.log('README.md is already up to date.')
    return
  }

  writeFileSync(README_PATH, after)
  console.log('Updated README.md from profile.json.')
}

await main()
