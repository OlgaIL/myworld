import { useEffect, useRef } from "react";
import "./AppInstallation.css";

export function InstallOffer({ onInstall, onDismiss }) {
  return (
    <aside className="install-offer" aria-label="Установка Word2you">
      <p role="status">Добавьте Word2you на главный экран, чтобы быстрее открывать его в следующий раз.</p>
      <div className="install-offer__actions">
        <button type="button" className="install-action" onClick={onInstall}>Установить Word2you</button>
        <button type="button" className="install-dismiss" onClick={onDismiss}>Позже</button>
      </div>
    </aside>
  );
}

export function InstallInstructions({ platform, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
  }, []);

  return (
    <dialog ref={dialog} className="install-dialog" aria-labelledby="install-title" onClose={onClose}
      onClick={event => { if (event.target === event.currentTarget) dialog.current.close(); }}>
      <div className="install-dialog__content">
        <img src="/pwa/icon-192.png" width="48" height="48" alt="" />
        <h2 id="install-title">Установить Word2you</h2>
        {platform === "ios" ? (
          <ol>
            <li>В Safari или Chrome нажмите «Поделиться».</li>
            <li>Выберите «На экран “Домой”» или «Добавить на главный экран».</li>
            <li>Если есть переключатель «Открыть как веб-приложение», включите его. Затем нажмите «Добавить».</li>
          </ol>
        ) : (
          <ol>
            <li>Откройте Word2you в Chrome и нажмите меню ⋮.</li>
            <li>Выберите «Установить и создать ярлык» или «Добавить на главный экран», затем нажмите «Установить».</li>
          </ol>
        )}
        <button type="button" className="install-action" onClick={() => dialog.current.close()} autoFocus>Закрыть</button>
      </div>
    </dialog>
  );
}
