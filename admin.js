function getActivePortfolioSession() {
  const raw = localStorage.getItem("portfolioSession");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function hasAdminKeyAccess(session) {
  return Boolean(
    session &&
      (session.role === "all_admin" ||
        session.showKeyButton === true ||
        session.showKeyBtn === true)
  );
}

function checkAdminPassword() {
  const session = getActivePortfolioSession();
  if (!hasAdminKeyAccess(session)) {
    alert("Недостатньо прав для доступу.");
    return;
  }

  window.location.href = "admin_products.html";
}

(function applyPortfolioAccess() {
  const session = getActivePortfolioSession();
  if (!session) {
    window.location.replace("./index.html");
    return;
  }

  const allowedSpoilers = new Set(session.spoilers || []);
  const allowAdminBtn = hasAdminKeyAccess(session);

  function syncDomAccess() {
    document.querySelectorAll(".spoiler-group[id]").forEach((detailsEl) => {
      if (!allowedSpoilers.has(detailsEl.id)) {
        detailsEl.remove();
      }
    });

    const keyBtn = document.querySelector("#adminBtn");
    if (keyBtn) {
      if (!allowAdminBtn) {
        keyBtn.remove();
      } else {
        keyBtn.style.removeProperty("display");
      }
    }
  }

  syncDomAccess();
  window.addEventListener("DOMContentLoaded", syncDomAccess);
  window.addEventListener("load", syncDomAccess);

  if (!allowAdminBtn) {
    const observer = new MutationObserver(syncDomAccess);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  }
})();
