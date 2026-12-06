import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

test('the dashboard fetches only the branch allowed by the verified role', async () => {
  const calls = []
  let role = 'unassigned'
  const virtual = {
    'fixture:account': 'export const requireAccount = () => globalThis.dashboardAccount()',
    'fixture:roles': 'export const rankUpDashboardRole = () => ({ role: globalThis.dashboardRole() })'
  }
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (context.parentURL?.endsWith('/server/api/dashboard.get.ts')) {
        if (specifier.endsWith('rankup-account-settings')) return { shortCircuit: true, url: 'fixture:account' }
        if (specifier.endsWith('rankup-dashboard-role')) return { shortCircuit: true, url: 'fixture:roles' }
        if (specifier.endsWith('dashboard-home')) return nextResolve(specifier + '.ts', context)
      }
      return nextResolve(specifier, context)
    },
    load(url, context, nextLoad) {
      return virtual[url] ? { shortCircuit: true, format: 'module', source: virtual[url] } : nextLoad(url, context)
    }
  })

  function table(name) {
    calls.push(name)
    const filters = []
    const result = {
      select() { return result },
      eq(key, value) {
        filters.push([key, value])
        return result
      },
      neq() { return result },
      order() { return result },
      limit() { return result },
      maybeSingle() {
        assert.deepEqual(filters, [['student_id', 'self'], ['status', 'approved']])
        return { data: null, error: null }
      },
      then(resolve) {
        return Promise.resolve({ error: null, count: 2 }).then(resolve)
      }
    }
    return result
  }
  Object.assign(globalThis, {
    defineEventHandler: handler => handler,
    setResponseHeader: (_event, key, value) => {
      assert.equal(key, 'Cache-Control')
      assert.equal(value, 'private, no-store')
    },
    dashboardRole: () => role,
    dashboardAccount: () => ({
      user: { id: 'self' },
      client: {
        from: table,
        rpc(name) {
          calls.push(name)
          return { data: name === 'rankup_manage_classrooms' ? { classrooms: [] } : { boards: [] }, error: null }
        }
      }
    })
  })

  try {
    const { default: dashboard } = await import('../server/api/dashboard.get.ts')
    assert.deepEqual(await dashboard({}), { role: 'unassigned' })
    assert.deepEqual(calls, [])

    role = 'reviewer'
    assert.deepEqual(await dashboard({}), { role, classrooms: 2, pendingEnrollment: 2, pendingGrades: 2 })
    assert.deepEqual(calls.splice(0), ['rankup_classroom_reviewers', 'rankup_enrollments', 'rankup_grade_submissions'])

    role = 'student'
    assert.deepEqual(await dashboard({}), { role, pendingEnrollment: 2, active: null })
    assert.deepEqual(calls.splice(0), ['rankup_enrollments', 'rankup_enrollments'])

    role = 'admin'
    assert.deepEqual(await dashboard({}), { role, classrooms: 0, open: 0, withoutReviewer: 0, limited: false, published: 0, rankingSampleLimited: false })
    assert.deepEqual(calls, ['rankup_manage_classrooms', 'rankup_manage_school_rankings'])
  } finally {
    hooks.deregister()
  }
})
