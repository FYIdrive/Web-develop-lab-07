import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import MovieCard from '../Components/MovieCard';

const API_KEY = import.meta.env.VITE_OMDB_API_KEY;
const HISTORY_KEY = 'movie-search-history';
const HISTORY_LIMIT = 5;

function readHistory() {
  try {
    const value = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(value)
      ? value.filter((item) => typeof item === 'string').slice(0, HISTORY_LIMIT)
      : [];
  } catch {
    return [];
  }
}

function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') || '';
  const [history, setHistory] = useState(readHistory);
  const [yearFrom, setYearFrom] = useState('');
  const [yearTo, setYearTo] = useState('');
  const [movies, setMovies] = useState([]);
  const [page, setPage] = useState(1);
  const [totalResults, setTotalResults] = useState(0);
  const [status, setStatus] = useState('idle');
  const [resultsQuery, setResultsQuery] = useState(query.trim());
  const [error, setError] = useState(null);
  const [detailsById, setDetailsById] = useState({});
  const [loadingIds, setLoadingIds] = useState(new Set());

  const searchControllerRef = useRef(null);
  const searchDebounceRef = useRef(null);
  const detailsCacheRef = useRef({});
  const detailsLoadingRef = useRef(new Set());
  const displayStatus = resultsQuery === query.trim() ? status : 'idle';

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch (err) {
      console.error('Failed to save search history:', err);
    }
  }, [history]);

  useEffect(() => {
    if (searchControllerRef.current) searchControllerRef.current.abort();
  }, [query]);

  async function fetchDetails(imdbID) {
    if (
      !imdbID ||
      detailsCacheRef.current[imdbID] ||
      detailsLoadingRef.current.has(imdbID)
    ) {
      return;
    }

    detailsLoadingRef.current.add(imdbID);
    setLoadingIds((previous) => new Set(previous).add(imdbID));

    try {
      if (!API_KEY) throw new Error('Не задан API-ключ OMDb (VITE_OMDB_API_KEY)');
      const response = await fetch(
        `https://www.omdbapi.com/?i=${encodeURIComponent(imdbID)}&plot=short&apikey=${API_KEY}`
      );
      if (!response.ok) throw new Error('Ошибка сети');
      const data = await response.json();
      detailsCacheRef.current[imdbID] = data;
      setDetailsById((previous) => ({ ...previous, [imdbID]: data }));
    } catch (err) {
      console.error('Failed to load movie details:', err);
    } finally {
      detailsLoadingRef.current.delete(imdbID);
      setLoadingIds((previous) => {
        const next = new Set(previous);
        next.delete(imdbID);
        return next;
      });
    }
  }

  async function fetchMovies(searchQuery = query, searchPage = page) {
    const trimmedQuery = searchQuery.trim();

    if (searchControllerRef.current) {
      searchControllerRef.current.abort();
    }

    if (!trimmedQuery) {
      setResultsQuery(trimmedQuery);
      setMovies([]);
      setTotalResults(0);
      setStatus('idle');
      setError(null);
      return;
    }

    const controller = new AbortController();
    searchControllerRef.current = controller;
    setResultsQuery(trimmedQuery);
    setStatus('loading');
    setError(null);

    if (!API_KEY) {
      setStatus('error');
      setError('Не задан API-ключ OMDb (VITE_OMDB_API_KEY). Добавьте его в файл .env.');
      return;
    }

    setHistory((previous) => [
      trimmedQuery,
      ...previous.filter(
        (item) => item.toLocaleLowerCase() !== trimmedQuery.toLocaleLowerCase()
      ),
    ].slice(0, HISTORY_LIMIT));

    try {
      const response = await fetch(
        `https://www.omdbapi.com/?s=${encodeURIComponent(trimmedQuery)}&page=${searchPage}&apikey=${API_KEY}`,
        { signal: controller.signal }
      );
      if (!response.ok) throw new Error('Ошибка сети');
      const data = await response.json();
      if (controller.signal.aborted) return;

      if (data.Response === 'False') {
        setMovies([]);
        setTotalResults(0);
        setStatus('error');
        setError(data.Error || 'Ничего не найдено');
        return;
      }

      const resultMovies = data.Search || [];
      setMovies(resultMovies);
      setTotalResults(Number(data.totalResults) || 0);
      setStatus('success');
      resultMovies.forEach((movie) => fetchDetails(movie.imdbID));
    } catch (err) {
      if (err.name !== 'AbortError') {
        setMovies([]);
        setStatus('error');
        setError(err.message || 'Не удалось выполнить запрос');
      }
    }
  }

  useEffect(() => {
    if (query.trim().length < 3) {
      if (searchControllerRef.current) searchControllerRef.current.abort();
      return undefined;
    }

    const timeoutId = setTimeout(() => {
      searchDebounceRef.current = null;
      fetchMovies(query, page);
    }, 500);
    searchDebounceRef.current = timeoutId;
    return () => {
      clearTimeout(timeoutId);
      if (searchDebounceRef.current === timeoutId) {
        searchDebounceRef.current = null;
      }
    };
  }, [query, page]);

  useEffect(() => () => {
    if (searchControllerRef.current) searchControllerRef.current.abort();
  }, []);

  function submitSearch(event) {
    event.preventDefault();
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = null;
    }

    if (page !== 1) {
      setPage(1);
    } else {
      fetchMovies(query, 1);
    }
  }

  function updateQuery(nextQuery) {
    setSearchParams((previousParams) => {
      const nextParams = new URLSearchParams(previousParams);
      if (nextQuery.trim()) {
        nextParams.set('q', nextQuery);
      } else {
        nextParams.delete('q');
      }
      return nextParams;
    }, { replace: true });
    setPage(1);

    if (nextQuery.trim().length < 3) {
      if (searchControllerRef.current) searchControllerRef.current.abort();
      setMovies([]);
      setTotalResults(0);
      setStatus('idle');
      setError(null);
    }
  }

  const yearRangeInvalid =
    yearFrom !== '' && yearTo !== '' && Number(yearFrom) > Number(yearTo);
  const filteredMovies = movies.filter((movie) => {
    const year = Number.parseInt(movie.Year, 10);
    return (
      !yearRangeInvalid &&
      Number.isFinite(year) &&
      (yearFrom === '' || year >= Number(yearFrom)) &&
      (yearTo === '' || year <= Number(yearTo))
    );
  });
  const maxPage = Math.min(100, Math.ceil(totalResults / 10));

  return (
    <main>
      <h1>Поиск фильмов</h1>
      <form className="search-panel" onSubmit={submitSearch}>
        <input
          value={query}
          onChange={(event) => updateQuery(event.target.value)}
          placeholder="Введите название фильма"
          aria-label="Название фильма"
        />
        <button type="submit" disabled={query.trim().length < 3 || displayStatus === 'loading'}>
          Найти
        </button>
      </form>

      <div className="year-filter" aria-label="Фильтр по году">
        <label>
          Год от
          <input
            type="number"
            min="1888"
            max="2100"
            value={yearFrom}
            onChange={(event) => setYearFrom(event.target.value)}
          />
        </label>
        <label>
          Год до
          <input
            type="number"
            min="1888"
            max="2100"
            value={yearTo}
            onChange={(event) => setYearTo(event.target.value)}
          />
        </label>
      </div>

      {history.length > 0 && (
        <section className="search-history" aria-label="Последние запросы">
          <span>Последние запросы:</span>
          <div className="search-history__items">
            {history.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => updateQuery(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </section>
      )}

      {displayStatus === 'idle' && <p className="empty-state">Введите название фильма.</p>}
      {displayStatus === 'loading' && <p className="empty-state">Загрузка...</p>}
      {displayStatus === 'error' && <p className="error">Ошибка: {error}</p>}
      {yearRangeInvalid && <p className="empty-state">Год «от» не может быть больше года «до».</p>}

      {displayStatus === 'success' && (
        <>
          {filteredMovies.length > 0 ? (
            <div className="movie-list">
              {filteredMovies.map((movie) => (
                <MovieCard
                  key={movie.imdbID}
                  movie={movie}
                  details={detailsById[movie.imdbID]}
                  isLoading={loadingIds.has(movie.imdbID)}
                />
              ))}
            </div>
          ) : !yearRangeInvalid ? (
            <p className="empty-state">На этой странице нет фильмов за выбранные годы.</p>
          ) : null}

          <nav className="pagination" aria-label="Страницы результатов">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1 || displayStatus === 'loading'}
            >
              Предыдущая
            </button>
            <span>Страница {page} из {Math.max(1, maxPage)}</span>
            <button
              type="button"
              onClick={() => setPage((current) => current + 1)}
              disabled={page >= maxPage || displayStatus === 'loading'}
            >
              Следующая
            </button>
          </nav>
        </>
      )}
    </main>
  );
}

export default SearchPage;
