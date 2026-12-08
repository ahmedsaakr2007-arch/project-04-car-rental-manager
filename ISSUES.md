# Issues - Drivo

## Correction, fourth pass

- The earlier claim that the desk booking window had Pick-up and Return rows with times was wrong: it had two date fields and no time inputs, so desk bookings were stored at 09:00 whatever time the desk meant. Corrected in this pass, and proven by clicking (booking DRV-48294 stored at 14:00).
- The earlier `contract.png` was produced by calling `SD.contract(1)` directly instead of through the UI, so it showed a working contract screen while the button that opens it was missing from the modal. Retaken through the UI.

## Fixed here

- **19.2 times of day.** Search, car page, booking, quote, desk booking and the
  contract now all carry a pick-up and a return time. Overlap is decided at the
  hour, not the day, so same-day turnover works when the car is back in time.
- **19.3 car card.** The card showed stars, trips and branch but not body, seats
  or transmission. Added, from data the search already returned.
- **19.6 contract preview.** There was no contract at all. Added `contract()` in
  the hub, `/api/contract`, and the desk's Contract modal with Print.
- **Found while building, fixed:** the desk's booking window showed only dates,
  so a desk booking made at 14:00 was recorded as 09:00. It now has Pick-up and
  Return rows with their times.

## Fixed after the first review

- **Overlap refusal named the wrong thing.** The web and desk paths refused with
  a fixed string and no booking. They now name the booking that holds the car.
  Verified on a live server: booking car 16 for 2027-03-10 09:00 to 03-11 09:00
  returns 200; 03-11 12:00 returns 200; 03-11 08:00 returns 400 "Dates overlap
  booking DRV-48294 (Mona Ali, 10 Mar to 11 Mar)" on both `/api/book` and the
  desk route. The `rule` field stays null: this app does not tag booking rules
  with codes anywhere, and the message carries the detail instead.
- **A database from the previous commit did not upgrade.** There was no ALTER
  TABLE and `init_schema()` never ran on an existing file, so booking gave a 500
  "no such column: start_time" and the contract a 500 "'start_time'".
  `ensure_columns()` now adds both columns at start-up. Verified: on a copy of
  the demo database with both columns dropped, the app started, `/api/contract`
  returned 200, `/api/bookings` returned 200 with times, and a booking went
  through with 200.

## Checked and confirmed already done

- **19.4 extras priced into the total.** Confirmed: `quote()` and `book()` add
  every selected extra per day to `lines` and to `total`, and the checkout shows
  each line. Nothing changed.
- **19.5 return check-in.** Confirmed: `return_check()` records fuel, odometer,
  damage and the late fee, and the desk's Return dialog is wired to it. Nothing
  changed.

## Disputed

None.

## Out of scope

None.
