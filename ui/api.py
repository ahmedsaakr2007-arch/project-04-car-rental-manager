"""UI tier: the JSON actions the web page calls. Each one is a thin wrapper over DriveHub."""

from __future__ import annotations

from typing import Any, Callable

from logic.hub import DriveHub


def _int(value: Any, default: int | None = None) -> int | None:
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def _num(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def build_routes(hub: DriveHub) -> dict[str, Callable[[dict, dict], Any]]:
    def explore(q: dict, b: dict) -> Any:
        return hub.explore(_int(q.get("cid")), q.get("start", ""), q.get("end", ""), q.get("body", ""), q.get("trans", ""), q.get("fuel", ""),
                           _int(q.get("seats"), 0) or 0, _num(q.get("max")), q.get("q", ""), q.get("sort", "recommended"), _int(q.get("branch"), 0) or 0,
                           q.get("instant") == "1", False, q.get("start_time", "09:00"), q.get("end_time", "09:00"))

    def quote(q: dict, b: dict) -> Any:
        return hub.quote(int(b["car_id"]), b["start"], b["end"], b.get("promo", ""), _int(b.get("customer_id")), b.get("extras", []),
                         _int(b.get("insurance_id")), bool(b.get("delivery")), _int(b.get("pickup_branch")), _int(b.get("return_branch")),
                         b.get("start_time", "09:00"), b.get("end_time", "09:00"), b.get("renter"))

    def book(q: dict, b: dict) -> Any:
        return hub.book(int(b["car_id"]), int(b["customer_id"]), b["start"], b["end"], b.get("promo", ""), b.get("extras", []), _int(b.get("insurance_id")),
                        bool(b.get("delivery")), _int(b.get("pickup_branch")), _int(b.get("return_branch")), b.get("method", "card"), "web", b.get("note", ""),
                        b.get("start_time", "09:00"), b.get("end_time", "09:00"), b.get("renter"))

    return {
        "/api/renters": lambda q, b: hub.customers(),
        "/api/login": lambda q, b: hub.customer_by_email(b.get("email", "")),
        "/api/register": lambda q, b: hub.register(b.get("name", ""), b.get("email", ""), b.get("phone", ""), b.get("licence", ""), b.get("expiry", ""),
                                                   b.get("birth", ""), b.get("country", "Egypt")),
        "/api/profile": lambda q, b: hub.profile(int(q["cid"])),
        "/api/branches": lambda q, b: hub.branches(),
        "/api/explore": explore,
        "/api/car": lambda q, b: hub.car_detail(int(q["id"]), _int(q.get("cid")), q.get("start", ""), q.get("end", "")),
        "/api/car/prices": lambda q, b: hub.calendar_prices(int(q["id"]), q["month"]),
        "/api/quote": quote,
        "/api/book": book,
        "/api/booking": lambda q, b: hub.booking(int(q["id"])),
        "/api/contract": lambda q, b: hub.contract(int(q["id"])),
        "/api/trips": lambda q, b: hub.trips(int(q["cid"])),
        "/api/cancel": lambda q, b: hub.cancel(int(b["id"])),
        "/api/extend": lambda q, b: hub.extend(int(b["id"]), b.get("end", "")),
        "/api/review": lambda q, b: hub.add_review(int(b["id"]), b.get("rating"), b.get("comment", "")),
        "/api/favorite": lambda q, b: hub.toggle_favorite(int(b["cid"]), int(b["car_id"])),
        "/api/saved": lambda q, b: hub.saved(int(q["cid"])),
        "/api/inbox": lambda q, b: hub.inbox(int(q["cid"])),
        "/api/message": lambda q, b: hub.send_message(int(b["cid"]), b.get("body", ""), "renter", _int(b.get("booking_id"))),
        "/api/overview": lambda q, b: hub.overview(),
        "/api/grid": lambda q, b: hub.grid(q.get("start", ""), _int(q.get("days"), 21) or 21),
        "/api/bookings": lambda q, b: hub.bookings(q.get("status", ""), q.get("q", "")),
        "/api/desk/book": lambda q, b: hub.desk_book(b),
        "/api/pickup": lambda q, b: hub.pickup(int(b["id"]), b.get("fuel", 8), b.get("mileage"), bool(b.get("clean", True)), b.get("note", "")),
        "/api/return": lambda q, b: hub.return_car(int(b["id"]), b.get("fuel", 8), b.get("mileage"), bool(b.get("clean", True)), b.get("note", ""),
                                                   b.get("damage"), b.get("method", "cash")),
        "/api/pay": lambda q, b: hub.pay(int(b["id"]), b.get("amount"), b.get("method", "cash")),
        "/api/noshow": lambda q, b: hub.mark_no_show(int(b["id"])),
        "/api/changecar": lambda q, b: hub.change_car(int(b["id"]), int(b["car_id"])),
        "/api/fleet": lambda q, b: hub.fleet(),
        "/api/fleet/add": lambda q, b: hub.add_car(b),
        "/api/fleet/update": lambda q, b: hub.update_car(int(b["id"]), b),
        "/api/fleet/status": lambda q, b: hub.set_car_status(int(b["id"]), b.get("status", "")),
        "/api/maintenance": lambda q, b: hub.maintenance(),
        "/api/maintenance/add": lambda q, b: hub.add_maintenance(int(b["car_id"]), b.get("kind", ""), b.get("start", ""), b.get("end", ""), b.get("note", ""), b.get("cost", 0)),
        "/api/maintenance/set": lambda q, b: hub.advance_maintenance(int(b["id"]), b.get("status", ""), b.get("cost")),
        "/api/damages": lambda q, b: hub.damages(),
        "/api/damage/add": lambda q, b: hub.add_damage(int(b["car_id"]), b.get("severity", ""), b.get("description", ""), b.get("cost", 0), _int(b.get("booking_id"))),
        "/api/damage/set": lambda q, b: hub.set_damage(int(b["id"]), b.get("status", "")),
        "/api/people": lambda q, b: hub.renters_admin(),
        "/api/people/block": lambda q, b: hub.set_blocked(int(b["id"]), bool(b.get("blocked"))),
        "/api/people/verify": lambda q, b: hub.set_verified(int(b["id"]), bool(b.get("verified"))),
        "/api/threads": lambda q, b: hub.desk_threads(),
        "/api/thread": lambda q, b: hub.desk_thread(int(q["cid"])),
        "/api/reply": lambda q, b: hub.send_message(int(b["cid"]), b.get("body", ""), "desk", _int(b.get("booking_id"))),
        "/api/pricing": lambda q, b: hub.pricing(),
        "/api/season/add": lambda q, b: hub.add_season(b.get("name", ""), b.get("start", ""), b.get("end", ""), b.get("multiplier")),
        "/api/season/delete": lambda q, b: hub.delete_season(int(b["id"])),
        "/api/promo/add": lambda q, b: hub.add_promo(b.get("code", ""), b.get("percent"), b.get("start", ""), b.get("end", ""), b.get("min_days", 1), b.get("uses", 100)),
        "/api/extra/add": lambda q, b: hub.add_extra(b.get("name", ""), b.get("price"), b.get("per", ""), b.get("icon", "star")),
        "/api/extra/toggle": lambda q, b: hub.toggle_extra(int(b["id"])),
        "/api/plan/add": lambda q, b: hub.add_plan(b.get("name", ""), b.get("per_day"), b.get("deductible"), b.get("description", "")),
        "/api/reviews": lambda q, b: hub.reviews(),
        "/api/report": lambda q, b: hub.report(q["month"]),
        "/api/search": lambda q, b: hub.search(q.get("q", "")),
    }
