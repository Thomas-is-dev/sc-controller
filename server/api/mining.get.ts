interface LatestIndex {
  channels: {
    live: {
      files: {
        mining_data: string
      }
    }
  }
}

const SCMDB_URL = 'https://scmdb.net/data/latest.json'

export default defineEventHandler(async () => {
  const index = await $fetch<LatestIndex>(SCMDB_URL, { responseType: 'json' })
  const url = new URL(index.channels.live.files.mining_data, SCMDB_URL).href

  return await $fetch<Record<string, unknown>>(url, { responseType: 'json' })
})
