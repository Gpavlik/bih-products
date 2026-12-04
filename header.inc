<header class="header">    
  <div class="container header__container">
    <h2 id="greetingMessage"></h2>
    
    <!-- Логотип -->
    <a class="logo" href="./index.html" id="logout-btn">
      <img src="./images/logo.png" alt="BeHealth logo" width="160">
    </a>

    <!-- Список контактів -->
    <ul class="contacts">
      <li class="contacts__contact">
        <a class="contacts__contact-mail" href="mailto:info@behealth.com.ua">
          <svg class="contacts__contact-icon" width="20" height="20">
            <use href="./images/sprite.svg#icon-envelope"></use>
          </svg>info@behealth.com.ua
        </a>
      </li>
      <li class="contacts__contact">
        <a class="contacts__contact-phone" href="tel:+380675474099">
          <svg class="contacts__contact-icon" width="20" height="20">
            <use href="./images/sprite.svg#icon-phone"></use>
          </svg>+38 (067) 547-40-99
        </a>
      </li>
      <li class="contacts__contact">
        <a class="contacts__contact-phone" href="tel:+380445926862">
          <svg class="contacts__contact-icon" width="20" height="20">
            <use href="./images/sprite.svg#icon-phone"></use>
          </svg>+38 (044) 592-68-62
        </a>
      </li>
    </ul>

    <!-- Кнопки управління -->
    <div class="header__actions">
      <button type="button" class="btn theme-toggle" onclick="toggleDarkMode()" aria-label="Змінити тему" title="Перемкнути світлу/темну тему">
        <!-- Іконка сонця (показується в темній темі, щоб увімкнути світлу) -->
        <svg class="theme-icon theme-icon--sun" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="5"></circle>
          <line x1="12" y1="1" x2="12" y2="3"></line>
          <line x1="12" y1="21" x2="12" y2="23"></line>
          <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
          <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
          <line x1="1" y1="12" x2="3" y2="12"></line>
          <line x1="21" y1="12" x2="23" y2="12"></line>
          <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
          <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
        </svg>

        <!-- Іконка місяця (показується у світлій темі, щоб увімкнути темну) -->
        <svg class="theme-icon theme-icon--moon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
        </svg>
      </button>
      <button type="button" id="adminBtn" class="btn" onclick="checkAdminPassword()">🔧</button>
    </div>
  </div>
</header>
