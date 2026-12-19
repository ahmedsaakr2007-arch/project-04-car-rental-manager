"""Logic tier: every Drivo business rule (R1-R20) and the numbers shown on the pages.

Rules
 R1  Two live bookings cannot overlap on one car (a car may leave and return the same day).
 R2  A rental lasts 1 to 30 days and the end date is after the start date.
 R3  Renters must be 21+, not blocked, with a verified licence valid until the return date.
 R4  Only active cars can be booked, and never over a maintenance window.
 R5  Weekly discount 10% from 7 days, 20% from 28 days.
 R6  Seasonal multiplier on the daily price, plus 10% on Friday and Saturday nights.
 R7  Promo codes must match the dates, the length and have uses left.
 R8  Every booking has a protection plan; Basic is included, the others cost per day.
 R9  Loyalty: Gold (500 points) gets 5% off, Platinum (1500 points) gets 10% off.
 R10 Drivers under 25 pay a young-driver fee per day.
 R11 20% deposit is paid online; payments can never be more than the total.
 R12 Free cancellation 48 hours before pick-up, later costs one day.
 R13 Pick-up only from the start date on, with a free car and a paid deposit.
 R14 Return: 200 km per day included, 0.25 per extra km; 6 per missing eighth of fuel; 1.5x daily price per late day.
 R15 The balance is settled when the car is returned.
 R16 After 10000 km without service a service is booked automatically.
 R17 A major damage sends the car to the workshop.
 R18 Only a returned booking can be reviewed, once.
 R19 A booking can be extended while the car is free (up to 30 days in total).
 R20 One-way returns (another branch) and delivery have fixed fees.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any, Callable

from data.database import Database
from logic.exceptions import ValidationError

LIVE = ("booked", "active")
TAX = 0.14
DEPOSIT_RATE = 0.20
YOUNG_FEE = 12.0
DELIVERY_FEE = 40.0
ONE_WAY_FEE = 25.0
KM_PER_DAY = 200
KM_PRICE = 0.25
FUEL_EIGHTH = 6.0
LATE_FACTOR = 1.5
SERVICE_EVERY = 10000
WEEKEND = (4, 5)
PAY_METHODS = ("card", "cash", "wallet")


def money(x: float) -> float:
    return round(float(x) + 1e-9, 2)


def tier_of(points: int) -> str:
    return "Platinum" if points >= 1500 else "Gold" if points >= 500 else "Silver"


def tier_discount(points: int) -> float:
    return {"Platinum": 0.10, "Gold": 0.05}.get(tier_of(points), 0.0)


def parse(s: str) -> date:
    try:
        return datetime.strptime(str(s)[:10], "%Y-%m-%d").date()
    except ValueError:
        raise ValidationError("Please enter a valid date") from None


def iso(d: date) -> str:
    return d.isoformat()


def number(value: Any, message: str = "Enter a valid amount") -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        raise ValidationError(message) from None


class DriveHub:
    def __init__(self, db: Database, clock: Callable[[], date] | None = None):
        self.db = db
        self.clock = clock or date.today

    def today(self) -> str:
        return iso(self.clock())

    def _now(self) -> str:
        return f"{self.today()} {datetime.now().strftime('%H:%M')}"

    def _car(self, car_id: int) -> dict[str, Any]:
        car = self.db.row("SELECT * FROM cars WHERE id = ?", [car_id])
        if not car:
            raise ValidationError("Car not found")
        return car

    def _customer(self, cid: int | None) -> dict[str, Any]:
        c = self.db.row("SELECT * FROM customers WHERE id = ?", [cid]) if cid else None
        if not c:
            raise ValidationError("Renter not found")
        c["tier"] = tier_of(c["points"])
        return c

    def ensure_customer(self, cid: int | None, renter: dict[str, Any] | None) -> dict[str, Any]:
        """The demo runs several instances and each has its own copy of the seed, so a
        renter registered by one request can be missing from the next one. The
        browser keeps the renter it created and sends it with the quote and the
        booking, so the instance taking the booking creates the renter here
        instead of turning the visitor away."""
        row = self.db.row("SELECT * FROM customers WHERE id = ?", [cid]) if cid else None
        if row:
            row["tier"] = tier_of(row["points"])
            return row
        email = str((renter or {}).get("email", "")).strip().lower()
        if not email:
            raise ValidationError("Renter not found")
        row = self.db.row("SELECT * FROM customers WHERE lower(email) = ?", [email])
        if row:
            row["tier"] = tier_of(row["points"])
            return row
        try:
            born = iso(parse(str((renter or {}).get("birth") or "1995-01-01")))
        except (ValueError, TypeError):
            born = "1995-01-01"
        new_id = self.db.insert("customers", {
            "name": str((renter or {}).get("name") or email.split("@")[0]).strip() or "Demo renter",
            "email": email,
            "phone": str((renter or {}).get("phone") or ""),
            "license_no": str((renter or {}).get("licence") or "DEMO-00000"),
            "license_expiry": str((renter or {}).get("expiry") or iso(self.clock() + timedelta(days=365))),
            "country": str((renter or {}).get("country") or "Egypt"),
            "birth_date": born, "points": 0, "verified": 1, "blocked": 0, "joined": self.today()})
        row = self.db.row("SELECT * FROM customers WHERE id = ?", [new_id])
        row["tier"] = tier_of(row["points"])
        return row

    def _booking(self, bid: int) -> dict[str, Any]:
        b = self.db.row("SELECT * FROM bookings WHERE id = ?", [bid])
        if not b:
            raise ValidationError("Booking not found")
        return b

    def _paid(self, bid: int) -> float:
        return money(self.db.value("SELECT COALESCE(SUM(CASE WHEN kind='refund' THEN -amount ELSE amount END),0) FROM payments WHERE booking_id = ?", [bid]))

    def customers(self) -> list[dict[str, Any]]:
        rows = self.db.rows("SELECT * FROM customers ORDER BY name")
        for r in rows:
            r["tier"] = tier_of(r["points"])
        return rows

    def customer_by_email(self, email: str) -> dict[str, Any]:
        row = self.db.row("SELECT id FROM customers WHERE lower(email) = ?", [email.strip().lower()])
        if not row:
            raise ValidationError("No renter with this email. Sign up first.")
        return self.profile(row["id"])

    def register(self, name: str, email: str, phone: str, licence: str, expiry: str, birth: str, country: str = "Egypt") -> dict[str, Any]:
        name, email, phone, licence = name.strip(), email.strip().lower(), phone.strip(), licence.strip()
        if len(name) < 3:
            raise ValidationError("Please enter your full name")
        if "@" not in email or "." not in email.split("@")[-1]:
            raise ValidationError("Please enter a valid email address")
        if len(phone) < 7:
            raise ValidationError("Please enter a valid phone number")
        if len(licence) < 5:
            raise ValidationError("Please enter your driving licence number")
        parse(expiry)
        born = parse(birth)
        if self.db.row("SELECT id FROM customers WHERE lower(email) = ?", [email]):
            raise ValidationError("This email is already registered")
        cid = self.db.insert("customers", {"name": name, "email": email, "phone": phone, "license_no": licence, "license_expiry": expiry,
                                           "country": country or "Egypt", "birth_date": iso(born), "points": 0, "verified": 1, "blocked": 0, "joined": self.today()})
        return self.profile(cid)

    def _age(self, c: dict[str, Any], on: date | None = None) -> int:
        b = parse(c["birth_date"])
        d = on or self.clock()
        return d.year - b.year - ((d.month, d.day) < (b.month, b.day))

    def profile(self, cid: int) -> dict[str, Any]:
        c = self._customer(cid)
        trips = self.db.value("SELECT COUNT(*) FROM bookings WHERE customer_id = ? AND status = 'returned'", [cid])
        spent = self.db.value("SELECT COALESCE(SUM(total),0) FROM bookings WHERE customer_id = ? AND status = 'returned'", [cid])
        pts = c["points"]
        nxt = 500 if pts < 500 else 1500 if pts < 1500 else None
        c.update({"trips": trips, "spent": money(spent), "age": self._age(c), "next_tier_at": nxt, "tier_discount": tier_discount(pts),
                  "unread": self.db.value("SELECT COUNT(*) FROM messages WHERE customer_id = ? AND sender = 'desk' AND seen = 0", [cid])})
        return c

    def _season(self, d: date) -> float:
        row = self.db.row("SELECT MAX(multiplier) AS m FROM seasons WHERE start_date <= ? AND end_date >= ?", [iso(d), iso(d)])
        return float(row["m"]) if row and row["m"] else 1.0

    def day_price(self, car: dict[str, Any], d: date) -> float:
        p = car["daily_price"] * self._season(d)
        if d.weekday() in WEEKEND:
            p *= 1.10
        return money(p)

    def _in_workshop(self, car_id: int, start: str, end: str) -> bool:
        n = self.db.value("SELECT COUNT(*) FROM maintenance WHERE car_id = ? AND status != 'done' AND start_date < ? AND end_date >= ?", [car_id, end, start])
        return bool(n)

    def _range(self, start: str, end: str) -> tuple[date, date, int]:
        s, e = parse(start), parse(end)
        if e <= s:
            raise ValidationError("Return date must be after the pick-up date")
        n = (e - s).days
        if n < 1 or n > 30:
            raise ValidationError("A rental lasts 1 to 30 days")
        return s, e, n

    def _times(self, start_time: str, end_time: str) -> tuple[str, str]:
        """The times of day of a rental, as HH:MM."""
        out = []
        for value in (start_time, end_time):
            v = (value or "").strip() or "09:00"
            try:
                datetime.strptime(v, "%H:%M")
            except ValueError:
                raise ValidationError("Pick-up and return times look like 09:30") from None
            out.append(v)
        return out[0], out[1]

    def _conflict(self, car_id: int, start: str, end: str, ignore: int | None = None,
                  start_time: str = "09:00", end_time: str = "09:00") -> dict[str, Any] | None:
        """R1 at the hour: the booking that has the car, if one does."""
        a = start + " " + start_time
        b = end + " " + end_time
        return self.db.row("SELECT bk.*, c.name AS customer_name FROM bookings bk JOIN customers c ON c.id = bk.customer_id "
                           "WHERE bk.car_id = ? AND bk.status IN ('booked','active') "
                           "AND (bk.start_date || ' ' || bk.start_time) < ? AND (bk.end_date || ' ' || bk.end_time) > ? AND bk.id != ? "
                           "ORDER BY bk.start_date, bk.start_time LIMIT 1",
                           [car_id, b, a, ignore or 0])

    def _conflict_message(self, b: dict[str, Any]) -> str:
        def short(d: str) -> str:
            x = parse(d)
            return f"{x.day} {x.strftime('%b')}"
        return (f"Dates overlap booking {b['code']} ({b['customer_name']}, "
                f"{short(b['start_date'])} to {short(b['end_date'])})")

    def quote(self, car_id: int, start: str, end: str, promo: str = "", customer_id: int | None = None, extras: list[dict[str, Any]] | None = None,
              insurance_id: int | None = None, delivery: bool = False, pickup_branch: int | None = None, return_branch: int | None = None,
              start_time: str = "09:00", end_time: str = "09:00", renter: dict[str, Any] | None = None) -> dict[str, Any]:
        car = self._car(car_id)
        s, e, n = self._range(start, end)
        st, et = self._times(start_time, end_time)
        plan = self.db.row("SELECT * FROM insurance_plans WHERE id = ?", [insurance_id]) if insurance_id else self.db.row("SELECT * FROM insurance_plans ORDER BY per_day LIMIT 1")
        if not plan:
            raise ValidationError("Choose a protection plan")
        base = money(sum(self.day_price(car, s + timedelta(days=i)) for i in range(n)))
        lines: list[dict[str, Any]] = [{"label": "Daily price x days", "amount": base, "days": n}]
        disc = 0.0
        pct_long = 0.20 if n >= 28 else 0.10 if n >= 7 else 0.0
        if pct_long:
            d1 = money(base * pct_long)
            disc += d1
            lines.append({"label": "Long rental discount", "amount": -d1, "pct": pct_long})
        cust = self.ensure_customer(customer_id, renter) if customer_id else None
        if cust:
            loy = tier_discount(cust["points"])
            if loy:
                d2 = money((base - disc) * loy)
                disc += d2
                lines.append({"label": "Loyalty discount", "amount": -d2, "pct": loy})
        promo = (promo or "").strip().upper()
        promo_row = None
        if promo:
            promo_row = self.db.row("SELECT * FROM promos WHERE code = ?", [promo])
            if not promo_row:
                raise ValidationError("This promo code does not exist")
            if not (promo_row["start_date"] <= iso(s) <= promo_row["end_date"]):
                raise ValidationError("This promo code is not valid for these dates")
            if n < promo_row["min_days"]:
                raise ValidationError("This promo code needs a longer rental")
            if promo_row["uses_left"] <= 0:
                raise ValidationError("This promo code has no uses left")
            d3 = money((base - disc) * promo_row["percent"] / 100)
            disc += d3
            lines.append({"label": "Promo " + promo, "amount": -d3, "pct": promo_row["percent"] / 100})
        ins = money(plan["per_day"] * n)
        lines.append({"label": plan["name"] + " protection", "amount": ins})
        ex_total = 0.0
        ex_rows: list[dict[str, Any]] = []
        for item in extras or []:
            row = self.db.row("SELECT * FROM extras WHERE id = ? AND active = 1", [int(item.get("id", 0))])
            if not row:
                raise ValidationError("Extra not found")
            qty = max(1, min(int(item.get("quantity", 1) or 1), 5))
            amt = money(row["price"] * qty * (n if row["per"] == "day" else 1))
            ex_total += amt
            ex_rows.append({"extra_id": row["id"], "name": row["name"], "quantity": qty, "amount": amt})
            lines.append({"label": row["name"], "amount": amt})
        deliv = 0.0
        if delivery:
            if not car["delivery"]:
                raise ValidationError("This car cannot be delivered")
            deliv += DELIVERY_FEE
        pb = pickup_branch or car["branch_id"]
        rb = return_branch or pb
        if rb != pb:
            deliv += ONE_WAY_FEE
        if deliv:
            lines.append({"label": "Delivery and one-way fees", "amount": money(deliv)})
        young = 0.0
        if cust and self._age(cust, s) < 25:
            young = money(YOUNG_FEE * n)
            lines.append({"label": "Young driver fee", "amount": young})
        taxable = base - disc + ins + ex_total + deliv + young
        tax = money(taxable * TAX)
        lines.append({"label": "Taxes (14%)", "amount": tax})
        total = money(taxable + tax)
        free = self._conflict(car_id, iso(s), iso(e), None, st, et) is None and not self._in_workshop(car_id, iso(s), iso(e)) and car["status"] == "active"
        return {"car_id": car_id, "days": n, "start": iso(s), "end": iso(e), "start_time": st, "end_time": et, "base": base, "discount": money(disc), "insurance": ins, "extras": money(ex_total),
                "extra_rows": ex_rows, "delivery_fee": money(deliv), "young_fee": young, "tax": tax, "total": total, "deposit": money(total * DEPOSIT_RATE),
                "per_day": money(total / n), "lines": lines, "plan_id": plan["id"], "promo": promo if promo_row else "",
                "pickup_branch": pb, "return_branch": rb, "available": free}

    def _check_renter(self, c: dict[str, Any], start: date, end: date) -> None:
        if c["blocked"]:
            raise ValidationError("This renter account is blocked")
        if not c["verified"]:
            raise ValidationError("The driving licence is not verified yet")
        if self._age(c, start) < 21:
            raise ValidationError("Renters must be at least 21 years old")
        if c["license_expiry"] < iso(end):
            raise ValidationError("The driving licence must be valid until the return date")

    def book(self, car_id: int, customer_id: int, start: str, end: str, promo: str = "", extras: list[dict[str, Any]] | None = None,
             insurance_id: int | None = None, delivery: bool = False, pickup_branch: int | None = None, return_branch: int | None = None,
             method: str = "card", channel: str = "web", note: str = "", start_time: str = "09:00", end_time: str = "09:00",
             renter: dict[str, Any] | None = None) -> dict[str, Any]:
        car = self._car(car_id)
        s, e, n = self._range(start, end)
        st, et = self._times(start_time, end_time)
        if s < self.clock():
            raise ValidationError("Pick-up cannot be in the past")
        cust = self.ensure_customer(customer_id, renter)
        customer_id = cust["id"]
        self._check_renter(cust, s, e)
        if car["status"] != "active":
            raise ValidationError("This car is not available for rent")
        clash = self._conflict(car_id, iso(s), iso(e), None, st, et)
        if clash:
            raise ValidationError(self._conflict_message(clash))
        if self._in_workshop(car_id, iso(s), iso(e)):
            raise ValidationError("This car is in the workshop on these dates")
        q = self.quote(car_id, iso(s), iso(e), promo, customer_id, extras, insurance_id, delivery, pickup_branch, return_branch, st, et)
        code = f"DRV-{48000 + self.db.value('SELECT COALESCE(MAX(id),0)+1 FROM bookings -- global', default=1)}"
        bid = self.db.insert("bookings", {
            "code": code, "car_id": car_id, "customer_id": customer_id, "pickup_branch": q["pickup_branch"], "return_branch": q["return_branch"],
            "start_date": iso(s), "end_date": iso(e), "start_time": st, "end_time": et, "status": "booked", "insurance_id": q["plan_id"], "promo_code": q["promo"] or None,
            "delivery": 1 if delivery else 0, "days": n, "base_total": q["base"], "discount": q["discount"], "extras_total": q["extras"],
            "insurance_total": q["insurance"], "delivery_fee": q["delivery_fee"], "young_fee": q["young_fee"], "tax": q["tax"], "total": q["total"],
            "deposit": q["deposit"], "channel": channel, "note": note.strip(), "created_at": self._now()})
        for ex in q["extra_rows"]:
            self.db.insert("booking_extras", {"booking_id": bid, "extra_id": ex["extra_id"], "quantity": ex["quantity"], "amount": ex["amount"]})
        if q["promo"]:
            self.db.run("UPDATE promos SET uses_left = uses_left - 1 WHERE code = ?", [q["promo"]])
        self.db.insert("payments", {"booking_id": bid, "amount": q["deposit"], "kind": "deposit", "method": method if method in PAY_METHODS else "card", "created_at": self._now()})
        self.db.insert("messages", {"customer_id": customer_id, "booking_id": bid, "sender": "desk", "created_at": self._now(), "seen": 0,
                                    "body": f"Your booking {code} for the {car['make']} {car['model']} is confirmed. Pick-up on {iso(s)}. Bring your driving licence."})
        return self.booking(bid)

    def booking(self, bid: int) -> dict[str, Any]:
        b = self._booking(bid)
        car = self._car(b["car_id"])
        cust = self._customer(b["customer_id"])
        b["car"] = {k: car[k] for k in ("id", "make", "model", "year", "body", "plate", "color_hex", "scene", "mileage", "seats", "transmission", "fuel", "daily_price")}
        b["customer"] = {k: cust[k] for k in ("id", "name", "email", "phone", "license_no", "license_expiry", "tier", "points")}
        b["plan"] = self.db.row("SELECT * FROM insurance_plans WHERE id = ?", [b["insurance_id"]])
        b["extras"] = self.db.rows("SELECT be.*, e.name FROM booking_extras be JOIN extras e ON e.id = be.extra_id WHERE be.booking_id = ?", [bid])
        b["payments"] = self.db.rows("SELECT * FROM payments WHERE booking_id = ? ORDER BY id", [bid])
        b["inspections"] = self.db.rows("SELECT * FROM inspections WHERE booking_id = ? ORDER BY id", [bid])
        b["damages"] = self.db.rows("SELECT * FROM damages WHERE booking_id = ? ORDER BY id", [bid])
        b["pickup"] = self.db.row("SELECT name, city FROM branches WHERE id = ?", [b["pickup_branch"]])
        b["dropoff"] = self.db.row("SELECT name, city FROM branches WHERE id = ?", [b["return_branch"]])
        b["review"] = self.db.row("SELECT * FROM reviews WHERE booking_id = ?", [bid])
        b["paid"] = self._paid(bid)
        b["balance"] = money(b["total"] - b["paid"])
        t = self.today()
        b["overdue"] = b["status"] == "active" and b["end_date"] < t
        b["can_pickup"] = b["status"] == "booked" and b["start_date"] <= t <= b["end_date"]
        b["can_cancel"] = b["status"] == "booked"
        b["free_cancel"] = b["status"] == "booked" and (parse(b["start_date"]) - self.clock()).days >= 2
        return b

    def contract(self, bid: int) -> dict[str, Any]:
        """What a rental contract shows: who rents, which car, when, what it costs and the deposit."""
        b = self.booking(bid)
        if b["status"] == "cancelled":
            raise ValidationError("A cancelled booking has no contract")
        return {"code": b["code"], "issued": self.today(), "status": b["status"],
                "customer": {"name": b["customer"]["name"], "email": b["customer"]["email"], "phone": b["customer"]["phone"],
                             "licence": b["customer"]["license_no"], "licence_expiry": b["customer"]["license_expiry"]},
                "car": {"title": b["car"]["make"] + " " + b["car"]["model"] + " " + str(b["car"]["year"]), "plate": b["car"]["plate"],
                        "body": b["car"]["body"], "seats": b["car"]["seats"], "transmission": b["car"]["transmission"]},
                "start_date": b["start_date"], "end_date": b["end_date"], "start_time": b["start_time"], "end_time": b["end_time"],
                "days": b["days"], "pickup": b["pickup"]["name"], "dropoff": b["dropoff"]["name"], "plan": b["plan"]["name"],
                "total": b["total"], "deposit": b["deposit"], "paid": b["paid"], "balance": b["balance"],
                "lines": [{"label": "Base", "amount": b["base_total"]}, {"label": "Discount", "amount": -b["discount"]},
                          {"label": "Extras", "amount": b["extras_total"]}, {"label": "Protection", "amount": b["insurance_total"]},
                          {"label": "Delivery", "amount": b["delivery_fee"]}, {"label": "Young driver", "amount": b["young_fee"]},
                          {"label": "Tax", "amount": b["tax"]}]}

    def cancel(self, bid: int) -> dict[str, Any]:
        b = self._booking(bid)
        if b["status"] != "booked":
            raise ValidationError("Only upcoming bookings can be cancelled")
        paid = self._paid(bid)
        free = (parse(b["start_date"]) - self.clock()).days >= 2
        fee = 0.0 if free else money(b["total"] / b["days"])
        refund = money(max(0.0, paid - fee))
        if refund:
            self.db.insert("payments", {"booking_id": bid, "amount": refund, "kind": "refund", "method": "card", "created_at": self._now()})
        self.db.update("bookings", bid, {"status": "cancelled", "note": (b["note"] + " Cancelled" + ("" if free else " with a one-day fee")).strip()})
        if b["promo_code"]:
            self.db.run("UPDATE promos SET uses_left = uses_left + 1 WHERE code = ?", [b["promo_code"]])
        self.db.insert("messages", {"customer_id": b["customer_id"], "booking_id": bid, "sender": "desk", "created_at": self._now(), "seen": 0,
                                    "body": f"Booking {b['code']} was cancelled. Refund: {refund:.2f}."})
        out = self.booking(bid)
        out["refund"] = refund
        out["fee"] = fee
        return out

    def extend(self, bid: int, new_end: str) -> dict[str, Any]:
        b = self._booking(bid)
        if b["status"] not in LIVE:
            raise ValidationError("Only live bookings can be extended")
        e = parse(new_end)
        if e <= parse(b["end_date"]):
            raise ValidationError("The new return date must be later")
        if (e - parse(b["start_date"])).days > 30:
            raise ValidationError("A rental lasts 1 to 30 days")
        clash = self._conflict(b["car_id"], b["end_date"], iso(e), ignore=bid, start_time=b["end_time"], end_time=b["end_time"])
        if clash:
            raise ValidationError(self._conflict_message(clash))
        if self._in_workshop(b["car_id"], b["end_date"], iso(e)):
            raise ValidationError("This car is in the workshop on these dates")
        car = self._car(b["car_id"])
        plan = self.db.row("SELECT per_day FROM insurance_plans WHERE id = ?", [b["insurance_id"]]) or {"per_day": 0}
        more = (e - parse(b["end_date"])).days
        add_base = money(sum(self.day_price(car, parse(b["end_date"]) + timedelta(days=i)) for i in range(more)))
        add_ins = money(plan["per_day"] * more)
        add_tax = money((add_base + add_ins) * TAX)
        self.db.update("bookings", bid, {"end_date": iso(e), "days": b["days"] + more, "base_total": money(b["base_total"] + add_base),
                                         "insurance_total": money(b["insurance_total"] + add_ins), "tax": money(b["tax"] + add_tax),
                                         "total": money(b["total"] + add_base + add_ins + add_tax)})
        return self.booking(bid)

    def pay(self, bid: int, amount: Any, method: str = "cash") -> dict[str, Any]:
        b = self._booking(bid)
        amt = money(number(amount))
        if amt <= 0:
            raise ValidationError("Enter a valid amount")
        if b["status"] == "cancelled":
            raise ValidationError("This booking was cancelled")
        if amt > money(b["total"] - self._paid(bid)) + 0.001:
            raise ValidationError("Payments cannot be more than the total")
        self.db.insert("payments", {"booking_id": bid, "amount": amt, "kind": "payment", "method": method if method in PAY_METHODS else "cash", "created_at": self._now()})
        return self.booking(bid)

    def pickup(self, bid: int, fuel_eighths: Any = 8, mileage: Any = None, clean: bool = True, note: str = "") -> dict[str, Any]:
        b = self._booking(bid)
        car = self._car(b["car_id"])
        cust = self._customer(b["customer_id"])
        if b["status"] != "booked":
            raise ValidationError("Only upcoming bookings can be picked up")
        t = self.today()
        if t < b["start_date"]:
            raise ValidationError("The car cannot be picked up before the start date")
        if t > b["end_date"]:
            raise ValidationError("This booking has already ended")
        self._check_renter(cust, self.clock(), parse(b["end_date"]))
        if car["status"] != "active" or self._in_workshop(car["id"], t, b["end_date"]):
            raise ValidationError("This car is in the workshop")
        if self.db.value("SELECT COUNT(*) FROM bookings WHERE car_id = ? AND status = 'active' -- global", [car["id"]]):
            raise ValidationError("The car is still out with another renter")
        if self.db.value("SELECT COALESCE(SUM(amount),0) FROM payments WHERE booking_id = ? AND kind = 'deposit'", [bid]) < b["deposit"] - 0.001:
            raise ValidationError("The deposit must be paid before pick-up")
        km = int(number(mileage, "Enter the odometer reading")) if mileage not in (None, "") else car["mileage"]
        if km < car["mileage"]:
            raise ValidationError("The odometer cannot go backwards")
        fuel = max(0, min(8, int(number(fuel_eighths, "Enter the fuel level"))))
        self.db.insert("inspections", {"booking_id": bid, "phase": "pickup", "fuel_eighths": fuel, "mileage": km, "clean": 1 if clean else 0, "note": note.strip(), "done_at": self._now()})
        self.db.update("bookings", bid, {"status": "active"})
        self.db.update("cars", car["id"], {"mileage": km})
        return self.booking(bid)

    def return_car(self, bid: int, fuel_eighths: Any, mileage: Any, clean: bool = True, note: str = "", damage: dict[str, Any] | None = None,
                   method: str = "cash") -> dict[str, Any]:
        b = self._booking(bid)
        car = self._car(b["car_id"])
        if b["status"] != "active":
            raise ValidationError("Only cars that are out can be returned")
        pick = self.db.row("SELECT * FROM inspections WHERE booking_id = ? AND phase = 'pickup' ORDER BY id DESC LIMIT 1", [bid])
        if not pick:
            raise ValidationError("No pick-up inspection found")
        km_in = int(number(mileage, "Enter the odometer reading"))
        if km_in < pick["mileage"]:
            raise ValidationError("The odometer cannot go backwards")
        fuel = max(0, min(8, int(number(fuel_eighths, "Enter the fuel level"))))
        today = self.clock()
        late_days = max(0, (today - parse(b["end_date"])).days)
        late_fee = money(late_days * car["daily_price"] * LATE_FACTOR)
        over = max(0, (km_in - pick["mileage"]) - KM_PER_DAY * b["days"])
        km_fee = money(over * KM_PRICE)
        fuel_fee = money(max(0, pick["fuel_eighths"] - fuel) * FUEL_EIGHTH)
        dmg_fee = 0.0
        if damage and (damage.get("description") or "").strip():
            sev = damage.get("severity", "minor")
            if sev not in ("minor", "medium", "major"):
                raise ValidationError("Choose how bad the damage is")
            cost = money(number(damage.get("cost") or 0))
            if cost < 0:
                raise ValidationError("Enter a valid amount")
            plan = self.db.row("SELECT deductible FROM insurance_plans WHERE id = ?", [b["insurance_id"]]) or {"deductible": 0}
            dmg_fee = money(min(cost, plan["deductible"]))
            self.db.insert("damages", {"car_id": car["id"], "booking_id": bid, "severity": sev, "description": damage["description"].strip(), "cost": cost,
                                       "status": "charged" if dmg_fee else "open", "reported_on": self.today()})
            if sev == "major":
                self.db.update("cars", car["id"], {"status": "maintenance"})
                self.db.insert("maintenance", {"car_id": car["id"], "kind": "Damage repair", "status": "in_shop", "start_date": self.today(),
                                               "end_date": iso(today + timedelta(days=7)), "cost": cost, "mileage": km_in, "note": damage["description"].strip()})
        fees = money(late_fee + km_fee + fuel_fee + dmg_fee)
        self.db.insert("inspections", {"booking_id": bid, "phase": "return", "fuel_eighths": fuel, "mileage": km_in, "clean": 1 if clean else 0, "note": note.strip(), "done_at": self._now()})
        total = money(b["total"] + fees)
        self.db.update("bookings", bid, {"status": "returned", "late_fee": late_fee, "km_fee": km_fee, "fuel_fee": fuel_fee, "damage_fee": dmg_fee,
                                         "total": total, "returned_at": self._now()})
        due = money(total - self._paid(bid))
        if due > 0:
            self.db.insert("payments", {"booking_id": bid, "amount": due, "kind": "payment", "method": method if method in PAY_METHODS else "cash", "created_at": self._now()})
        self.db.run("UPDATE customers SET points = points + ? WHERE id = ?", [int(total), b["customer_id"]])
        self.db.update("cars", car["id"], {"mileage": km_in, "branch_id": b["return_branch"]})
        if km_in - car["last_service_km"] >= SERVICE_EVERY and not self.db.value("SELECT COUNT(*) FROM maintenance WHERE car_id = ? AND status != 'done' AND kind = 'Regular service'", [car["id"]]):
            self.db.insert("maintenance", {"car_id": car["id"], "kind": "Regular service", "status": "scheduled", "start_date": iso(today + timedelta(days=2)),
                                           "end_date": iso(today + timedelta(days=3)), "cost": 0, "mileage": km_in, "note": "Booked automatically after 10000 km"})
        if not clean:
            self.db.insert("maintenance", {"car_id": car["id"], "kind": "Deep clean", "status": "scheduled", "start_date": self.today(), "end_date": self.today(),
                                           "cost": 0, "mileage": km_in, "note": "Returned dirty"})
        out = self.booking(bid)
        out["fees"] = {"late": late_fee, "km": km_fee, "fuel": fuel_fee, "damage": dmg_fee, "late_days": late_days, "extra_km": over}
        return out

    def mark_no_show(self, bid: int) -> dict[str, Any]:
        b = self._booking(bid)
        if b["status"] != "booked":
            raise ValidationError("Only upcoming bookings can be marked as no-show")
        if b["start_date"] >= self.today():
            raise ValidationError("The pick-up day has not passed yet")
        self.db.update("bookings", bid, {"status": "no_show"})
        return self.booking(bid)

    def change_car(self, bid: int, car_id: int) -> dict[str, Any]:
        b = self._booking(bid)
        if b["status"] != "booked":
            raise ValidationError("Only upcoming bookings can change car")
        car = self._car(car_id)
        if car["status"] != "active":
            raise ValidationError("This car is not available for rent")
        clash = self._conflict(car_id, b["start_date"], b["end_date"], ignore=bid, start_time=b["start_time"], end_time=b["end_time"])
        if clash:
            raise ValidationError(self._conflict_message(clash))
        if self._in_workshop(car_id, b["start_date"], b["end_date"]):
            raise ValidationError("This car is in the workshop on these dates")
        self.db.update("bookings", bid, {"car_id": car_id, "pickup_branch": car["branch_id"]})
        return self.booking(bid)

    def add_review(self, bid: int, rating: Any, comment: str = "") -> dict[str, Any]:
        b = self._booking(bid)
        if b["status"] != "returned":
            raise ValidationError("Only a finished rental can be reviewed")
        if self.db.row("SELECT id FROM reviews WHERE booking_id = ?", [bid]):
            raise ValidationError("This rental already has a review")
        r = int(number(rating, "Choose a rating from 1 to 5"))
        if not 1 <= r <= 5:
            raise ValidationError("Choose a rating from 1 to 5")
        self.db.insert("reviews", {"booking_id": bid, "car_id": b["car_id"], "customer_id": b["customer_id"], "rating": r,
                                   "comment": (comment or "").strip()[:500], "created_on": self.today()})
        return self.booking(bid)

    def toggle_favorite(self, cid: int, car_id: int) -> dict[str, Any]:
        self._customer(cid)
        self._car(car_id)
        if self.db.row("SELECT 1 AS x FROM favorites WHERE customer_id = ? AND car_id = ?", [cid, car_id]):
            self.db.run("DELETE FROM favorites WHERE customer_id = ? AND car_id = ?", [cid, car_id])
            return {"saved": False}
        self.db.run("INSERT INTO favorites (customer_id, car_id) VALUES (?, ?)", [cid, car_id])
        return {"saved": True}

    def saved(self, cid: int) -> list[dict[str, Any]]:
        self._customer(cid)
        return self.explore(cid, saved_only=True)

    def inbox(self, cid: int) -> list[dict[str, Any]]:
        self._customer(cid)
        rows = self.db.rows("SELECT m.*, b.code FROM messages m LEFT JOIN bookings b ON b.id = m.booking_id WHERE m.customer_id = ? ORDER BY m.id", [cid])
        self.db.run("UPDATE messages SET seen = 1 WHERE customer_id = ? AND sender = 'desk'", [cid])
        return rows

    def send_message(self, cid: int, body: str, sender: str = "renter", booking_id: int | None = None) -> dict[str, Any]:
        self._customer(cid)
        body = (body or "").strip()
        if not body:
            raise ValidationError("Write a message first")
        if len(body) > 600:
            raise ValidationError("Messages can have up to 600 characters")
        self.db.insert("messages", {"customer_id": cid, "booking_id": booking_id, "sender": "desk" if sender == "desk" else "renter", "body": body,
                                    "created_at": self._now(), "seen": 0 if sender == "desk" else 1})
        return {"ok": True}

    def trips(self, cid: int) -> dict[str, Any]:
        self._customer(cid)
        ids = self.db.rows("SELECT id FROM bookings WHERE customer_id = ? ORDER BY start_date DESC", [cid])
        items = [self.booking(r["id"]) for r in ids]
        return {"upcoming": [b for b in items if b["status"] in LIVE], "past": [b for b in items if b["status"] not in LIVE]}

    def branches(self) -> list[dict[str, Any]]:
        return self.db.rows("SELECT b.*, (SELECT COUNT(*) FROM cars c WHERE c.branch_id = b.id AND c.status = 'active') AS cars FROM branches b ORDER BY b.id")

    def _rating(self, car_id: int) -> dict[str, Any]:
        r = self.db.row("SELECT ROUND(AVG(rating),1) AS avg, COUNT(*) AS n FROM reviews WHERE car_id = ?", [car_id]) or {}
        return {"rating": r.get("avg") or 0, "reviews": r.get("n") or 0}

    def _features(self, car_id: int) -> list[dict[str, Any]]:
        return self.db.rows("SELECT f.name, f.icon FROM car_features cf JOIN features f ON f.id = cf.feature_id WHERE cf.car_id = ? ORDER BY f.id", [car_id])

    def explore(self, cid: int | None = None, start: str = "", end: str = "", body: str = "", transmission: str = "", fuel: str = "", seats: int = 0,
                max_price: float = 0.0, text: str = "", sort: str = "recommended", branch: int = 0, instant: bool = False, saved_only: bool = False,
                start_time: str = "09:00", end_time: str = "09:00") -> list[dict[str, Any]]:
        sql = "SELECT c.*, b.name AS branch_name, b.city AS city, b.map_x AS map_x, b.map_y AS map_y FROM cars c JOIN branches b ON b.id = c.branch_id WHERE c.status = 'active'"
        args: list[Any] = []
        for col, val in (("c.body", body), ("c.transmission", transmission), ("c.fuel", fuel)):
            if val:
                sql += f" AND {col} = ?"
                args.append(val)
        if seats:
            sql += " AND c.seats >= ?"
            args.append(seats)
        if branch:
            sql += " AND c.branch_id = ?"
            args.append(branch)
        if instant:
            sql += " AND c.instant = 1"
        if text.strip():
            sql += " AND (lower(c.make || ' ' || c.model || ' ' || c.body || ' ' || b.city) LIKE ?)"
            args.append("%" + text.strip().lower() + "%")
        rows = self.db.rows(sql, args)
        favs = {r["car_id"] for r in self.db.rows("SELECT car_id FROM favorites WHERE customer_id = ?", [cid])} if cid else set()
        dated = bool(start and end)
        n = 1
        s = None
        if dated:
            s, _e, n = self._range(start, end)
            st, et = self._times(start_time, end_time)
        out: list[dict[str, Any]] = []
        for car in rows:
            if saved_only and car["id"] not in favs:
                continue
            if dated and (self._conflict(car["id"], start, end, None, st, et) is not None or self._in_workshop(car["id"], start, end)):
                continue
            price = car["daily_price"]
            if s is not None:
                price = money(sum(self.day_price(car, s + timedelta(days=i)) for i in range(n)) / n)
            if max_price and price > max_price:
                continue
            car.update(self._rating(car["id"]))
            car["price"] = price
            car["total"] = money(price * n) if dated else None
            car["saved"] = car["id"] in favs
            car["trips"] = self.db.value("SELECT COUNT(*) FROM bookings WHERE car_id = ? AND status = 'returned' -- global", [car["id"]])
            car["features"] = [f["name"] for f in self._features(car["id"])][:4]
            car["great_deal"] = price < car["daily_price"] * 0.98 or (car["rating"] >= 4.8 and car["trips"] >= 4)
            out.append(car)
        keys: dict[str, Callable[[dict[str, Any]], Any]] = {
            "price_low": lambda c: c["price"], "price_high": lambda c: -c["price"], "rating": lambda c: (-c["rating"], -c["reviews"]),
            "newest": lambda c: -c["year"], "trips": lambda c: -c["trips"]}
        out.sort(key=keys.get(sort, lambda c: (-(c["rating"] * 10 + c["trips"] * 0.3), c["price"])))
        return out

    def car_detail(self, car_id: int, cid: int | None = None, start: str = "", end: str = "") -> dict[str, Any]:
        car = self._car(car_id)
        car.update(self._rating(car_id))
        car["branch"] = self.db.row("SELECT * FROM branches WHERE id = ?", [car["branch_id"]]) or {}
        car["features"] = self._features(car_id)
        car["reviews_list"] = self.db.rows("SELECT r.rating, r.comment, r.created_on, cu.name FROM reviews r JOIN customers cu ON cu.id = r.customer_id WHERE r.car_id = ? ORDER BY r.id DESC LIMIT 8", [car_id])
        car["saved"] = bool(cid and self.db.row("SELECT 1 AS x FROM favorites WHERE customer_id = ? AND car_id = ?", [cid, car_id]))
        car["trips"] = self.db.value("SELECT COUNT(*) FROM bookings WHERE car_id = ? AND status = 'returned' -- global", [car_id])
        car["plans"] = self.db.rows("SELECT * FROM insurance_plans ORDER BY per_day")
        car["extras_list"] = self.db.rows("SELECT * FROM extras WHERE active = 1 ORDER BY id")
        car["branches"] = self.db.rows("SELECT id, name, city FROM branches ORDER BY id")
        similar = [c for c in self.explore(cid, body=car["body"]) if c["id"] != car_id][:4]
        car["similar"] = [{k: c[k] for k in ("id", "make", "model", "year", "body", "color_hex", "scene", "price", "rating")} for c in similar]
        if start and end:
            try:
                car["quote"] = self.quote(car_id, start, end, customer_id=cid)
            except ValidationError as exc:
                car["quote_error"] = str(exc)
        return car

    def calendar_prices(self, car_id: int, month: str) -> dict[str, Any]:
        car = self._car(car_id)
        y, m = int(month[:4]), int(month[5:7])
        d = date(y, m, 1)
        out: dict[str, Any] = {}
        busy = self.db.rows("SELECT start_date, end_date FROM bookings WHERE car_id = ? AND status IN ('booked','active') -- global", [car_id])
        work = self.db.rows("SELECT start_date, end_date FROM maintenance WHERE car_id = ? AND status != 'done'", [car_id])
        while d.month == m:
            k = iso(d)
            taken = any(b["start_date"] <= k < b["end_date"] for b in busy) or any(w["start_date"] <= k <= w["end_date"] for w in work)
            out[k] = {"price": self.day_price(car, d), "busy": taken or k < self.today()}
            d += timedelta(days=1)
        return out

    def desk_book(self, p: dict[str, Any]) -> dict[str, Any]:
        cid = p.get("customer_id")
        if not cid:
            raise ValidationError("Choose a renter")
        if not p.get("car_id"):
            raise ValidationError("Choose a car")
        return self.book(int(p["car_id"]), int(cid), p["start"], p["end"], p.get("promo", ""), p.get("extras", []), p.get("insurance_id"),
                         bool(p.get("delivery")), p.get("pickup_branch"), p.get("return_branch"), p.get("method", "cash"), "desk", p.get("note", ""),
                         p.get("start_time", "09:00"), p.get("end_time", "09:00"))

    def bookings(self, status: str = "", text: str = "") -> list[dict[str, Any]]:
        sql = ("SELECT b.id, b.code, b.status, b.start_date, b.end_date, b.days, b.total, b.deposit, b.channel, c.make, c.model, c.plate, cu.name AS renter, "
               "(SELECT COALESCE(SUM(CASE WHEN p.kind='refund' THEN -p.amount ELSE p.amount END),0) FROM payments p WHERE p.booking_id = b.id) AS paid "
               "FROM bookings b JOIN cars c ON c.id = b.car_id JOIN customers cu ON cu.id = b.customer_id WHERE 1=1")
        args: list[Any] = []
        if status == "today_out":
            sql += " AND b.status = 'booked' AND b.start_date = ?"
            args.append(self.today())
        elif status == "today_in":
            sql += " AND b.status = 'active' AND b.end_date <= ?"
            args.append(self.today())
        elif status:
            sql += " AND b.status = ?"
            args.append(status)
        if text.strip():
            sql += " AND lower(b.code || ' ' || cu.name || ' ' || c.make || ' ' || c.model || ' ' || c.plate) LIKE ?"
            args.append("%" + text.strip().lower() + "%")
        rows = self.db.rows(sql + " ORDER BY b.start_date DESC, b.id DESC LIMIT 400", args)
        t = self.today()
        for r in rows:
            r["balance"] = money(r["total"] - r["paid"])
            r["overdue"] = r["status"] == "active" and r["end_date"] < t
        return rows

    def overview(self) -> dict[str, Any]:
        t = self.today()
        td = self.clock()
        cars = self.db.value("SELECT COUNT(*) FROM cars WHERE status != 'retired'")
        out_now = self.db.value("SELECT COUNT(*) FROM bookings WHERE status = 'active' -- global")
        workshop = self.db.value("SELECT COUNT(*) FROM cars WHERE status = 'maintenance'")
        cols = "cu.name AS renter, c.make, c.model, c.plate, c.color_hex, c.body"
        pick = self.db.rows(f"SELECT b.id, b.code, b.start_date, {cols} FROM bookings b JOIN customers cu ON cu.id = b.customer_id JOIN cars c ON c.id = b.car_id WHERE b.status = 'booked' AND b.start_date <= ? AND b.end_date >= ? ORDER BY b.start_date", [t, t])
        back = self.db.rows(f"SELECT b.id, b.code, b.end_date, {cols} FROM bookings b JOIN customers cu ON cu.id = b.customer_id JOIN cars c ON c.id = b.car_id WHERE b.status = 'active' AND b.end_date <= ? ORDER BY b.end_date", [t])
        for r in back:
            r["late_days"] = max(0, (td - parse(r["end_date"])).days)
        net = "COALESCE(SUM(CASE WHEN kind='refund' THEN -amount ELSE amount END),0)"
        series = []
        for i in range(13, -1, -1):
            d = iso(td - timedelta(days=i))
            series.append({"label": d[5:], "value": money(self.db.value(f"SELECT {net} FROM payments WHERE substr(created_at,1,10) = ?", [d]))})
        by_body = self.db.rows("SELECT c.body AS label, COUNT(*) AS value FROM cars c WHERE c.status != 'retired' GROUP BY c.body ORDER BY value DESC")
        owed = money(self.db.value("SELECT COALESCE(SUM(b.total - COALESCE((SELECT SUM(CASE WHEN p.kind='refund' THEN -p.amount ELSE p.amount END) FROM payments p WHERE p.booking_id = b.id),0)),0) FROM bookings b WHERE b.status IN ('active','returned') -- global"))
        due_service = self.db.rows("SELECT id, make, model, plate, mileage, last_service_km FROM cars WHERE status = 'active' AND mileage - last_service_km >= ?", [SERVICE_EVERY - 1500])
        expiring = self.db.rows("SELECT id, name, license_expiry FROM customers WHERE license_expiry BETWEEN ? AND ? ORDER BY license_expiry", [t, iso(td + timedelta(days=60))])
        return {"today": t, "fleet": cars, "out": out_now, "workshop": workshop, "available": max(0, cars - out_now - workshop),
                "utilization": round(out_now / cars * 100) if cars else 0, "pickups": pick, "returns": back, "revenue_series": series,
                "month_revenue": money(self.db.value(f"SELECT {net} FROM payments WHERE substr(created_at,1,7) = ?", [t[:7]])), "owed": owed,
                "fleet_by_body": by_body, "due_service": due_service, "licences_expiring": expiring,
                "upcoming": self.db.value("SELECT COUNT(*) FROM bookings WHERE status = 'booked'"),
                "open_damages": self.db.value("SELECT COUNT(*) FROM damages WHERE status = 'open'"),
                "unread": self.db.value("SELECT COUNT(*) FROM messages WHERE sender = 'renter' AND seen = 0")}

    def grid(self, start: str = "", days: int = 21) -> dict[str, Any]:
        s = parse(start) if start else self.clock() - timedelta(days=2)
        days = max(7, min(int(days or 21), 42))
        e = s + timedelta(days=days)
        cars = self.db.rows("SELECT id, make, model, plate, body, color_hex, status FROM cars WHERE status != 'retired' ORDER BY body, make, model")
        for c in cars:
            c["bookings"] = self.db.rows("SELECT b.id, b.code, b.start_date, b.end_date, b.status, cu.name AS renter FROM bookings b JOIN customers cu ON cu.id = b.customer_id WHERE b.car_id = ? AND b.status IN ('booked','active','returned') AND b.start_date < ? AND b.end_date > ?", [c["id"], iso(e), iso(s)])
            c["work"] = self.db.rows("SELECT id, kind, status, start_date, end_date FROM maintenance WHERE car_id = ? AND status != 'done' AND start_date < ? AND end_date >= ?", [c["id"], iso(e), iso(s)])
        return {"start": iso(s), "days": days, "today": self.today(), "cars": cars}

    def fleet(self) -> list[dict[str, Any]]:
        rows = self.db.rows("SELECT c.*, b.name AS branch_name FROM cars c JOIN branches b ON b.id = c.branch_id ORDER BY c.status, c.make, c.model")
        for c in rows:
            c.update(self._rating(c["id"]))
            c["revenue"] = money(self.db.value("SELECT COALESCE(SUM(total),0) FROM bookings WHERE car_id = ? AND status = 'returned'", [c["id"]]))
            c["trips"] = self.db.value("SELECT COUNT(*) FROM bookings WHERE car_id = ? AND status = 'returned'", [c["id"]])
            c["out"] = bool(self.db.value("SELECT COUNT(*) FROM bookings WHERE car_id = ? AND status = 'active'", [c["id"]]))
            c["to_service"] = max(0, SERVICE_EVERY - (c["mileage"] - c["last_service_km"]))
        return rows

    def _check_car(self, p: dict[str, Any]) -> dict[str, Any]:
        out: dict[str, Any] = {}
        for k in ("make", "model", "plate", "color"):
            if k in p:
                v = str(p[k]).strip()
                if not v:
                    raise ValidationError("Please fill in all the car details")
                out[k] = v
        for k in ("year", "seats", "doors", "mileage", "branch_id"):
            if k in p and p[k] not in (None, ""):
                out[k] = int(number(p[k], "Please enter a valid number"))
        if "daily_price" in p:
            out["daily_price"] = number(p["daily_price"], "Please enter a valid price")
            if out["daily_price"] <= 0:
                raise ValidationError("Please enter a valid price")
        for k in ("body", "transmission", "fuel", "color_hex", "scene", "description"):
            if k in p and p[k] is not None:
                out[k] = str(p[k])
        for k in ("instant", "delivery"):
            if k in p:
                out[k] = 1 if p[k] in (1, True, "1", "true") else 0
        if "year" in out and not 1995 <= out["year"] <= self.clock().year + 1:
            raise ValidationError("Please enter a valid year")
        return out

    def add_car(self, p: dict[str, Any]) -> dict[str, Any]:
        v = self._check_car(p)
        for k in ("make", "model", "plate", "color", "year", "seats", "daily_price", "body", "transmission", "fuel"):
            if k not in v:
                raise ValidationError("Please fill in all the car details")
        if self.db.row("SELECT id FROM cars WHERE upper(plate) = ?", [v["plate"].upper()]):
            raise ValidationError("A car with this plate already exists")
        v.setdefault("doors", 4)
        v.setdefault("color_hex", "#6d4aff")
        v.setdefault("branch_id", 1)
        v["status"] = "active"
        v["last_service_km"] = v.get("mileage", 0)
        return self._car(self.db.insert("cars", v))

    def update_car(self, car_id: int, p: dict[str, Any]) -> dict[str, Any]:
        self._car(car_id)
        v = self._check_car(p)
        if "plate" in v and self.db.row("SELECT id FROM cars WHERE upper(plate) = ? AND id != ?", [v["plate"].upper(), car_id]):
            raise ValidationError("A car with this plate already exists")
        self.db.update("cars", car_id, v)
        return self._car(car_id)

    def set_car_status(self, car_id: int, status: str) -> dict[str, Any]:
        self._car(car_id)
        if status not in ("active", "maintenance", "retired"):
            raise ValidationError("Choose a valid status")
        if status != "active" and self.db.value("SELECT COUNT(*) FROM bookings WHERE car_id = ? AND status = 'active'", [car_id]):
            raise ValidationError("The car is out with a renter")
        if status == "retired" and self.db.value("SELECT COUNT(*) FROM bookings WHERE car_id = ? AND status = 'booked'", [car_id]):
            raise ValidationError("Move the upcoming bookings to another car first")
        self.db.update("cars", car_id, {"status": status})
        return self._car(car_id)

    def maintenance(self) -> dict[str, Any]:
        rows = self.db.rows("SELECT m.*, c.make, c.model, c.plate, c.color_hex FROM maintenance m JOIN cars c ON c.id = m.car_id ORDER BY m.start_date DESC, m.id DESC")
        due = self.db.rows("SELECT id, make, model, plate, mileage, last_service_km, color_hex FROM cars WHERE status != 'retired' AND mileage - last_service_km >= ? ORDER BY mileage - last_service_km DESC", [SERVICE_EVERY - 2000])
        for c in due:
            c["since"] = c["mileage"] - c["last_service_km"]
        cost = money(self.db.value("SELECT COALESCE(SUM(cost),0) FROM maintenance WHERE status = 'done' AND substr(end_date,1,7) = ?", [self.today()[:7]]))
        return {"items": rows, "due": due, "cost_month": cost}

    def add_maintenance(self, car_id: int, kind: str, start: str, end: str, note: str = "", cost: Any = 0) -> dict[str, Any]:
        car = self._car(car_id)
        kind = (kind or "").strip()
        if not kind:
            raise ValidationError("Describe the work")
        s, e = parse(start), parse(end)
        if e < s:
            raise ValidationError("The end date cannot be before the start date")
        if self.db.value("SELECT COUNT(*) FROM bookings WHERE car_id = ? AND status IN ('booked','active') AND start_date <= ? AND end_date > ?", [car_id, iso(e), iso(s)]):
            raise ValidationError("The car has a booking on these dates. Move the booking first.")
        c = max(0.0, number(cost or 0))
        mid = self.db.insert("maintenance", {"car_id": car_id, "kind": kind, "status": "scheduled", "start_date": iso(s), "end_date": iso(e), "cost": c,
                                             "mileage": car["mileage"], "note": (note or "").strip()})
        return self.db.row("SELECT * FROM maintenance WHERE id = ?", [mid]) or {}

    def advance_maintenance(self, mid: int, status: str, cost: Any = None) -> dict[str, Any]:
        m = self.db.row("SELECT * FROM maintenance WHERE id = ?", [mid])
        if not m:
            raise ValidationError("Work order not found")
        order = ["scheduled", "in_shop", "done"]
        if status not in order:
            raise ValidationError("Choose a valid status")
        if order.index(status) < order.index(m["status"]):
            raise ValidationError("A work order cannot go back")
        if status == "in_shop" and self.db.value("SELECT COUNT(*) FROM bookings WHERE car_id = ? AND status = 'active'", [m["car_id"]]):
            raise ValidationError("The car is out with a renter")
        vals: dict[str, Any] = {"status": status}
        if cost not in (None, ""):
            vals["cost"] = max(0.0, number(cost))
        self.db.update("maintenance", mid, vals)
        if status == "in_shop":
            self.db.update("cars", m["car_id"], {"status": "maintenance"})
        if status == "done":
            car = self._car(m["car_id"])
            self.db.update("cars", m["car_id"], {"status": "active", "last_service_km": car["last_service_km"] if m["kind"] == "Deep clean" else car["mileage"]})
        return self.db.row("SELECT * FROM maintenance WHERE id = ?", [mid]) or {}

    def damages(self) -> list[dict[str, Any]]:
        return self.db.rows("SELECT d.*, c.make, c.model, c.plate, b.code FROM damages d JOIN cars c ON c.id = d.car_id LEFT JOIN bookings b ON b.id = d.booking_id ORDER BY d.id DESC")

    def add_damage(self, car_id: int, severity: str, description: str, cost: Any = 0, booking_id: int | None = None) -> dict[str, Any]:
        self._car(car_id)
        if severity not in ("minor", "medium", "major"):
            raise ValidationError("Choose how bad the damage is")
        if not (description or "").strip():
            raise ValidationError("Describe the damage")
        c = max(0.0, number(cost or 0))
        did = self.db.insert("damages", {"car_id": car_id, "booking_id": booking_id or None, "severity": severity, "description": description.strip(),
                                         "cost": c, "status": "open", "reported_on": self.today()})
        if severity == "major" and not self.db.value("SELECT COUNT(*) FROM bookings WHERE car_id = ? AND status = 'active'", [car_id]):
            self.db.update("cars", car_id, {"status": "maintenance"})
        return self.db.row("SELECT * FROM damages WHERE id = ?", [did]) or {}

    def set_damage(self, did: int, status: str) -> dict[str, Any]:
        if status not in ("open", "repaired", "charged"):
            raise ValidationError("Choose a valid status")
        if not self.db.row("SELECT id FROM damages WHERE id = ?", [did]):
            raise ValidationError("Damage report not found")
        self.db.update("damages", did, {"status": status})
        return self.db.row("SELECT * FROM damages WHERE id = ?", [did]) or {}

    def renters_admin(self) -> list[dict[str, Any]]:
        rows = self.db.rows("SELECT cu.*, (SELECT COUNT(*) FROM bookings b WHERE b.customer_id = cu.id AND b.status = 'returned') AS trips, "
                            "(SELECT COALESCE(SUM(total),0) FROM bookings b WHERE b.customer_id = cu.id AND b.status = 'returned') AS spent FROM customers cu ORDER BY cu.name")
        t = self.today()
        for r in rows:
            r["tier"] = tier_of(r["points"])
            r["age"] = self._age(r)
            r["expired"] = r["license_expiry"] < t
        return rows

    def set_blocked(self, cid: int, blocked: bool) -> dict[str, Any]:
        self._customer(cid)
        self.db.update("customers", cid, {"blocked": 1 if blocked else 0})
        return self.profile(cid)

    def set_verified(self, cid: int, verified: bool) -> dict[str, Any]:
        self._customer(cid)
        self.db.update("customers", cid, {"verified": 1 if verified else 0})
        return self.profile(cid)

    def desk_threads(self) -> list[dict[str, Any]]:
        rows = self.db.rows("SELECT cu.id AS customer_id, cu.name, MAX(m.id) AS last_id, SUM(CASE WHEN m.sender = 'renter' AND m.seen = 0 THEN 1 ELSE 0 END) AS unread "
                            "FROM messages m JOIN customers cu ON cu.id = m.customer_id GROUP BY cu.id ORDER BY last_id DESC")
        for r in rows:
            r.update(self.db.row("SELECT body, sender, created_at FROM messages WHERE id = ?", [r["last_id"]]) or {})
        return rows

    def desk_thread(self, cid: int) -> list[dict[str, Any]]:
        self._customer(cid)
        self.db.run("UPDATE messages SET seen = 1 WHERE customer_id = ? AND sender = 'renter'", [cid])
        return self.db.rows("SELECT m.*, b.code FROM messages m LEFT JOIN bookings b ON b.id = m.booking_id WHERE m.customer_id = ? ORDER BY m.id", [cid])

    def pricing(self) -> dict[str, Any]:
        return {"seasons": self.db.rows("SELECT * FROM seasons ORDER BY start_date"), "promos": self.db.rows("SELECT * FROM promos ORDER BY end_date DESC"),
                "extras": self.db.rows("SELECT * FROM extras ORDER BY id"), "plans": self.db.rows("SELECT * FROM insurance_plans ORDER BY per_day")}

    def add_season(self, name: str, start: str, end: str, mult: Any) -> dict[str, Any]:
        if not (name or "").strip():
            raise ValidationError("Enter a name")
        s, e = parse(start), parse(end)
        if e < s:
            raise ValidationError("The end date cannot be before the start date")
        m = number(mult, "Enter a multiplier like 1.25")
        if not 0.5 <= m <= 3:
            raise ValidationError("The multiplier must be between 0.5 and 3")
        sid = self.db.insert("seasons", {"name": name.strip(), "start_date": iso(s), "end_date": iso(e), "multiplier": m})
        return {"id": sid}

    def delete_season(self, sid: int) -> dict[str, Any]:
        self.db.run("DELETE FROM seasons WHERE id = ?", [sid])
        return {"ok": True}

    def add_promo(self, code: str, percent: Any, start: str, end: str, min_days: Any = 1, uses: Any = 100) -> dict[str, Any]:
        code = (code or "").strip().upper()
        if len(code) < 3 or not code.replace("-", "").isalnum():
            raise ValidationError("Use a code of 3 or more letters or digits")
        if self.db.row("SELECT code FROM promos WHERE code = ?", [code]):
            raise ValidationError("This promo code already exists")
        p = number(percent, "Enter a percent between 1 and 60")
        if not 1 <= p <= 60:
            raise ValidationError("Enter a percent between 1 and 60")
        s, e = parse(start), parse(end)
        if e < s:
            raise ValidationError("The end date cannot be before the start date")
        self.db.insert("promos", {"code": code, "percent": p, "start_date": iso(s), "end_date": iso(e), "min_days": max(1, int(number(min_days or 1))),
                                  "uses_left": max(1, int(number(uses or 1)))})
        return {"code": code}

    def add_extra(self, name: str, price: Any, per: str, icon: str = "star") -> dict[str, Any]:
        if not (name or "").strip():
            raise ValidationError("Enter a name")
        if per not in ("day", "trip"):
            raise ValidationError("Choose day or trip")
        p = number(price, "Enter a valid price")
        if p < 0:
            raise ValidationError("Enter a valid price")
        if self.db.row("SELECT id FROM extras WHERE lower(name) = ?", [name.strip().lower()]):
            raise ValidationError("This extra already exists")
        return {"id": self.db.insert("extras", {"name": name.strip(), "price": p, "per": per, "icon": icon or "star", "active": 1})}

    def toggle_extra(self, eid: int) -> dict[str, Any]:
        self.db.run("UPDATE extras SET active = 1 - active WHERE id = ?", [eid])
        return {"ok": True}

    def add_plan(self, name: str, per_day: Any, deductible: Any, description: str) -> dict[str, Any]:
        if not (name or "").strip():
            raise ValidationError("Enter a name")
        a, d = number(per_day, "Enter a valid price"), number(deductible, "Enter a valid price")
        if a < 0 or d < 0:
            raise ValidationError("Enter a valid price")
        if self.db.row("SELECT id FROM insurance_plans WHERE lower(name) = ?", [name.strip().lower()]):
            raise ValidationError("This plan already exists")
        return {"id": self.db.insert("insurance_plans", {"name": name.strip(), "per_day": a, "deductible": d, "description": (description or "").strip()})}

    def reviews(self) -> dict[str, Any]:
        rows = self.db.rows("SELECT r.*, c.make, c.model, cu.name FROM reviews r JOIN cars c ON c.id = r.car_id JOIN customers cu ON cu.id = r.customer_id ORDER BY r.id DESC")
        dist = [{"label": str(i), "value": sum(1 for r in rows if r["rating"] == i)} for i in (5, 4, 3, 2, 1)]
        avg = round(sum(r["rating"] for r in rows) / len(rows), 2) if rows else 0
        return {"items": rows, "avg": avg, "dist": dist}

    def report(self, month: str) -> dict[str, Any]:
        if len(month) != 7:
            raise ValidationError("Choose a month")
        y, m = int(month[:4]), int(month[5:7])
        first = date(y, m, 1)
        last = date(y + (m == 12), m % 12 + 1, 1) - timedelta(days=1)
        days = (last - first).days + 1
        fleet = self.db.rows("SELECT id, make, model, plate, body FROM cars WHERE status != 'retired'")
        per_car: list[dict[str, Any]] = []
        used_total = 0
        for c in fleet:
            used = 0
            for b in self.db.rows("SELECT start_date, end_date FROM bookings WHERE car_id = ? AND status IN ('active','returned') AND start_date <= ? AND end_date > ?", [c["id"], iso(last), iso(first)]):
                a, z = max(parse(b["start_date"]), first), min(parse(b["end_date"]), last + timedelta(days=1))
                used += max(0, (z - a).days)
            rev = money(self.db.value("SELECT COALESCE(SUM(total),0) FROM bookings WHERE car_id = ? AND status = 'returned' AND substr(end_date,1,7) = ?", [c["id"], month]))
            used_total += used
            per_car.append({"car": f"{c['make']} {c['model']}", "plate": c["plate"], "body": c["body"], "days": used, "utilization": round(used / days * 100), "revenue": rev})
        per_car.sort(key=lambda r: -r["revenue"])
        rev_total = money(sum(r["revenue"] for r in per_car))
        by_body: dict[str, float] = {}
        for r in per_car:
            by_body[r["body"]] = money(by_body.get(r["body"], 0) + r["revenue"])
        daily = []
        d = first
        while d <= last:
            daily.append({"label": iso(d)[8:], "value": money(self.db.value("SELECT COALESCE(SUM(total),0) FROM bookings WHERE status = 'returned' AND substr(returned_at,1,10) = ?", [iso(d)]))})
            d += timedelta(days=1)
        trips = self.db.value("SELECT COUNT(*) FROM bookings WHERE status = 'returned' AND substr(end_date,1,7) = ?", [month])
        fees = money(self.db.value("SELECT COALESCE(SUM(late_fee + fuel_fee + km_fee + damage_fee),0) FROM bookings WHERE status = 'returned' AND substr(end_date,1,7) = ?", [month]))
        maint = money(self.db.value("SELECT COALESCE(SUM(cost),0) FROM maintenance WHERE status = 'done' AND substr(end_date,1,7) = ?", [month]))
        cap = len(fleet) * days
        return {"month": month, "revenue": rev_total, "trips": trips, "utilization": round(used_total / cap * 100) if cap else 0,
                "adr": money(rev_total / used_total) if used_total else 0, "revpac": money(rev_total / cap) if cap else 0, "fees": fees, "maintenance": maint,
                "per_car": per_car, "by_body": [{"label": k, "value": v} for k, v in by_body.items()], "daily": daily,
                "cancelled": self.db.value("SELECT COUNT(*) FROM bookings WHERE status IN ('cancelled','no_show') AND substr(start_date,1,7) = ?", [month])}

    def search(self, text: str) -> list[dict[str, Any]]:
        t = (text or "").strip().lower()
        if len(t) < 2:
            return []
        q = "%" + t + "%"
        out = [{"kind": "booking", "id": r["id"], "label": f"{r['code']} - {r['name']}", "sub": r["status"]} for r in self.db.rows(
            "SELECT b.id, b.code, b.status, cu.name FROM bookings b JOIN customers cu ON cu.id = b.customer_id WHERE lower(b.code || ' ' || cu.name) LIKE ? LIMIT 6", [q])]
        out += [{"kind": "car", "id": r["id"], "label": f"{r['make']} {r['model']}", "sub": r["plate"]} for r in self.db.rows(
            "SELECT id, make, model, plate FROM cars WHERE lower(make || ' ' || model || ' ' || plate) LIKE ? LIMIT 6", [q])]
        out += [{"kind": "renter", "id": r["id"], "label": r["name"], "sub": r["email"]} for r in self.db.rows(
            "SELECT id, name, email FROM customers WHERE lower(name || ' ' || email) LIKE ? LIMIT 6", [q])]
        return out
