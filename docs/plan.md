# Plan (Drivo, car rental)

## Users
| User | What they do |
| --- | --- |
| Renter | Searches cars with a map and price pins, books with a protection plan and extras, manages trips, saves cars, messages the desk, rates finished trips |
| Fleet desk | Runs the day: pick-ups and returns with fuel and odometer checks, a calendar of every car, counter bookings, maintenance, damages, renters, prices, reports |

## Look
Renter side follows the Turo marketplace: white pages, electric purple (#593BFB) buttons, mint (#5CE0B8) trust badges, photo-first car cards, a map with price pins and a sticky booking box. The fleet console is a dark purple icon rail with lavender pages, gradient KPI tiles and a timeline of coloured booking bars. Reference: Turo design notes (github.com/Meliwat/awesome-ios-design-md, travel/turo).

## Rules (R1-R20)
Overlap, 1 to 30 days, renter checks (21+, verified licence, not blocked), workshop windows, weekly discounts, seasons and weekend prices, promo codes, protection plans, loyalty tiers, young driver fee, 20% deposit, cancellation window, pick-up conditions, return fees (km, fuel, late), balance at return, automatic service after 10000 km, major damage to the workshop, one review per finished trip, extensions, one-way and delivery fees.

## Data (18 tables)
branches, cars, features, car_features, customers, insurance_plans, extras, seasons, promos, bookings, booking_extras, payments, maintenance, damages, inspections, reviews, favorites, messages.

## Demo data
First run builds 5 branches, 26 cars, 14 renters and about 290 bookings through the real rules, with reviews, damages, work orders and messages.
