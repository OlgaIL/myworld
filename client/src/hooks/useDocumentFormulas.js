import { useEffect, useRef, useState } from "react";
import { requestDocumentFormulas } from "../services/api.js";

export function useDocumentFormulas({ key, id, guest, initial, api = requestDocumentFormulas }) {
  const [local, setLocal] = useState(null);
  const activeKey = useRef(key);
  useEffect(() => { activeKey.current = key; }, [key]);
  const result = local?.key === key ? local : null;
  const state = result?.state ?? initial;
  const pending = state?.status === "processing";

  useEffect(() => {
    if (!pending || !id) return undefined;
    let stopped = false;
    let timer;
    async function poll() {
      try {
        const next = await api(id, { guest });
        if (stopped) return;
        setLocal({ key, state: next || { status: "empty" } });
        if (next?.status !== "processing") return;
      } catch (error) {
        if (stopped) return;
        if ([401, 403, 404, 409].includes(error.response?.status)) {
          setLocal({ key, state: { status: "empty" } });
          return;
        }
      }
      timer = setTimeout(poll, 1800);
    }
    timer = setTimeout(poll, 1100);
    return () => { stopped = true; clearTimeout(timer); };
  }, [api, guest, id, key, pending]);

  async function check() {
    if (pending || result?.requesting || !id) return;
    setLocal({ key, state, requesting: true });
    try {
      const next = await api(id, { guest, start: true });
      if (activeKey.current === key) setLocal({ key, state: next });
    } catch {
      if (activeKey.current === key) setLocal({ key, state, error: "Не удалось запустить проверку формул." });
    }
  }

  return { state, check, requesting: result?.requesting, error: result?.error };
}
