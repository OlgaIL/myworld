import axios from "axios";
import { API_URL } from "./api";
import { HEIF_CONVERSION_UNAVAILABLE } from "../constants/photoUpload";
import { DOCUMENT_PAGE_LIMIT } from "../../../shared/documentLimits.mjs";

const read = path => axios.get(`${API_URL}/api/${path}`).then(r=>r.data);
const write = (path,body,method="post") => axios[method](`${API_URL}/api/${path}`,body).then(r=>r.data);
export const listDocuments = () => read("documents");
export const getDocument = id => read(`documents/${encodeURIComponent(id)}`);
export const getDocumentLocation = filename => read(`document-location/${encodeURIComponent(filename)}`);
export async function readDocumentForRoute(name) {
  const location = name.startsWith("d-")
    ? { documentId: name.slice(2) }
    : await getDocumentLocation(name);
  const response = await getDocument(location.documentId);
  return { ...response, anchorPageId: response.anchorPageId || location.pageId };
}

export function createDocumentReader() {
  let opening;
  let lastRead;

  return {
    prepare(name) {
      const request = readDocumentForRoute(name);
      // The visitor may navigate away before the screen consumes this request.
      void request.catch(() => {});
      opening = { name, request };
    },
    takeOpeningRequest(name) {
      const request = opening?.name === name ? opening.request : undefined;
      opening = null;
      return request;
    },
    discardOpeningRequest() {
      opening = null;
    },
    previous(name, structureVersion) {
      if (structureVersion != null && lastRead?.name === name &&
          lastRead.data.document.structureVersion === structureVersion) return lastRead.data;
      return null;
    },
    remember(name, data) {
      const { providerRequests: _providerRequests, ...cacheable } = data;
      lastRead = { name, data: cacheable };
    },
    forget(name) {
      if (lastRead?.name === name) lastRead = null;
    }
  };
}

export const mergeDocuments = body => write("documents/merge",body);
export const reorderDocument = (id,body) => write(`documents/${id}/page-order`,body,"put");
export const extractPage = (id,body) => write(`documents/${id}/extract`,body);
export const splitDocument = (id,body) => write(`documents/${id}/split`,body);
export const appendArchiveDocuments = (id,body) => write(`documents/${id}/append-from-archive`,body);
export const deleteDocuments = body => write("documents/delete-batch",body);
export const beginUpload = body => write("document-uploads",body);
export const getUpload = id => read(`document-uploads/${id}`);
export const closeUpload = (id,cancel=false) => write(`document-uploads/${id}/${cancel?"cancel":"finish"}`,{});
export function storeUploadItem(batchId,itemId,file) {
  const body=new FormData();body.append("photo",file);
  return write(`document-uploads/${batchId}/items/${itemId}`,body,"put");
}
export function documentErrorMessage(error) {
  if (error.code === HEIF_CONVERSION_UNAVAILABLE) return error.message;
  const code=error.response?.data?.error;
  return ({DOCUMENT_VERSION_CONFLICT:"Документ изменился в другой вкладке. Обновите его и повторите действие.",
    DOCUMENT_BUSY:"Дождитесь завершения обработки или проверки заявки.",ACCOUNT_BUSY:"В другой вкладке идёт операция. Дождитесь её завершения и повторите.",
    UPLOAD_BATCH_ACTIVE:"Дождитесь завершения загрузки страниц.",DOCUMENT_PAGE_LIMIT:`В одном документе может быть не больше ${DOCUMENT_PAGE_LIMIT} страниц.`,
    MULTIPAGE_MERGE_NOT_SUPPORTED:"Пока можно объединять только одностраничные документы. Уберите многостраничные из выбора.",
    UPLOAD_ITEM_CONTENT_CHANGED:"Этот файл отличается от выбранного ранее. Выберите исходный файл или начните новую загрузку.",
    UPLOAD_BATCH_CLOSED:"Эта загрузка уже завершена. Сохранённые страницы остались в архиве.",
    PAGE_REPLACEMENT_NOT_ALLOWED:"Заменить фото можно только у страницы с ошибкой или без текста.",
    USER_RECORD_LIMIT_REACHED:"Не хватает обработок. Пополните пакет, чтобы продолжить."})[code]
    || (error.response?"Не удалось выполнить действие. Обновите документ и повторите.":"Нет ответа сервера. Сохранённые страницы не потеряны; проверьте документ перед повтором.");
}
