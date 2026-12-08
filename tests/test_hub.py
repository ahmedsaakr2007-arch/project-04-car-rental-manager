"""Tests of the Drivo rules R1-R20 on a small hand-built database."""

from __future__ import annotations

import os
import sys
import tempfile
import unittest
from datetime import date, timedelta

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from data.database import Database          # noqa: E402
from logic.exceptions import ValidationError  # noqa: E402
from logic.hub import DriveHub              # noqa: E402


def d(n: int) -> str:
    return (date.today() + timedelta(days=n)).isoformat()


class HubTestCase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        self.tmp.close()
        self.db = Database(self.tmp.name)
        self.db.init_schema()
        for name, per, ded in (("Basic", 0, 1200), ("Premium", 16, 0)):
            self.db.insert("insurance_plans", {"name": name, "per_day": per, "deductible": ded, "description": name})
        for n in ("Downtown", "Airport"):
            self.db.insert("branches", {"name": n, "city": "Cairo", "address": "1 Main St", "map_x": 40, "map_y": 40, "airport": 0})
        self.car = self.db.insert("cars", {"plate": "AAA 111", "make": "Kia", "model": "Rio", "year": 2024, "body": "Sedan", "transmission": "Automatic", "fuel": "Petrol", "seats": 5,
                                           "daily_price": 50, "color": "Red", "color_hex": "#c42139", "mileage": 20000, "last_service_km": 15000, "branch_id": 1})
        self.car2 = self.db.insert("cars", {"plate": "BBB 222", "make": "Seat", "model": "Ibiza", "year": 2023, "body": "Hatchback", "transmission": "Manual", "fuel": "Petrol", "seats": 5,
                                            "daily_price": 40, "color": "Blue", "color_hex": "#2563eb", "mileage": 30000, "last_service_km": 25000, "branch_id": 1})
        self.hub = DriveHub(self.db)
        self.renter = self.hub.register("Mona Ali", "mona@mail.test", "01012345678", "EG-1234567", d(900), "1990-01-01")["id"]

    def tearDown(self):
        self.db.close()
        os.unlink(self.tmp.name)

    def book(self, start=20, end=23, **kw):
        return self.hub.book(kw.pop("car", self.car), kw.pop("renter", self.renter), d(start), d(end), **kw)

    def test_overlap_rejected_but_same_day_turnover_allowed(self):
        self.book(20, 23)
        with self.assertRaises(ValidationError):
            self.book(22, 25)
        self.assertTrue(self.book(23, 25))

    def test_length_rules(self):
        with self.assertRaises(ValidationError):
            self.book(20, 20)
        with self.assertRaises(ValidationError):
            self.book(20, 55)

    def test_young_expired_and_blocked_renters(self):
        young = self.hub.register("Young Driver", "y@mail.test", "01012345679", "EG-7654321", d(900), (date.today() - timedelta(days=365 * 19)).isoformat())["id"]
        with self.assertRaises(ValidationError):
            self.book(renter=young)
        self.hub.set_blocked(self.renter, True)
        with self.assertRaises(ValidationError):
            self.book()

    def test_workshop_blocks_booking(self):
        self.hub.add_maintenance(self.car, "Brakes", d(20), d(22), "", 100)
        with self.assertRaises(ValidationError):
            self.book(21, 24)

    def test_weekly_discount_and_protection_plan(self):
        short = self.hub.quote(self.car, d(40), d(43))
        week = self.hub.quote(self.car, d(40), d(48))
        self.assertGreater(week["discount"], short["discount"])
        premium = self.hub.quote(self.car, d(40), d(43), "", None, [], 2)
        self.assertGreater(premium["insurance"], 0)

    def test_promo_code(self):
        self.db.insert("promos", {"code": "TEST10", "percent": 10, "start_date": d(-5), "end_date": d(60), "min_days": 2, "uses_left": 1})
        q = self.hub.quote(self.car, d(40), d(43), "TEST10")
        self.assertGreater(q["discount"], 0)
        with self.assertRaises(ValidationError):
            self.hub.quote(self.car, d(40), d(43), "NOPE")

    def test_deposit_and_cancellation(self):
        b = self.book(30, 33)
        self.assertGreater(b["paid"], 0)
        self.assertLess(b["paid"], b["total"])
        out = self.hub.cancel(b["id"])
        self.assertEqual(self.hub.booking(b["id"])["status"], "cancelled")
        self.assertTrue(out)

    def test_pickup_and_return_with_fees(self):
        b = self.book(0, 2)
        self.hub.pickup(b["id"], 8, 20000, True, "")
        self.assertEqual(self.hub.booking(b["id"])["status"], "active")
        self.hub.return_car(b["id"], 4, 20900, True, "", None, "cash")
        done = self.hub.booking(b["id"])
        self.assertEqual(done["status"], "returned")
        self.assertGreater(done["fuel_fee"], 0)
        self.assertGreater(done["km_fee"], 0)
        self.assertAlmostEqual(done["balance"], 0, places=2)

    def test_service_is_booked_after_10000_km(self):
        b = self.book(0, 1)
        self.hub.pickup(b["id"], 8, 20000, True, "")
        self.hub.return_car(b["id"], 8, 26000, True, "", None, "cash")
        self.assertTrue(self.db.rows("SELECT * FROM maintenance WHERE car_id = ?", [self.car]))

    def test_major_damage_sends_car_to_workshop(self):
        self.hub.add_damage(self.car, "major", "Engine bay hit", 900)
        self.assertEqual((self.db.row("SELECT status FROM cars WHERE id = ?", [self.car]) or {})["status"], "maintenance")

    def test_review_only_after_return_and_once(self):
        b = self.book(0, 1)
        with self.assertRaises(ValidationError):
            self.hub.add_review(b["id"], 5, "Great")
        self.hub.pickup(b["id"], 8, 20000, True, "")
        self.hub.return_car(b["id"], 8, 20100, True, "", None, "cash")
        self.hub.add_review(b["id"], 5, "Great")
        with self.assertRaises(ValidationError):
            self.hub.add_review(b["id"], 4, "Again")

    def test_extend_checks_the_next_booking(self):
        b = self.book(20, 23)
        self.book(25, 27)
        self.hub.extend(b["id"], d(24))
        with self.assertRaises(ValidationError):
            self.hub.extend(b["id"], d(26))

    def test_explore_hides_busy_cars(self):
        self.book(20, 23)
        ids = [c["id"] for c in self.hub.explore(None, d(21), d(22))]
        self.assertNotIn(self.car, ids)
        self.assertIn(self.car2, ids)

    def test_register_rejects_duplicates(self):
        with self.assertRaises(ValidationError):
            self.hub.register("Other Name", "mona@mail.test", "01012345670", "EG-1111111", d(900), "1990-01-01")

    def test_times_of_day_are_kept_and_respected(self):
        a = self.book(20, 22, start_time="09:00", end_time="09:00")
        self.assertEqual((a["start_time"], a["end_time"]), ("09:00", "09:00"))
        # the same car can go out again the same day, once the first renter has brought it back
        b = self.book(22, 24, start_time="12:00", end_time="12:00")
        self.assertEqual(b["start_time"], "12:00")
        # but not before it is back
        with self.assertRaises(ValidationError):
            self.book(22, 24, start_time="08:00", end_time="08:00")
        q = self.hub.quote(self.car, d(26), d(28), start_time="10:30", end_time="18:00")
        self.assertEqual((q["start_time"], q["end_time"]), ("10:30", "18:00"))
        contract = self.hub.contract(a["id"])
        self.assertEqual(contract["code"], a["code"])
        self.assertEqual(contract["start_time"], "09:00")
        self.assertTrue(contract["deposit"] > 0)
        self.assertEqual(contract["customer"]["name"], "Mona Ali")

    def test_an_old_database_gains_the_times_and_books(self):
        self.db.connect().execute("ALTER TABLE bookings DROP COLUMN start_time")
        self.db.connect().execute("ALTER TABLE bookings DROP COLUMN end_time")
        self.db.connect().commit()
        self.db.ensure_columns()
        b = self.hub.book(self.car, self.renter, d(0), d(2), start_time="14:00", end_time="14:00")
        self.assertEqual(b["start_time"], "14:00")
        self.assertEqual(self.hub.contract(b["id"])["start_time"], "14:00")
        row = self.db.row("SELECT start_time, end_time FROM bookings WHERE id = ?", (b["id"],))
        self.assertEqual((row["start_time"], row["end_time"]), ("14:00", "14:00"))

    def test_overlap_message_names_the_booking(self):
        a = self.hub.book(self.car, self.renter, d(10), d(11), start_time="09:00", end_time="09:00")
        b = self.hub.book(self.car, self.renter, d(11), d(12), start_time="12:00", end_time="12:00")
        self.assertTrue(b)
        with self.assertRaises(ValidationError) as ctx:
            self.hub.book(self.car, self.renter, d(11), d(12), start_time="08:00", end_time="08:00")
        self.assertIn(a["code"], str(ctx.exception))
        self.assertIn("Dates overlap booking", str(ctx.exception))


if __name__ == "__main__":
    unittest.main(verbosity=2)
