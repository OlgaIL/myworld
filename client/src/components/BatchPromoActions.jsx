import { Link } from "react-router-dom";
import { useAuthContext } from "../contexts/AuthContext";
import { captureAcquisitionContext, trackGoal } from "../services/analytics";
import { BATCH_TRIAL_PATH, batchUploadPath } from "../utils/batchFlow";
import UploadActionIcon from "./UploadActionIcon";

export default function BatchPromoActions({ placement }) {
  const { user } = useAuthContext() || {};
  function track(action) {
    captureAcquisitionContext("batch_photo_to_text");
    trackGoal("batch_promo_cta_click", { action, placement, source: "batch_promo" });
  }
  return <div className="batch-promo-actions">
    <Link className="primary-upload-action feature-upload-action" to={batchUploadPath(placement)} onClick={() => track("multiple")}>
      <UploadActionIcon />
      {user ? "Загрузить несколько фото" : "Войти и загрузить несколько фото"}
    </Link>
    <div className="batch-promo-actions__links">
      <Link className="batch-promo-actions__secondary" to={user ? "/" : BATCH_TRIAL_PATH} onClick={() => track("single")}>
        {user ? "Сначала загрузить одно фото" : "Сначала попробовать одно фото без входа"}
      </Link>
      {placement === "batch_hero" && <a className="batch-promo-actions__secondary" href="#batch-example-heading">Посмотреть пример</a>}
    </div>
  </div>;
}
