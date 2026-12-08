export default function UploadPreviewActivity({ phase, hasPhoto = true, label }) {
  if (phase === "processing" && hasPhoto) {
    return <span className="upload-preview-scan-line" aria-hidden="true" />;
  }

  const working = ["preparing", "uploading", "processing"].includes(phase);
  if (!working && !label) return null;

  return (
    <span className="gallery__upload-overlay" aria-hidden="true">
      {working ? <span className="gallery__upload-spinner" /> : <span>{label}</span>}
    </span>
  );
}
