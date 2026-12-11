import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { siteMetric } from '../shared/metrics.ts'

export function summarizeMetrics(events) {
  const pages = new Map()
  const vitals = new Map()
  for (const event of events) {
    if (event?.source !== 'rankup-metrics') continue
    const body = { ...event }
    delete body.source
    delete body.at
    const parsed = siteMetric.safeParse(body)
    if (!parsed.success) continue
    const metric = parsed.data
    if (metric.type === 'pageview') {
      const key = metric.page + ' ' + metric.device
      pages.set(key, (pages.get(key) || 0) + 1)
    } else {
      // The library can revise a measurement. Keep its latest received value.
      vitals.set([metric.page, metric.device, metric.name, metric.id].join(' '), metric)
    }
  }
  const groups = new Map()
  for (const metric of vitals.values()) {
    const key = [metric.page, metric.device, metric.name].join(' ')
    const values = groups.get(key) || []
    values.push(metric.value)
    groups.set(key, values)
  }
  return {
    pageviews: Object.fromEntries(pages),
    vitals: Object.fromEntries([...groups].map(([key, values]) => {
      values.sort((a, b) => a - b)
      return [key, { samples: values.length, p75: values[Math.ceil(values.length * 0.75) - 1] }]
    }))
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const events = []
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    try {
      events.push(JSON.parse(line))
    } catch { /* Ignore ordinary application logs. */ }
  }
  console.log(JSON.stringify(summarizeMetrics(events), null, 2))
}
