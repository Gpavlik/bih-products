
    function checkAdminPassword() {
        // Встановіть бажаний пароль нижче
        const correctPassword = "admin123"; 
        
        const enteredPassword = prompt("Будь ласка, введіть пароль адміністратора:");
        
        // Якщо користувач натиснув "Скасувати", prompt повертає null
        if (enteredPassword === null) {
            return; 
        }
        
        if (enteredPassword === correctPassword) {
            // Перенаправлення на сторінку
            window.location.href = "admin_products.html";
        } else {
            alert("Неправильний пароль!");
        }
    }
(function applyPortfolioAccess() {
  const raw = localStorage.getItem("portfolioSession");
  if (!raw) {
    window.location.replace("./index.html");
    return;
  }

  let session;
  try {
    session = JSON.parse(raw);
  } catch {
    window.location.replace("./index.html");
    return;
  }

  const allowedSpoilers = new Set(session.spoilers || []);
  document.querySelectorAll(".spoiler-group[id]").forEach((detailsEl) => {
    if (!allowedSpoilers.has(detailsEl.id)) {
      detailsEl.remove(); // або detailsEl.style.display = "none"
    }
  });

  // Кнопка з ключем: підстав свій селектор кнопки, якщо вона вже є в DOM
  const keyBtn =
    document.querySelector("#key-btn") ||
    document.querySelector('[data-action="key"]') ||
    document.querySelector(".key-btn");

  if (keyBtn) {
    keyBtn.style.display = session.showKeyButton ? "" : "none";
  }
})();
