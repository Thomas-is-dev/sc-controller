export default defineEventHandler(async (event) => {
  const { query } = await readBody(event)

  return $fetch('', {
    method: 'POST',
    headers: {
      'x-algolia-application-id': '5MX2LQC8VH',
      'x-algolia-api-key': String(useRuntimeConfig(event).algoliaApiKey),
    },
    body: { query },
  })
})
