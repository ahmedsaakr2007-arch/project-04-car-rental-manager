"""Sample data for the Drivo demo: 5 branches, 26 cars, 14 renters, about 140 bookings around today with
inspections, payments, reviews, damages, workshop orders and messages. The history is created through the
real business rules (a moving clock), so every number on the pages adds up.

    python data/seed.py
"""

from __future__ import annotations

import os
import random
import sys
from datetime import date, timedelta

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from data.database import Database          # noqa: E402
from logic.exceptions import ValidationError  # noqa: E402
from logic.hub import DriveHub, iso          # noqa: E402

BRANCHES = [  # name, city, address, x, y, airport
    ("Downtown Cairo", "Cairo", "12 Tahrir Square", 52, 44, 0),
    ("Cairo Airport T3", "Cairo", "Terminal 3 arrivals hall", 66, 30, 1),
    ("Alexandria Corniche", "Alexandria", "88 El Corniche Road", 30, 16, 0),
    ("New Giza", "Giza", "Pyramids Gardens, Gate 2", 40, 58, 0),
    ("Hurghada Marina", "Hurghada", "Sheraton Road, Marina", 82, 72, 0),
]

FEATURES = [("Bluetooth", "phone"), ("Apple CarPlay", "phone"), ("Android Auto", "phone"), ("Backup camera", "scan"), ("Heated seats", "flame"),
            ("Sunroof", "sun"), ("GPS navigation", "map"), ("USB charger", "bolt"), ("Child seat ready", "users"), ("Cruise control", "gauge"),
            ("Keyless entry", "key"), ("Pet friendly", "paw"), ("All-wheel drive", "wheel"), ("Leather seats", "star"), ("Lane assist", "shield")]

CARS = [  # make, model, year, body, trans, fuel, seats, doors, price, colour, hex, scene, branch, instant, delivery
    ("Kia", "Picanto", 2024, "Hatchback", "Automatic", "Petrol", 4, 5, 26, "Sky blue", "#4aa3ff", "city", 0, 1, 1),
    ("Hyundai", "i20", 2023, "Hatchback", "Manual", "Petrol", 5, 5, 30, "Red", "#e5384f", "city", 2, 1, 1),
    ("Toyota", "Yaris", 2024, "Hatchback", "Automatic", "Petrol", 5, 5, 32, "White", "#f4f5f7", "coast", 1, 1, 1),
    ("Volkswagen", "Golf", 2023, "Hatchback", "Automatic", "Petrol", 5, 5, 44, "Graphite", "#4b5563", "city", 3, 1, 0),
    ("Toyota", "Corolla", 2024, "Sedan", "Automatic", "Hybrid", 5, 4, 40, "Silver", "#c3c9d4", "city", 0, 1, 1),
    ("Hyundai", "Elantra", 2025, "Sedan", "Automatic", "Petrol", 5, 4, 42, "Midnight blue", "#1e2f6b", "coast", 2, 1, 0),
    ("Honda", "Civic", 2023, "Sedan", "Automatic", "Petrol", 5, 4, 46, "Pearl white", "#eef0f4", "city", 1, 0, 1),
    ("Mercedes-Benz", "C200", 2024, "Sedan", "Automatic", "Petrol", 5, 4, 98, "Obsidian black", "#15161b", "city", 0, 0, 1),
    ("BMW", "320i", 2024, "Sedan", "Automatic", "Petrol", 5, 4, 96, "Mineral grey", "#7a8191", "desert", 3, 0, 1),
    ("Tesla", "Model 3", 2025, "Sedan", "Automatic", "Electric", 5, 4, 92, "Deep red", "#a3162a", "city", 1, 1, 1),
    ("Nissan", "Qashqai", 2024, "SUV", "Automatic", "Petrol", 5, 5, 58, "Copper", "#b5651d", "desert", 3, 1, 0),
    ("Kia", "Sportage", 2025, "SUV", "Automatic", "Petrol", 5, 5, 62, "Forest green", "#2f6b4f", "coast", 4, 1, 1),
    ("Toyota", "RAV4 Hybrid", 2025, "SUV", "Automatic", "Hybrid", 5, 5, 74, "Lunar silver", "#b9bfc9", "desert", 4, 1, 1),
    ("Hyundai", "Tucson", 2024, "SUV", "Automatic", "Diesel", 5, 5, 60, "Teal", "#17808a", "coast", 2, 1, 0),
    ("Jeep", "Wrangler", 2023, "SUV", "Manual", "Petrol", 4, 4, 110, "Sand", "#d3b27a", "desert", 4, 0, 0),
    ("Land Rover", "Evoque", 2024, "SUV", "Automatic", "Petrol", 5, 5, 135, "Santorini black", "#1b1d22", "city", 0, 0, 1),
    ("Toyota", "Land Cruiser", 2024, "SUV", "Automatic", "Diesel", 7, 5, 160, "Pearl white", "#f2f2ee", "desert", 4, 0, 1),
    ("Toyota", "Hiace", 2023, "Van", "Manual", "Diesel", 9, 4, 85, "White", "#f4f5f7", "city", 1, 1, 1),
    ("Kia", "Carnival", 2024, "Van", "Automatic", "Diesel", 7, 5, 95, "Dark blue", "#27365f", "coast", 3, 1, 1),
    ("Mini", "Cooper Convertible", 2024, "Convertible", "Automatic", "Petrol", 4, 2, 88, "British green", "#1f5b3c", "coast", 2, 1, 0),
    ("Ford", "Mustang Convertible", 2023, "Convertible", "Automatic", "Petrol", 4, 2, 150, "Competition orange", "#ff7a1a", "desert", 4, 0, 0),
    ("Toyota", "Hilux", 2024, "Truck", "Manual", "Diesel", 5, 4, 78, "Grey", "#6b7280", "desert", 3, 1, 0),
    ("Ford", "Ranger", 2024, "Truck", "Automatic", "Diesel", 5, 4, 82, "Blue", "#2b5fd9", "desert", 4, 1, 0),
    ("Chevrolet", "Camaro", 2023, "Sports", "Automatic", "Petrol", 4, 2, 175, "Yellow", "#f5c518", "city", 0, 0, 0),
    ("Audi", "TT", 2023, "Sports", "Automatic", "Petrol", 4, 2, 130, "Nardo grey", "#8b9099", "coast", 2, 0, 0),
    ("Porsche", "911 Carrera", 2024, "Sports", "Automatic", "Petrol", 4, 2, 320, "Guards red", "#d00f1e", "city", 0, 0, 0),
]

EXTRAS = [("Child seat", 5, "day", "users"), ("GPS navigator", 4, "day", "map"), ("Additional driver", 8, "day", "user"), ("Wi-Fi hotspot", 6, "day", "globe"),
          ("Toll pass", 12, "trip", "ticket"), ("Full tank", 30, "trip", "flame"), ("Roof rack", 7, "day", "box")]

PLANS = [("Basic", 0, 1200, "Required by law. Covers third-party damage. You pay the first 1200 if the car is damaged."),
         ("Standard", 9, 500, "Covers the car and glass. You pay the first 500 if the car is damaged."),
         ("Premium", 16, 0, "Zero deductible. Covers the car, glass, tyres and roadside help.")]

RENTERS = [  # name, email, phone, licence, expiry-in-days, age, country, points
    ("Mona Ali", "mona.ali@mail.test", "01012345678", "EG-77120311", 900, 31, "Egypt", 620),
    ("Omar Khaled", "omar.khaled@mail.test", "01123456789", "EG-55482910", 1400, 38, "Egypt", 1740),
    ("Sara Hassan", "sara.hassan@mail.test", "01234567891", "EG-90321877", 600, 27, "Egypt", 80),
    ("Youssef Adel", "youssef.adel@mail.test", "01555667788", "EG-66109834", 25, 45, "Egypt", 310),
    ("Nada Fouad", "nada.fouad@mail.test", "01098765432", "EG-31205566", 1100, 23, "Egypt", 0),
    ("Emma Wilson", "emma.wilson@mail.test", "+44 7700 900123", "UK-WILSO901", 800, 34, "United Kingdom", 540),
    ("Chloe Martin", "chloe.martin@mail.test", "+33 6 12 34 56 78", "FR-12AB34567", 1500, 29, "France", 150),
    ("Hiro Tanaka", "hiro.tanaka@mail.test", "+81 90 1234 5678", "JP-4412-0098", 700, 41, "Japan", 90),
    ("Ivan Petrov", "ivan.petrov@mail.test", "+7 912 345 67 89", "RU-77AA12345", 1000, 36, "Russia", 40),
    ("Amira Salem", "amira.salem@mail.test", "01211223344", "EG-20198877", 2000, 52, "Egypt", 520),
    ("Karim Nabil", "karim.nabil@mail.test", "01099887766", "EG-88776655", 500, 24, "Egypt", 20),
    ("Laila Mostafa", "laila.mostafa@mail.test", "01155443322", "EG-12345098", 1300, 33, "Egypt", 210),
    ("Tarek Samy", "tarek.samy@mail.test", "01066554433", "EG-56565656", 400, 29, "Egypt", 0),
    ("Dina Farouk", "dina.farouk@mail.test", "01277889900", "EG-34343434", 1200, 40, "Egypt", 360),
]

COMMENTS = ["Clean car and a smooth pick-up. Would rent again.", "Great value. The team was friendly and quick.", "The car drove perfectly on the road trip.",
            "Easy booking, easy return. Thank you.", "A bit dusty inside, but everything worked.", "Lovely car. The fuel was full as promised.",
            "Pick-up took a little long, the car itself was excellent.", "Perfect for the family. Lots of space.", "Fast delivery to the hotel. Five stars.",
            "Good car, fair price.", "The air conditioning was amazing in the heat."]

MESSAGES = ["Hello, can I pick the car up an hour earlier?", "Is the child seat included in the price?", "Thanks, see you at the airport.",
            "Can I return the car at another branch?", "Do you accept cash at pick-up?"]


def seed(path: str | None = None, rng_seed: int = 4) -> None:
    rnd = random.Random(rng_seed)
    db = Database(path)
    db.reset()
    today = date.today()
    hub = DriveHub(db)
    for b in BRANCHES:
        db.insert("branches", dict(zip(("name", "city", "address", "map_x", "map_y", "airport"), b)))
    for name, icon in FEATURES:
        db.insert("features", {"name": name, "icon": icon})
    for p in PLANS:
        db.insert("insurance_plans", dict(zip(("name", "per_day", "deductible", "description"), p)))
    for e in EXTRAS:
        db.insert("extras", dict(zip(("name", "price", "per", "icon"), e)))
    for yr in (today.year, today.year + 1):
        db.insert("seasons", {"name": "Summer peak", "start_date": f"{yr}-06-15", "end_date": f"{yr}-08-31", "multiplier": 1.25})
        db.insert("seasons", {"name": "Spring break", "start_date": f"{yr}-04-01", "end_date": f"{yr}-04-20", "multiplier": 1.15})
        db.insert("seasons", {"name": "New Year", "start_date": f"{yr}-12-20", "end_date": f"{yr + 1}-01-05", "multiplier": 1.30})
    db.insert("promos", {"code": "WELCOME10", "percent": 10, "start_date": iso(today - timedelta(days=60)), "end_date": iso(today + timedelta(days=240)), "min_days": 2, "uses_left": 200})
    db.insert("promos", {"code": "WEEKEND15", "percent": 15, "start_date": iso(today - timedelta(days=10)), "end_date": iso(today + timedelta(days=90)), "min_days": 2, "uses_left": 60})
    db.insert("promos", {"code": "LONGTRIP20", "percent": 20, "start_date": iso(today - timedelta(days=30)), "end_date": iso(today + timedelta(days=180)), "min_days": 5, "uses_left": 40})
    db.insert("promos", {"code": "SUMMER25", "percent": 25, "start_date": iso(today - timedelta(days=200)), "end_date": iso(today - timedelta(days=120)), "min_days": 3, "uses_left": 0})

    feat_ids = [r["id"] for r in db.rows("SELECT id FROM features")]
    for i, c in enumerate(CARS):
        make, model, year, body, trans, fuel, seats, doors, price, colour, hexv, scene, branch, instant, delivery = c
        km = rnd.randint(4000, 52000)
        cid = db.insert("cars", {"plate": f"{rnd.choice('ABCDEFGHJKLMNPRSTUVXYZ')}{rnd.choice('ABCDEFGHJKLMNPRSTUVXYZ')}{rnd.choice('ABCDEFGHJKLMNPRSTUVXYZ')} {rnd.randint(1000, 9999)}",
                                 "make": make, "model": model, "year": year, "body": body, "transmission": trans, "fuel": fuel, "seats": seats, "doors": doors,
                                 "daily_price": price, "color": colour, "color_hex": hexv, "scene": scene, "mileage": km, "last_service_km": km - rnd.randint(1000, 8500),
                                 "status": "active", "branch_id": branch + 1, "instant": instant, "delivery": delivery,
                                 "description": f"{year} {make} {model} in {colour.lower()}. {fuel} engine, {trans.lower()} gearbox, {seats} seats. Cleaned and checked before every rental."})
        n = rnd.randint(5, 9) + (3 if body in ("SUV", "Sedan") else 0)
        for f in rnd.sample(feat_ids, n):
            db.run("INSERT OR IGNORE INTO car_features (car_id, feature_id) VALUES (?, ?)", [cid, f])
    cars = db.rows("SELECT * FROM cars ORDER BY id")
    for i, (name, email, phone, lic, exp, age, country, pts) in enumerate(RENTERS):
        born = date(today.year - age, rnd.randint(1, 12), rnd.randint(1, 28))
        db.insert("customers", {"name": name, "email": email, "phone": phone, "license_no": lic, "license_expiry": iso(today + timedelta(days=exp)), "country": country,
                                "birth_date": iso(born), "points": pts, "verified": 1, "blocked": 0, "joined": iso(today - timedelta(days=rnd.randint(30, 700)))})
    db.run("UPDATE customers SET verified = 0 WHERE email = 'tarek.samy@mail.test'")
    db.run("UPDATE customers SET blocked = 1 WHERE email = 'ivan.petrov@mail.test'")
    ok_renters = [r for r in db.rows("SELECT * FROM customers WHERE blocked = 0 AND verified = 1 AND license_expiry > ?", [iso(today + timedelta(days=150))])]
    workshop_car = cars[7]["id"]           # in the shop now
    service_car = cars[12]["id"]           # booked service in 3 days

    def at(d: date) -> None:
        hub.clock = lambda: d

    def stay(car: dict, start: date, length: int, kind: str) -> None:
        """Create one booking through the real rules. kind: returned | cancelled | active | future | today_out | late."""
        renter = rnd.choice(ok_renters)
        end = start + timedelta(days=length)
        extras = [{"id": rnd.randint(1, 7), "quantity": 1}] if rnd.random() < 0.4 else []
        plan = rnd.choice([1, 2, 3])
        try:
            at(start - timedelta(days=rnd.randint(1, 12)) if kind != "today_out" else today - timedelta(days=2))
            b = hub.book(car["id"], renter["id"], iso(start), iso(end), rnd.choice(["", "", "WELCOME10"]) if length >= 2 else "", extras, plan,
                         bool(car["delivery"]) and rnd.random() < 0.3, None, None, rnd.choice(["card", "card", "wallet"]), rnd.choice(["web", "web", "desk", "app"]))
            if kind == "cancelled":
                at(start - timedelta(days=rnd.choice([1, 4])))
                hub.cancel(b["id"])
            elif kind in ("returned", "active", "late"):
                at(start)
                inspection = db.row("SELECT mileage FROM cars WHERE id = ?", [car["id"]]) or {"mileage": 0}
                hub.pickup(b["id"], rnd.choice([8, 8, 8, 7]), inspection["mileage"], True, "")
                if kind == "returned":
                    at(end + timedelta(days=1 if rnd.random() < 0.12 else 0))
                    km = inspection["mileage"] + rnd.randint(80, 190) * length + (rnd.randint(300, 700) if rnd.random() < 0.15 else 0)
                    dmg = None
                    if rnd.random() < 0.08:
                        dmg = {"severity": rnd.choice(["minor", "medium"]), "description": rnd.choice(["Scratch on the rear bumper", "Dent on the left door", "Cracked side mirror cover"]),
                               "cost": rnd.choice([120, 340, 600])}
                    hub.return_car(b["id"], rnd.choice([8, 8, 7, 6, 4]), km, rnd.random() > 0.08, "", dmg, rnd.choice(["card", "cash"]))
                    if rnd.random() < 0.65:
                        hub.add_review(b["id"], rnd.choice([5, 5, 5, 4, 4, 3]) if rnd.random() > 0.05 else 2, rnd.choice(COMMENTS))
        except ValidationError:
            pass
        finally:
            at(today)

    # guaranteed demo rows first: cars leaving today, one overdue, one coming back today
    for c, (offs, ln, kind) in zip([cars[1], cars[2], cars[4], cars[6]], [(0, 3, "today_out"), (-5, 4, "late"), (-3, 3, "active"), (0, 2, "today_out")]):
        stay(c, today + timedelta(days=offs), ln, kind)
    for car in cars:
        if car["id"] == workshop_car:
            cursor = today - timedelta(days=45)
            limit = today - timedelta(days=2)
        else:
            cursor = today - timedelta(days=rnd.randint(55, 75))
            limit = today + timedelta(days=rnd.randint(18, 40))
        while True:
            cursor += timedelta(days=rnd.randint(0, 4))
            length = rnd.randint(2, 8)
            if cursor + timedelta(days=length) > limit:
                break
            if car["id"] == service_car and cursor + timedelta(days=length) > today + timedelta(days=2) and cursor < today + timedelta(days=5):
                cursor += timedelta(days=6)
                continue
            if cursor + timedelta(days=length) <= today - timedelta(days=1):
                kind = "cancelled" if rnd.random() < 0.08 else "returned"
            elif cursor <= today < cursor + timedelta(days=length):
                kind = "active"
            else:
                kind = "cancelled" if rnd.random() < 0.05 else "future"
            stay(car, cursor, length, kind)
            cursor += timedelta(days=length)
    # workshop and service orders
    db.insert("maintenance", {"car_id": workshop_car, "kind": "Brake service", "status": "in_shop", "start_date": iso(today - timedelta(days=1)), "end_date": iso(today + timedelta(days=4)),
                              "cost": 380, "mileage": (db.row("SELECT mileage FROM cars WHERE id = ?", [workshop_car]) or {"mileage": 0})["mileage"], "note": "Front pads and discs"})
    db.update("cars", workshop_car, {"status": "maintenance"})
    db.insert("maintenance", {"car_id": service_car, "kind": "Regular service", "status": "scheduled", "start_date": iso(today + timedelta(days=2)), "end_date": iso(today + timedelta(days=3)),
                              "cost": 0, "mileage": 0, "note": "Oil, filters and tyre rotation"})
    for c in rnd.sample(cars, 5):
        d = today - timedelta(days=rnd.randint(8, 50))
        db.insert("maintenance", {"car_id": c["id"], "kind": rnd.choice(["Regular service", "Tyre change", "Battery check", "Deep clean"]), "status": "done", "start_date": iso(d),
                                  "end_date": iso(d), "cost": rnd.choice([85, 140, 220, 310]), "mileage": c["mileage"], "note": ""})
    db.insert("damages", {"car_id": cars[3]["id"], "booking_id": None, "severity": "minor", "description": "Small scratch on the front bumper", "cost": 90, "status": "open", "reported_on": iso(today - timedelta(days=3))})
    # favourites and messages
    for r in ok_renters[:6]:
        for c in rnd.sample(cars, 3):
            db.run("INSERT OR IGNORE INTO favorites (customer_id, car_id) VALUES (?, ?)", [r["id"], c["id"]])
    for r in rnd.sample(ok_renters, 4):
        hub.send_message(r["id"], rnd.choice(MESSAGES))
    # services that were booked automatically in the past are finished by now
    for m in db.rows("SELECT id FROM maintenance WHERE status = 'scheduled' AND end_date < ?", [iso(today)]):
        db.update("maintenance", m["id"], {"status": "done", "cost": rnd.choice([85, 140, 180, 220, 310])})
    at(today)
    db.close()
    print(f"Seeded {db.path}: {len(cars)} cars, {len(RENTERS)} renters, "
          f"{Database(db.path).value('SELECT COUNT(*) FROM bookings')} bookings.")


if __name__ == "__main__":
    seed()
