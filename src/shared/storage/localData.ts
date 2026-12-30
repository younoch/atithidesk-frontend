import { db } from '@/shared/storage/db'


// The tables that hold copies of server data. Every new table of that kind is added here.
const copyTables = () => [
  db.readings,
  db.tanks,
  db.meta,
  db.organizationRoles,
  db.users,
  db.dashboardCache,
  db.batches,
]

// Clears everything stored for the signed-in user on this phone. Every new table is added here.
export async function clearAllLocalData(): Promise<void> {
  const tables = [db.session, ...copyTables()]
  await db.transaction('rw', tables, async () => {
    await Promise.all(tables.map(table => table.clear()))
  })
}

// The "clear cache and reload" button: everything except the login session. The tanks and the
// user's readings are fetched again afterwards; the other copies when their page is opened.
export async function clearCachedData(): Promise<void> {
  const tables = copyTables()
  await db.transaction('rw', tables, async () => {
    await Promise.all(tables.map(table => table.clear()))
  })
}

// A forced logout (the server ended the session): everything is cleared except the readings that
// are not on the server yet (`pending`, `syncing`, `failed`), so the same user can send them after
// the next login. The synced readings are cleared; they are fetched again.
export async function clearLocalDataKeepingUnsent(): Promise<void> {
  const tables = [db.session, ...copyTables()]
  await db.transaction('rw', tables, async () => {
    await Promise.all(
      tables.filter(table => table !== db.readings).map(table => table.clear())
    )
    await db.readings.where('status').equals('synced').delete()
  })
}
