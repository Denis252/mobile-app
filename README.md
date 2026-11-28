# ПУТЬ — мобильное приложение

Мобильный клиент на Expo SDK 58, React Native и TypeScript. В приложении подготовлены стартовый экран, регистрация, вход и редактирование личного профиля.

## Требования

- Node.js 22.13 или новее в линейке 22 (рекомендуется Node 22 LTS); также поддерживаются Node 24.3+ и Node 26+
- npm
- Expo Go для SDK 58 на устройстве или Android Studio / Xcode для эмулятора

## Установка и запуск

```bash
npm install
npx expo start -c
```

Откройте QR-код в Expo Go. Если Expo сообщает о несовместимых версиях библиотек, выполните:

```bash
npx expo install --fix
npx expo-doctor
```

Для запуска на эмуляторе используйте `npm run android` или `npm run ios`.

Проверка TypeScript:

```bash
npm run typecheck
```

## Переменные окружения

Скопируйте `.env.example` в `.env` и укажите адрес API:

```env
EXPO_PUBLIC_API_URL=http://localhost:3000/api
```

Для физического телефона вместо `localhost` укажите локальный IP-адрес компьютера, на котором запущен сервер API, например `http://192.168.1.10:3000/api`. Телефон и компьютер должны быть в одной сети, а порт сервера — доступен из локальной сети.

Не помещайте секреты и приватные ключи в переменные с префиксом `EXPO_PUBLIC_`: они встраиваются в клиентское приложение.

## Авторизация и профиль

Клиент ожидает серверный API со следующими маршрутами:

- `POST /auth/register` — регистрация с `{ name, email, password }`
- `POST /auth/login` — вход с `{ email, password }`
- `GET /users/me` — получение профиля с заголовком `Authorization: Bearer <accessToken>`
- `PATCH /users/me` — обновление профиля с тем же заголовком

Успешные ответы регистрации и входа должны иметь формат `{ accessToken, user }`. Профиль пользователя использует поля `id`, `email`, `name`, `age`, `heightCm`, `weightKg`, `goal`. Точный контракт описан в [docs/api-contract.md](docs/api-contract.md).

Токен хранится через Expo SecureStore. Пароль на устройстве не сохраняется. Сам сервер, база данных, хеширование паролей, проверка токенов и восстановление пароля в этом репозитории пока не реализованы.

## Структура

- `app/` — маршруты Expo Router
- `src/lib/api.ts` — общий HTTP-клиент
- `src/lib/auth.ts` — клиентские операции авторизации и профиля
- `.env.example` — пример локальной конфигурации

## Идентификаторы приложения

Сейчас используются временные идентификаторы `com.putpath.mobile` для iOS и Android. Перед публикацией в App Store и Google Play проверьте их уникальность и при необходимости замените на принадлежащие вам идентификаторы.

## Текущий статус

Подготовлены стартовый экран, формы регистрации и входа, безопасное локальное хранение access token и форма профиля с интеграцией через API. Проект обновлён до Expo SDK 58, React 19.3 и React Native 0.88. Для полноценной работы авторизации нужно реализовать серверные маршруты из контракта и настроить `.env`.

Дневник питания, синхронизация, тесты и публикационные настройки ещё не реализованы. После обновления необходимо выполнить установку зависимостей, Expo Doctor, проверку TypeScript и тестирование на устройстве.

## Backend (initial implementation)

A first backend implementation is available in `backend/`:

- Express + TypeScript API
- PostgreSQL schema in `backend/schema.sql`
- Registration and login with bcrypt password hashing
- Signed bearer access tokens
- Authenticated profile read/update endpoints
- Request validation, security headers and rate limiting

To run it locally, create a PostgreSQL database, execute `backend/schema.sql`, copy `backend/.env.example` to `backend/.env`, set `DATABASE_URL` and a private `JWT_SECRET` (at least 32 characters), then run from the `backend/` directory:

```bash
npm install
npm run dev
```

Check the server at `http://localhost:3000/api/health`. For the mobile app, set `EXPO_PUBLIC_API_URL` in the project root to `http://YOUR_COMPUTER_LAN_IP:3000/api` (not `localhost` when testing on a physical phone).

This backend is an initial development foundation, not a production deployment. Automated tests, HTTPS hosting, password recovery, refresh-token rotation, monitoring and database backups still need to be added before public launch.
