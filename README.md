# ПУТЬ — мобильный клиент

Отдельная стартовая заготовка мобильного приложения на Expo / React Native.

## Загрузка в GitHub через сайт

1. Откройте репозиторий `Denis252/put-path`.
2. В меню выбора ветки создайте ветку `mobile-app` от `main` (если её ещё нет).
3. Перейдите в ветку `mobile-app`.
4. Нажмите **Add file → Upload files**.
5. Распакуйте архив и перетащите **содержимое папки `put-path-mobile`** в окно GitHub. В корне ветки должны оказаться `app/`, `app.json`, `package.json`, `tsconfig.json` и `README.md`.
6. Нажмите **Commit changes** и сохраните коммит в ветку `mobile-app`.
7. При необходимости создайте Pull Request из `mobile-app` в `main`.

## Локальный запуск

Требуется Node.js и npm. В папке проекта выполните:

```bash
npm install
npx expo start
```

Затем откройте проект через Expo Go по QR-коду.

## Перед публикацией в магазинах

В `app.json` замените `REPLACE_WITH_YOUR_BUNDLE_ID` и `REPLACE_WITH_YOUR_ANDROID_PACKAGE` на собственные уникальные идентификаторы.

## Текущий статус

Это минимальный мобильный стартовый экран и оболочка Expo Router. Авторизация, синхронизация с API, полноценный дневник, аналитика и настройки публикации в App Store / Google Play ещё не реализованы.
