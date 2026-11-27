import { Link } from 'react-router-dom';

function NotFoundPage() {
  return (
    <main className="not-found-page">
      <h1>404</h1>
      <p>Страница не найдена.</p>
      <Link className="primary-link" to="/">На главную</Link>
    </main>
  );
}

export default NotFoundPage;
