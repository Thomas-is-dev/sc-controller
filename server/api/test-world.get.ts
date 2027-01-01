export default defineEventHandler(async () => {
  return await $fetch<unknown>('https://loot-verse.com/map/data/world.json', {
    responseType: 'json',
    timeout: 15_000,
    retry: 0,
  })
})
