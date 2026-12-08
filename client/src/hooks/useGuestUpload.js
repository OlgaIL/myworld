import { useRef, useState } from "react";
import { UPLOAD_STAGE_MESSAGES } from "../constants/uploadStages";
import { trackGoal } from "../services/analytics";
import { prepareImageForUpload } from "../utils/prepareImageForUpload";
import {
  createUploadAttemptId,
  logUploadDiagnostic,
  reportGuestUploadFailure
} from "../utils/uploadDiagnostics";

export function useGuestUpload({
  uploadAllowed,
  limitMessage,
  addGuestDocument,
  onUploadStart,
  onUploadSuccess,
  fileInputRef
}) {
  const [upload, setUpload] = useState(null);
  const [error, setError] = useState("");
  const [replacingDocumentId, setReplacingDocumentId] = useState(null);
  const replaceDocumentIdRef = useRef(null);
  const activeAttemptRef = useRef(null);

  function openUpload(replaceDocumentId = null) {
    if (activeAttemptRef.current !== null) return;
    replaceDocumentIdRef.current = replaceDocumentId;
    fileInputRef.current?.click();
  }

  async function handleUpload(event) {
    if (activeAttemptRef.current !== null) return;

    if (!uploadAllowed) {
      setError(limitMessage);
      event.target.value = "";
      replaceDocumentIdRef.current = null;
      setReplacingDocumentId(null);
      return;
    }

    const file = event.target.files[0];

    if (!file) {
      replaceDocumentIdRef.current = null;
      setReplacingDocumentId(null);
      return;
    }

    const uploadMode = replaceDocumentIdRef.current ? "replace" : "new";
    const uploadAttemptId = createUploadAttemptId();
    const reportDiagnostic = (diagnosticEvent, details = {}) => {
      logUploadDiagnostic(diagnosticEvent, details);

      if (diagnosticEvent === "upload_failed") {
        reportGuestUploadFailure(details);
      }
    };

    try {
      activeAttemptRef.current = uploadAttemptId;
      setUpload({ message: UPLOAD_STAGE_MESSAGES.preparingImage });
      setReplacingDocumentId(replaceDocumentIdRef.current);
      setError("");
      trackGoal("guest_upload_start", {
        upload_mode: uploadMode,
        upload_attempt_id: uploadAttemptId
      });
      onUploadStart?.();
      const uploadFile = await prepareImageForUpload(file, {
        uploadAttemptId,
        onDiagnostic: reportDiagnostic
      });
      setUpload({ message: UPLOAD_STAGE_MESSAGES.uploading });
      const guestState = await addGuestDocument(uploadFile, {
        replaceDocumentId: replaceDocumentIdRef.current,
        uploadAttemptId,
        onDiagnostic: reportDiagnostic,
        onUploadComplete: () => {
          if (activeAttemptRef.current === uploadAttemptId) {
            setUpload({ message: UPLOAD_STAGE_MESSAGES.recognizing, previewFile: uploadFile });
          }
        }
      });
      const processedDocument = guestState?.document;
      const readableText = processedDocument?.cleanText || processedDocument?.text || "";

      if (processedDocument?.status === "processed" && readableText.trim()) {
        trackGoal("guest_upload_success", {
          upload_mode: uploadMode,
          upload_attempt_id: uploadAttemptId
        });
      }
      onUploadSuccess?.(processedDocument);
    } catch (uploadError) {
      console.error("Guest upload error:", uploadError);

      if (uploadError.message === "GUEST_LIMIT_REACHED") {
        setError("Чтобы загрузить следующую запись, войдите в кабинет.");
      } else {
        setError(uploadError.message || "Не удалось загрузить запись.");
      }
    } finally {
      activeAttemptRef.current = null;
      event.target.value = "";
      replaceDocumentIdRef.current = null;
      setReplacingDocumentId(null);
      setUpload(null);
    }
  }

  return {
    uploading: Boolean(upload),
    uploadMessage: upload?.message || "",
    uploadPreviewFile: upload?.previewFile,
    error,
    replacingDocumentId,
    openUpload,
    handleUpload
  };
}
