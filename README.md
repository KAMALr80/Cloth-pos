# Thaan POS

कपड़े की दुकान का पूरा बिलिंग और स्टॉक सॉफ्टवेयर। A complete point of sale for a clothing shop: ready-made garments by size and colour, and cloth by the metre.

| Part | Built with |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| Backend | Laravel 13 (PHP 8.3) JSON API |
| Database | MySQL 8 |

Made to be **sold to many shops**: every shop has its own login and its own MySQL database, and works as long as its subscription runs. You control that from `/admin`.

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

## सब्सक्रिप्शन कैसे चलता है / Subscriptions

1. **You (admin)** open `/admin` > Settings and add your UPI ID or a picture of your QR code, and your mobile number. Set names, prices and features under Plans.
2. **A shop** signs up at `/signup`, tries the software free for some days, opens **Subscription**, chooses a plan, scans the QR code, pays and sends the UPI reference number (UTR).
3. **The shop calls you.** You see the payment in `/admin`, look for the same UTR in your bank app, and press **Money came, start it**.
4. **You decide** how many days, which features, how many logins and how many products. The shop's screen opens by itself.

Paying alone never opens anything: only your approval does. The software cannot see your bank account, so always check the UTR there. One UTR is accepted once.

| State | What the shop can do |
|---|---|
| Free trial, Active | Everything in its plan |
| Payment late | Works for some extra days (Settings), with a warning |
| Ended | Sees and prints everything, but makes no new bills |
| Not started, Stopped | Only the subscription page or your message |

You see how much a shop uses the software, never its sales figures or customers.

GST on clothes is chosen per piece: 5% up to ₹2,500 before GST and 18% above. The limits are in Settings. Confirm rates and HSN codes with your accountant.

## Install

You need PHP 8.3+ (with `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`), Composer, Node.js 22 and MySQL 8.

**Windows:** double-click `windows\install.bat` once, then `windows\start.bat` every day. It finds XAMPP by itself and also starts its MySQL (tested with MariaDB 10.11 too). XAMPP's PHP must be 8.3 or newer. To only look around, use `windows\demo.bat`: it adds a test admin and a demo shop and writes their logins to `windows\demo-login.txt`.

**Linux or Mac:**

```sql
CREATE DATABASE clothpos CHARACTER SET utf8mb4;
CREATE USER 'clothpos'@'127.0.0.1' IDENTIFIED BY 'your-password';
GRANT ALL ON `clothpos%`.* TO 'clothpos'@'127.0.0.1';
```

```bash
cd backend
cp .env.example .env          # write the MySQL password in DB_PASSWORD
composer install --no-dev
php artisan key:generate
php artisan pos:migrate
php artisan pos:admin          # your own admin login
php artisan serve             # http://127.0.0.1:8000

cd ../frontend                # in a second terminal
npm ci
npm run build
npm start                     # http://localhost:3000
```

**Docker:** `cp .env.example .env`, fill it in, then `docker compose up -d --build`.

Your panel is http://localhost:3000/admin. Shops use http://localhost:3000 and make their account with **Make an account**. To look around first: `php artisan pos:demo` adds a shop with two months of made-up trade.

**After an update** run `php artisan pos:migrate`. It upgrades the main database and every shop.

**From the first, one-shop version:** as MySQL root run ``GRANT ALL ON `clothpos%`.* TO 'clothpos'@'127.0.0.1';`` then `php artisan pos:migrate`, `php artisan pos:admin` and `php artisan pos:adopt clothpos <owner's mobile>`. All data, usernames and passwords stay.

## Phone and tablet

Connect them to the same Wi-Fi and open `http://<computer's IP>:3000`. Allow port 3000 in the firewall for private networks. Phone cameras scan only over `https`; a Bluetooth scanner works without it.

## Going online

Put both parts behind https, set `SESSION_SECURE_COOKIE=true` in `backend/.env`, and give the frontend the API address in `API_URL` before `npm run build`. `php artisan serve` is fine for one shop; for the internet use nginx or Apache with PHP-FPM.

## Look after it

```bash
# daily, all shops; keep a copy on another computer
mysqldump -u clothpos -p --databases $(mysql -u clothpos -p -N -e "show databases like 'clothpos%'") > backup-$(date +%F).sql
php artisan pos:password <shop-code> <username>     # a shop user's forgotten password
php artisan pos:admin admin                         # your own forgotten password
```

Photos and payment screenshots are in `backend/storage/app/private`. Back them up too.

## Tests

```sql
CREATE DATABASE clothpos_test;
```

```bash
cd backend && composer install && php artisan test
```

## Where things are

- `backend/app/Services/Bill.php`: every calculation on a bill, in whole paise. `frontend/src/lib/bill.ts` is the same arithmetic for the screen. Change both together; the API refuses a bill whose total differs.
- `backend/app/Services/SaleService.php`, `ReturnService.php`, `Stock.php`: billing, returns and stock, each in one MySQL transaction with row locks.
- `backend/app/Services/Tenancy.php`: opens the database of the shop that is logged in. `Subscriptions.php`: approving and extending.
- `backend/routes/api.php`: all API addresses and who may use them.
- `frontend/src/app/(app)`: one folder per screen; `frontend/src/app/admin` is the seller's panel. `frontend/src/lib/hi.ts`: Hindi text.

Shortcuts on the billing screen: **F2** search, **F8** hold, **F9** payment.
