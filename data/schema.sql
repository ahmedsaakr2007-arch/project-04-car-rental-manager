-- Drivo schema: 18 tables. Dates are ISO text (YYYY-MM-DD).
PRAGMA foreign_keys = ON;
DROP TABLE IF EXISTS messages;
DROP TABLE IF EXISTS favorites;
DROP TABLE IF EXISTS reviews;
DROP TABLE IF EXISTS inspections;
DROP TABLE IF EXISTS damages;
DROP TABLE IF EXISTS maintenance;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS booking_extras;
DROP TABLE IF EXISTS bookings;
DROP TABLE IF EXISTS promos;
DROP TABLE IF EXISTS seasons;
DROP TABLE IF EXISTS extras;
DROP TABLE IF EXISTS insurance_plans;
DROP TABLE IF EXISTS car_features;
DROP TABLE IF EXISTS features;
DROP TABLE IF EXISTS cars;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS branches;

CREATE TABLE branches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    address TEXT NOT NULL,
    map_x INTEGER NOT NULL,          -- position on the little map (0-100)
    map_y INTEGER NOT NULL,
    airport INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE cars (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plate TEXT NOT NULL UNIQUE,
    make TEXT NOT NULL,
    model TEXT NOT NULL,
    year INTEGER NOT NULL,
    body TEXT NOT NULL CHECK (body IN ('Hatchback','Sedan','SUV','Van','Convertible','Truck','Sports')),
    transmission TEXT NOT NULL CHECK (transmission IN ('Automatic','Manual')),
    fuel TEXT NOT NULL CHECK (fuel IN ('Petrol','Diesel','Hybrid','Electric')),
    seats INTEGER NOT NULL CHECK (seats BETWEEN 1 AND 9),
    doors INTEGER NOT NULL DEFAULT 4,
    daily_price REAL NOT NULL CHECK (daily_price > 0),
    color TEXT NOT NULL,
    color_hex TEXT NOT NULL,
    scene TEXT NOT NULL DEFAULT 'city',
    mileage INTEGER NOT NULL DEFAULT 0,
    last_service_km INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','maintenance','retired')),
    branch_id INTEGER NOT NULL REFERENCES branches(id),
    instant INTEGER NOT NULL DEFAULT 1,
    delivery INTEGER NOT NULL DEFAULT 0,
    description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE features (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    icon TEXT NOT NULL DEFAULT 'check'
);

CREATE TABLE car_features (
    car_id INTEGER NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
    feature_id INTEGER NOT NULL REFERENCES features(id) ON DELETE CASCADE,
    PRIMARY KEY (car_id, feature_id)
);

CREATE TABLE customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    license_no TEXT NOT NULL,
    license_expiry TEXT NOT NULL,
    country TEXT NOT NULL DEFAULT 'Egypt',
    birth_date TEXT NOT NULL,
    points INTEGER NOT NULL DEFAULT 0,
    verified INTEGER NOT NULL DEFAULT 1,
    blocked INTEGER NOT NULL DEFAULT 0,
    joined TEXT NOT NULL,
    owner TEXT NOT NULL DEFAULT ''   -- '' = the demo's own data, else a visitor id
);

CREATE TABLE insurance_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    per_day REAL NOT NULL,
    deductible REAL NOT NULL,
    description TEXT NOT NULL
);

CREATE TABLE extras (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    price REAL NOT NULL CHECK (price >= 0),
    per TEXT NOT NULL CHECK (per IN ('day','trip')),
    icon TEXT NOT NULL DEFAULT 'star',
    active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE seasons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    multiplier REAL NOT NULL CHECK (multiplier > 0)
);

CREATE TABLE promos (
    code TEXT PRIMARY KEY,
    percent REAL NOT NULL CHECK (percent > 0 AND percent <= 60),
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    min_days INTEGER NOT NULL DEFAULT 1,
    uses_left INTEGER NOT NULL DEFAULT 100
);

CREATE TABLE bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    car_id INTEGER NOT NULL REFERENCES cars(id),
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    pickup_branch INTEGER NOT NULL REFERENCES branches(id),
    return_branch INTEGER NOT NULL REFERENCES branches(id),
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    start_time TEXT NOT NULL DEFAULT '09:00',
    end_time TEXT NOT NULL DEFAULT '09:00',
    status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked','active','returned','cancelled','no_show')),
    insurance_id INTEGER NOT NULL REFERENCES insurance_plans(id),
    promo_code TEXT,
    delivery INTEGER NOT NULL DEFAULT 0,
    days INTEGER NOT NULL,
    base_total REAL NOT NULL,
    discount REAL NOT NULL DEFAULT 0,
    extras_total REAL NOT NULL DEFAULT 0,
    insurance_total REAL NOT NULL DEFAULT 0,
    delivery_fee REAL NOT NULL DEFAULT 0,
    young_fee REAL NOT NULL DEFAULT 0,
    late_fee REAL NOT NULL DEFAULT 0,
    fuel_fee REAL NOT NULL DEFAULT 0,
    km_fee REAL NOT NULL DEFAULT 0,
    damage_fee REAL NOT NULL DEFAULT 0,
    tax REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL,
    deposit REAL NOT NULL DEFAULT 0,
    channel TEXT NOT NULL DEFAULT 'web',
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    returned_at TEXT,
    owner TEXT NOT NULL DEFAULT '',  -- '' = the demo's own data, else a visitor id
    CHECK (end_date > start_date)
);

CREATE TABLE booking_extras (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    extra_id INTEGER NOT NULL REFERENCES extras(id),
    quantity INTEGER NOT NULL DEFAULT 1,
    amount REAL NOT NULL
);

CREATE TABLE payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    amount REAL NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('deposit','payment','refund')),
    method TEXT NOT NULL DEFAULT 'card',
    created_at TEXT NOT NULL
);

CREATE TABLE maintenance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    car_id INTEGER NOT NULL REFERENCES cars(id),
    kind TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','in_shop','done')),
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    cost REAL NOT NULL DEFAULT 0,
    mileage INTEGER NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE damages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    car_id INTEGER NOT NULL REFERENCES cars(id),
    booking_id INTEGER REFERENCES bookings(id),
    severity TEXT NOT NULL CHECK (severity IN ('minor','medium','major')),
    description TEXT NOT NULL,
    cost REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','repaired','charged')),
    reported_on TEXT NOT NULL
);

CREATE TABLE inspections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    phase TEXT NOT NULL CHECK (phase IN ('pickup','return')),
    fuel_eighths INTEGER NOT NULL CHECK (fuel_eighths BETWEEN 0 AND 8),
    mileage INTEGER NOT NULL,
    clean INTEGER NOT NULL DEFAULT 1,
    note TEXT NOT NULL DEFAULT '',
    done_at TEXT NOT NULL
);

CREATE TABLE reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
    car_id INTEGER NOT NULL REFERENCES cars(id),
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL DEFAULT '',
    created_on TEXT NOT NULL
);

CREATE TABLE favorites (
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    car_id INTEGER NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
    PRIMARY KEY (customer_id, car_id)
);

CREATE TABLE messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
    sender TEXT NOT NULL CHECK (sender IN ('renter','desk')),
    body TEXT NOT NULL,
    created_at TEXT NOT NULL,
    seen INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_bookings_car ON bookings(car_id, start_date, end_date);
CREATE INDEX idx_bookings_customer ON bookings(customer_id);

-- One customer record per email per visitor: two visitors may type the same
-- email without colliding.
CREATE UNIQUE INDEX IF NOT EXISTS ux_customers_email_owner ON customers(email, owner);
