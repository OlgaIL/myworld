import { useLayoutEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

export default function PromoNavigationScroll() {
  const { hash, key } = useLocation();
  const navigationType = useNavigationType();

  useLayoutEffect(() => {
    // This component runs in the public-page layout after its content resolves.
    if (navigationType === "POP") return;

    let anchor = hash.slice(1);
    try {
      anchor = decodeURIComponent(anchor);
    } catch {
      // A malformed fragment must not interrupt navigation.
    }
    const target = anchor ? document.getElementById(anchor) : null;
    if (target) {
      target.scrollIntoView({ block: "start", behavior: "instant" });
    } else {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, [hash, key, navigationType]);

  return null;
}
