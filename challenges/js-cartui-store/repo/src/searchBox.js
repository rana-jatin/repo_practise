import { debounce } from './debounce.js';

export const MIN_QUERY_LENGTH = 2;

/**
 * Controller for the "Search dishes or restaurants" box.
 *
 *   const box = createSearchBox({ search: api.searchDishes, onResults, wait: 300 });
 *   input.addEventListener('input', (e) => box.onInput(e.target.value));
 *
 * - waits until the user pauses typing before calling search()
 * - ignores queries shorter than MIN_QUERY_LENGTH (clears results instead)
 * - drops responses that come back for an older query
 */
export function createSearchBox({ search, onResults = () => {}, onError = () => {}, wait = 300 }) {
  let latestQuery = '';
  let requestSeq = 0;

  async function runSearch(query) {
    const seq = ++requestSeq;
    try {
      const results = await search(query);
      if (seq === requestSeq) onResults(results, query);
    } catch (err) {
      if (seq === requestSeq) onError(err, query);
    }
  }

  const debouncedSearch = debounce(runSearch, wait);

  return {
    onInput(raw) {
      const query = String(raw ?? '').trim().replace(/\s+/g, ' ');
      latestQuery = query;
      if (query.length < MIN_QUERY_LENGTH) {
        debouncedSearch.cancel();
        requestSeq++;
        onResults([], query);
        return;
      }
      debouncedSearch(query);
    },
    submit() {
      if (latestQuery.length < MIN_QUERY_LENGTH) return undefined;
      debouncedSearch.cancel();
      return runSearch(latestQuery);
    },
    get query() {
      return latestQuery;
    },
    dispose() {
      debouncedSearch.cancel();
      requestSeq++;
    },
  };
}
