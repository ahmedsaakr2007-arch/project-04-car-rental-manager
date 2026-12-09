# Changes - Drivo (project-04-car-rental-manager)

## Fourth pass: two defects the tester found, both in the desk console

1. **The counter booking window had no time fields.** `web/app-staff.js` `D.counter` built its payload and its `explore` call with dates only, so `logic/hub.py` `desk_book` fell back to 09:00 for both times and a 14:00 desk booking was stored as 09:00. Fixed: the window now has "Pick-up time" and "Return time" inputs, both carried into the `explore` call and into the `desk/book` payload as `start_time` / `end_time`.
   Proven by clicking, on a fresh start of the app: set both times to 14:00, pick a car, press Create booking. The booking modal shows `Pick-up Tue, Dec 8, 2026 at 14:00` and `Return Fri, Dec 11, 2026 at 14:00` (booking DRV-48294), and the row in SQLite reads `start_time 14:00, end_time 14:00`.
2. **The Contract button never appeared.** `web/app-staff.js` built the modal body with the actions row and pushed the Contract button into that row afterwards, so it was never in the DOM. Fixed: the button is pushed before the row is built.
   Proven by clicking: the booking modal now lists `Pick up, Mark no-show, Cancel, Change car, Take payment, Contract`, and pressing Contract opens the contract preview (Contract DRV-48142, with Print and Close).

### Screenshots, and how they were taken

Every screenshot in `screenshots/` was captured by clicking through the running app in a browser - nothing was produced by calling a function or a route directly.

- `contract.png` was retaken for this pass: Bookings, open a booking, press Contract, capture the printed preview. The previous version had been produced by calling `SD.contract(1)` directly, which is why the missing trigger was not visible in it.
- `desk-1400.png`: the counter booking at 14:00, after Create booking.
- `booking-modal.png`: the booking modal with the Contract button in the action row.

Built from `ahmedsaakr2007-arch/project-04-car-rental-manager` at commit `1f08e88`.
Full files, not patches. No password, key, token or `.env` is in this zip; the
demo database (`drivo.db`) and `__pycache__` are not either - the app creates the
database on first run.

## 19.1 README screenshots

`README.md` gains a **Screens** section with three 1280x800 light-mode window
shots in `screenshots/`. There is no narrow layout in this app, so no 390-wide
shot.

## 19.2 Times of day in the search

- `data/schema.sql`: `bookings.start_time` and `bookings.end_time`, `TEXT NOT NULL
  DEFAULT '09:00'`. `Database.init_schema()` adds both columns to an existing
  database, so an old `drivo.db` keeps working.
- `logic/hub.py`: `explore()`, `quote()`, `book()`, `desk_book()` and the new
  `contract()` take `start_time` / `end_time` (default `09:00`). `_conflicts()`
  compares `start_date||' '||start_time` at the hour instead of comparing dates,
  so a car that is back at 09:00 can go out again at 12:00 the same day, and a
  booking that starts at 08:00 the same day is refused with a message naming the
  booking that holds the car.
- `ui/api.py`: `explore`, `quote`, `book` pass the two times through; new
  `GET /api/contract?id=<booking>`.
- `web/app.js`: the search panel has Pick-up time and Return time next to the
  dates; the pill in the header shows them; the car page has time inputs beside
  the date inputs; the checkout line reads "Mon 5 Jan at 10:00 to Fri 9 Jan at
  10:00 (4 days)".
- `web/app-staff.js`: the desk booking window shows separate Pick-up and Return
  rows, each with its date and time.

## 19.3 Class, seats and transmission on the vehicle card

`web/app.js` `carCard()` gains a `.card-specs` row (body, seats, transmission)
under the branch line, with the pill styling in `web/theme.css`. The data was
already in `explore()`; only the card was missing it.

## 19.6 Contract preview

`logic/hub.py` `contract(bid)` and `GET /api/contract` return the renter with
licence and expiry, the car with plate, body, seats and transmission, the
branches, both dates with their times, days, protection plan, total, deposit,
paid and balance. `SD.contract()` in `web/app-staff.js` shows it as a wide modal
with a Print button, and `SD.openBooking()` has a Contract button.

## Fixed after the first review

- **The overlap refusal now names the booking.** `_conflicts()` returned a
  boolean and the caller raised the fixed string "This car is already booked for
  these dates". It is now `_conflict()`, which returns the booking that has the
  car, and `_conflict_message()` builds the refusal from it:
  "Dates overlap booking DRV-48294 (Mona Ali, 10 Mar to 11 Mar)". The same
  message is used on the web booking path, the desk path and the change-car and
  extend-booking paths, and `explore()` and `quote()` still only ask whether
  there is a clash.
- **An existing database now upgrades.** `app.py` never ran `init_schema()` on an
  existing file and there was no ALTER TABLE, so a database from the previous
  commit failed with "no such column: start_time". `data/database.py` gains
  `ensure_columns()`, which adds `bookings.start_time` and `bookings.end_time` as
  `TEXT NOT NULL DEFAULT '09:00'` when they are missing, and `app.py` calls it on
  every start, right after `db.connect()` and before the demo seed. Existing rows
  read 09:00. `init_schema()` is left alone because `schema.sql` drops and
  recreates every table, which would wipe a real database.
- `.pytest_cache` is no longer in the zip.

## Tests

`tests/test_hub.py` gains `test_times_of_day_are_kept_and_respected`: a car can
go out twice in one day once it is back, a booking that starts before the car is
back is refused, the times survive a quote, and the contract carries the code,
the pick-up time, the deposit and the renter.

    python -m pytest tests -q   ->  35 passed, 0 failed, 0 skipped

Run on the full clone at the delivered commit, with Playwright installed and Chrome present (the zips in file 02 carry changed files only, so the suite cannot be collected from the archive itself). An earlier version of this file said 32 passed, 1 skipped and a report to the tester said 34 passed, 1 skipped: both were wrong. They came from partial runs taken before the desk-time and Contract tests existed, with Playwright missing so the browser half of test_ui_smoke skipped. With Playwright installed nothing skips.
    python app.py --check       ->  App built OK: 55 actions

## Out of scope, left alone

19.4 (extras priced into the total) and 19.5 (return check-in) were checked in
this repo and were already there; see ISSUES.md.
