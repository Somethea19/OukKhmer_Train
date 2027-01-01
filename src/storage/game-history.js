// Finished games, kept in IndexedDB because there can be many of them.

const open = () => new Promise((resolve, reject) => {
  const request = indexedDB.open('ouk-trainer', 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('games', { keyPath: 'id', autoIncrement: true });
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

async function run(mode, action) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('games', mode);
      const request = action(transaction.objectStore('games'));
      transaction.oncomplete = () => resolve(request?.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

// record: { date, game, you, opponent, result, reason, review? }
export const saveGame = (record) => run('readwrite', (store) => store.put(record));
export const loadGames = async () => (await run('readonly', (store) => store.getAll())).reverse();
export const deleteGame = (id) => run('readwrite', (store) => store.delete(id));
export async function deleteGameFrom(date) {
  const game = (await loadGames()).find((g) => g.date === date);
  if (game) await deleteGame(game.id);
}
export const replaceGames = (games) => run('readwrite', (store) => {
  store.clear();
  let last;
  for (const game of games) last = store.put(game);
  return last;
});
