import { useEffect, useRef } from "react";
import { CABINET_FILE_ACCEPT } from "../constants/photoUpload";
import CabinetArchiveNavigation from "./CabinetArchiveNavigation";
import CabinetEmptyState from "./CabinetEmptyState";
import Gallery from "./Gallery";
import ProcessingPackageOffer from "./ProcessingPackageOffer";
import BatchUploadHint from "./BatchUploadHint";
import UploadActionIcon from "./UploadActionIcon";
import "./CabinetHome.css";

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

function CabinetHome({
  user,
  batchUploadIntent = false,
  recordsUsed,
  photosCount,
  pendingPhotos,
  filteredPhotos,
  selectionPhotos,
  selectionScopeKey,
  isFiltered,
  improvementRequestsByDocumentId,
  uploadMessage,
  uploadPhase,
  uploading,
  reloadUser,
  searchQuery,
  setSearchQuery,
  browseMode,
  activeCategory,
  activeSection,
  activeTopic,
  activeTag,
  activeYear,
  activeMonth,
  activeDay,
  showTags,
  sectionOptions,
  topicOptions,
  tagOptions,
  yearOptions,
  monthOptions,
  dayOptions,
  hiddenPhotosCount,
  nextPhotosCount,
  selectBrowseMode,
  resetCategory,
  resetTopicFilters,
  selectSection,
  selectTopic,
  resetTag,
  applyTagFilter,
  resetDateFilters,
  selectYear,
  selectMonth,
  selectDay,
  toggleTags,
  showMorePhotos,
  fileInputRef,
  onRequestUpload,
  handleUpload,
  onCancelUpload,
  onOpenImage,
  onOpenDocument,
  onDelete,
  onDeleteMany,
  onMerge,
  onSelectCategory,
  onSelectTag
}) {
  const uploadAreaRef = useRef(null);
  const isRecognizing = uploadPhase === "processing";
  const isPreparing = !uploadPhase || uploadPhase === "preparing";
  const uploadLabel = isPreparing ? "Подготавливаем файлы…"
    : uploadPhase === "stored" ? "Проверяем загрузку…" : "Файлы загружаются…";
  const preparationStatus = uploading && !pendingPhotos.length && uploadMessage
    ? <p className="cabinet-upload-status" role="status">{uploadMessage}</p>
    : null;
  useEffect(() => {
    if (batchUploadIntent) uploadAreaRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [batchUploadIntent, photosCount]);
  return (
    <>
      {(photosCount > 0 || pendingPhotos.length > 0) && (
        <section className="upload-panel upload-panel--cabinet" aria-label="Загрузка фотографий и PDF">
          <div className="cabinet-upload-controls" ref={uploadAreaRef}>
            <button
              className="primary-upload-action"
              type="button"
              onClick={onRequestUpload}
              disabled={uploading}
            >
              {uploading ? (
                <>
                  {!isRecognizing && <span className="gallery__upload-spinner upload-status-spinner" aria-hidden="true" />}
                  {uploadLabel}
                </>
              ) : (
                <><UploadActionIcon />Загрузить фото или PDF</>
              )}
            </button>
            {preparationStatus}
            <BatchUploadHint user={user} />
          </div>
          {!uploading && <ProcessingPackageOffer user={user} reloadUser={reloadUser} />}
        </section>
      )}

      <div className={`cabinet-archive ${photosCount === 0 && pendingPhotos.length > 0 ? "cabinet-first-upload" : ""}`}>
        <Gallery
          photos={filteredPhotos}
          selectionPhotos={selectionPhotos}
          selectionScopeKey={selectionScopeKey}
          isFiltered={isFiltered}
          archiveTotal={recordsUsed}
          bulkHintScope={`account-${user.id}`}
          pendingPhotos={pendingPhotos}
          improvementRequestsByDocumentId={improvementRequestsByDocumentId}
          onOpen={onOpenImage}
          onOpenDocument={onOpenDocument}
          onDelete={onDelete}
          onDeleteMany={onDeleteMany}
          onMerge={onMerge}
          uploadMessage={uploadMessage}
          emptyMessage={photosCount > 0 ? "Ничего не найдено." : ""}
          onSelectCategory={onSelectCategory}
          onSelectTag={onSelectTag}
        >

      {photosCount > 0 && (
        <section className="cabinet-filter" aria-label="Фильтры архива">
          <div className="cabinet-search">
            <input
              className="cabinet-search__input"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Фильтр/поиск"
              aria-label="Фильтр/поиск"
            />
          </div>

          <CabinetArchiveNavigation
            photosCount={photosCount}
            browseMode={browseMode}
            activeCategory={activeCategory}
            activeSection={activeSection}
            activeTopic={activeTopic}
            activeTag={activeTag}
            activeYear={activeYear}
            activeMonth={activeMonth}
            activeDay={activeDay}
            showTags={showTags}
            sectionOptions={sectionOptions}
            topicOptions={topicOptions}
            tagOptions={tagOptions}
            yearOptions={yearOptions}
            monthOptions={monthOptions}
            dayOptions={dayOptions}
            onModeChange={selectBrowseMode}
            onResetCategory={resetCategory}
            onResetTopics={resetTopicFilters}
            onSelectSection={selectSection}
            onSelectTopic={selectTopic}
            onResetTag={resetTag}
            onSelectTag={applyTagFilter}
            onResetDates={resetDateFilters}
            onSelectYear={selectYear}
            onSelectMonth={selectMonth}
            onSelectDay={selectDay}
            onToggleTags={toggleTags}
          />
        </section>
      )}

      {photosCount === 0 && pendingPhotos.length === 0 && (
        <>
          <CabinetEmptyState
            uploadAreaRef={uploadAreaRef}
            uploading={uploading}
            uploadMessage={uploadMessage}
            onUpload={onRequestUpload}
          />
          <div className="cabinet-empty-state__meta">
            <p className="guest-hero__counter upload-panel__counter">
              Документов в архиве: {recordsUsed}
            </p>
            {!uploading && (
              <ProcessingPackageOffer user={user} reloadUser={reloadUser} />
            )}
          </div>
        </>
      )}
        </Gallery>
        {hiddenPhotosCount > 0 && (
          <div className="cabinet-gallery-more">
            <button className="cabinet-gallery-more__button" type="button" onClick={showMorePhotos}>
              Показать ещё {nextPhotosCount}
            </button>
            <span className="cabinet-gallery-more__count">Осталось: {hiddenPhotosCount}</span>
          </div>
        )}
      </div>

      <input
        ref={fileInputRef}
        className="upload-input"
        type="file"
        accept={CABINET_FILE_ACCEPT}
        multiple
        onChange={handleUpload}
        onCancel={onCancelUpload}
        disabled={uploading}
      />

      {photosCount >= 5 && (
        <button
          className="fab-upload"
          type="button"
          onClick={onRequestUpload}
          disabled={uploading}
          title="Добавить запись"
          aria-label="Добавить запись"
        >
          <PlusIcon />
        </button>
      )}
    </>
  );
}

export default CabinetHome;
