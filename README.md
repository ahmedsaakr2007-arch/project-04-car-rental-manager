# Drivo - Car Rental Manager

## Hosted demo
Live at https://drivo-murex.vercel.app/ - no install.
The hosted demo seeds its database per instance, so it shows the screens with made-up
data and keeps your own choices in your browser.
No card is charged; the deposit is a demo figure.
Running it locally gives the desktop window and a real SQLite file in the project folder.
Every car, renter and price in the demo is invented.

Python app for car rental: search, bookings with protection plans, pick-up and return checks, fleet calendar.

## Run

    python app.py

Demo data is created on first run. All names and records in the demo data are made up.

![Booking desk at 1400 wide](screenshots/desk-1400.png)

The desk behind a booking at 1400 wide: the free cars for the chosen dates, with one booking opened on top.

![Booking dialog](screenshots/booking-modal.png)

One booking opened: the car, the renter, the pickup and return, the price breakdown with the discount and the tax, what is paid and what is left, and the desk actions.

---

## Desktop window

`python app.py` opens the app in a window of its own, never in a browser tab:

1. **pywebview** - a real desktop window (WebView2 on Windows). Install it once with
   `pip install pywebview`. The app still runs without it.
2. **Microsoft Edge or Google Chrome in app mode** - a window with no tabs and no
   address bar, used when pywebview is not installed.
3. **Your default browser** - the last resort, so the app always opens.

The server picks a free port every time, so all the projects can run at the same
time. Closing the window stops the server.

| Switch | What it does |
|---|---|
| `python app.py` | open the app window (the normal way) |
| `python app.py --browser` | use the default browser instead of a window |
| `python app.py --no-window` | serve only, open nothing (tests, servers) |
| `python app.py --check` | build everything and exit |

Building the .exe with auto-py-to-exe: **One File**, **Window Based**, Script
Location `app.py`, Additional Files `web` -> `web` and `data` -> `data`, an icon of your own
(this repository does not ship one), and in Advanced -> Hidden Imports add `webview`,
`webview.platforms.winforms`, `webview.platforms.edgechromium`, `clr` and
`clr_loader`. PyInstaller's bundled hooks then copy the WebView2 and .NET files
by themselves.
---

## Times of day

A rental has a pick-up time and a return time, not just dates. Both are asked
for in the search panel and again on the car page, and both travel with the
booking: the desk sees them on the booking, and the contract prints them.
Two bookings of the same car on the same day are allowed when the first one is
back before the second one goes out, so a car that comes back at 09:00 can leave
again at 12:00. A booking that starts before the car is back is refused, and the
message names the booking that has it.

## Screens

| Screen | What it shows |
|---|---|
| `screenshots/vehicle-list.png` | the search results, with body, seats and transmission on each car card |
| `screenshots/checkout-times.png` | the booking form, with pick-up and return times |
| `screenshots/contract.png` | the rental contract the desk prints at pick-up |

## Diagrams

The four design diagrams for the project, drawn before the build, are in `docs/`:

![Use case diagram](docs/01-use-case-diagram.png)
![Activity diagram](docs/02-activity-diagram.png)
![Sequence diagram](docs/03-sequence-diagram.png)
![Data flow diagram](docs/04-data-flow-diagram.png)
