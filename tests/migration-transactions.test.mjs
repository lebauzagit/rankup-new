import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const migrations = [
  '20261206055200_rankup_exclusive_academic_roles.sql',
  '20261206062740_rankup_enrollment_transfers.sql',
  '20261206064745_rankup_recognize_transfer_certifications.sql'
]

for (const name of migrations) {
  test(`${name} owns the transaction required by its lock statements`, async () => {
    const sql = await readFile(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8')
    const statements = sql.replace(/^\s*--[^\r\n]*/gm, '').trim()
    assert.match(statements, /^begin\s*;/i)
    assert.match(statements, /\bcommit\s*;$/i)
    assert.equal([...statements.matchAll(/^\s*(?:begin|commit|rollback)\s*;/gim)].length, 2)
  })
}
