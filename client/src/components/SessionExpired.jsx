import AuthMenu from "./AuthMenu";
import "../pages/SessionExpired.css";

export default function SessionExpired({ documentName, providers, onProviderLogin }) {
  return (
    <main className="session-expired" role="status">
      <h1>Сеанс завершился</h1>
      <p>Войдите снова, чтобы открыть {documentName ? "документ" : "архив"}.</p>
      <AuthMenu providers={providers} onProviderLogin={onProviderLogin} source="session_expired" label="Войти" />
    </main>
  );
}
