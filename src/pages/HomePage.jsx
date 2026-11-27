import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import MovieCard from '../Components/MovieCard';

const API_KEY = import.meta.env.VITE_OMDB_API_KEY;

function HomePage() {
  const [movies, setMovies] = useState([]);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    const controller = new AbortController();

    async function loadPopularMovies() {
      if (!API_KEY) {
        setStatus('missing-key');
        return;
      }

      try {
        const response = await fetch(
          `https://www.omdbapi.com/?s=Marvel&type=movie&apikey=${encodeURIComponent(API_KEY)}`,
          { signal: controller.signal }
        );
        if (!response.ok) throw new Error('Ошибка сети');
        const data = await response.json();
        if (data.Response === 'False') throw new Error(data.Error || 'Не удалось загрузить подборку');
        setMovies(data.Search || []);
        setStatus('success');
      } catch (error) {
        if (error.name !== 'AbortError') setStatus('error');
      }
    }

    loadPopularMovies();
    return () => controller.abort();
  }, []);

  return (
    <main className="home-page">
      <h1>Поиск фильмов</h1>
      <p>Найдите фильм в базе OMDb и откройте подробную информацию о нем.</p>
      <Link className="primary-link" to="/search">Перейти к поиску</Link>
      <section className="home-featured" aria-labelledby="featured-title">
        <h2 id="featured-title">Подборка фильмов Marvel</h2>
        {status === 'loading' && <p role="status">Загрузка подборки...</p>}
        {status === 'missing-key' && <p className="error">Для загрузки фильмов задайте VITE_OMDB_API_KEY в файле .env.</p>}
        {status === 'error' && <p className="error">Не удалось загрузить подборку. Попробуйте поиск.</p>}
        {status === 'success' && movies.length > 0 && (
          <div className="movie-list">
            {movies.map((movie) => <MovieCard key={movie.imdbID} movie={movie} />)}
          </div>
        )}
      </section>
    </main>
  );
}

export default HomePage;
