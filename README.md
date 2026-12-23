# Thaan POS

कपड़े की दुकान का पूरा बिलिंग और स्टॉक सॉफ्टवेयर। A complete point of sale for a clothing shop: ready-made garments by size and colour, and cloth by the metre.

| Part | Built with |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| Backend | Laravel 13 (PHP 8.3) JSON API |
| Database | MySQL 8 |

One layout for phone, tablet and laptop. Hindi and English, switched with one button.

## क्या-क्या है / Features

- **Billing:** USB, Bluetooth or camera barcode scanning, search, size and colour picker, metre sales, item and bill discounts, coupons, loyalty points, salesperson, hold and resume, split payment (cash, UPI QR, card, credit note), udhaar with a limit.
- **Bills:** 80/58 mm receipt, A4 GST invoice, WhatsApp message.
- **Returns and exchange:** part returns, credit notes that pay for the next bill, cash back by a manager.
- **Products:** size × colour matrix, automatic EAN-13 barcodes, photos, CSV import, label printing (50×25, 38×25, A4).
- **Stock:** history of every piece, corrections, damage, counting by scanner, low-stock list.
- **Purchases:** supplier bills, moving average cost, supplier dues.
- **Customers:** udhaar account, points, measurements, WhatsApp reminders.
- **Alterations:** fitting and stitching jobs from the counter to the tailor and back.
- **Cash register:** opening cash, closing count, difference, cash in and out, expenses.
- **Reports:** sales and profit, best sellers by category, size and colour, GST by rate and HSN, staff commission, slow stock. CSV export.
- **Staff:** owner, manager and cashier, each with their own limits, and an activity log.

GST on clothes is chosen per piece: 5% up to ₹2,500 before GST and 18% above. The limits are in Settings. Confirm rates and HSN codes with your accountant.

## Install

You need PHP 8.3+ (with `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`), Composer, Node.js 22 and MySQL 8.

**Windows:** double-click `windows\install.bat` once, then `windows\start.bat` every day.

**Linux or Mac:**

```sql
CREATE DATABASE clothpos CHARACTER SET utf8mb4;
CREATE USER 'clothpos'@'127.0.0.1' IDENTIFIED BY 'your-password';
GRANT ALL ON clothpos.* TO 'clothpos'@'127.0.0.1';
```

```bash
cd backend
cp .env.example .env          # write the MySQL password in DB_PASSWORD
composer install --no-dev
php artisan key:generate
php artisan migrate --force
php artisan serve             # http://127.0.0.1:8000

cd ../frontend                # in a second terminal
npm ci
npm run build
npm start                     # http://localhost:3000
```

**Docker:** `cp .env.example .env`, fill it in, then `docker compose up -d --build`.

Open http://localhost:3000. The first screen makes the owner login. Tick **Add sample products and bills** there to try the software with two months of made-up trade. Use an empty database for the real shop.

## Phone and tablet

Connect them to the same Wi-Fi and open `http://<computer's IP>:3000`. Allow port 3000 in the firewall for private networks. Phone cameras scan only over `https`; a Bluetooth scanner works without it.

## Going online

Put both parts behind https, set `SESSION_SECURE_COOKIE=true` in `backend/.env`, and give the frontend the API address in `API_URL` before `npm run build`. `php artisan serve` is fine for one shop; for the internet use nginx or Apache with PHP-FPM.

## Look after it

```bash
mysqldump -u clothpos -p clothpos > backup-$(date +%F).sql   # daily; keep a copy outside the shop
php artisan pos:password owner                               # forgotten password
```

Product photos are in `backend/storage/app/private/products`. Back them up too.

## Tests

```sql
CREATE DATABASE clothpos_test; GRANT ALL ON clothpos_test.* TO 'clothpos'@'127.0.0.1';
```

```bash
cd backend && composer install && php artisan test
```

## Where things are

- `backend/app/Services/Bill.php`: every calculation on a bill, in whole paise. `frontend/src/lib/bill.ts` is the same arithmetic for the screen. Change both together; the API refuses a bill whose total differs.
- `backend/app/Services/SaleService.php`, `ReturnService.php`, `Stock.php`: billing, returns and stock, each in one MySQL transaction with row locks.
- `backend/routes/api.php`: all API addresses and who may use them.
- `frontend/src/app/(app)`: one folder per screen. `frontend/src/lib/hi.ts`: Hindi text.

Shortcuts on the billing screen: **F2** search, **F8** hold, **F9** payment.
