import argparse
import csv
import re
import sys
from concurrent.futures import ThreadPoolExecutor

from places import PlacesError, get_api_key, nearby_search, place_details

# Radius (meters) used when a row has to be checked by name and location
RADIUS = 150

MAX_WORKERS = 8


def get_column(row, possible_names):
    """Find a value even if the column header's capitalization differs."""
    lowered = {key.lower().strip(): value for key, value in row.items() if key}
    for name in possible_names:
        value = lowered.get(name)
        if value and value.strip():
            return value.strip()
    return None


def normalize(name):
    return re.sub(r"[^a-z0-9]+", " ", name.lower()).strip()


def names_match(csv_name, google_name):
    """Loose match so small renames (e.g. 'Costco' vs 'Costco Wholesale') still count."""
    a, b = normalize(csv_name), normalize(google_name)
    return bool(a and b) and (a in b or b in a)


def is_open(place):
    return place.get("business_status") != "CLOSED_PERMANENTLY"


def check_row(api_key, row):
    """
    Returns True to keep the row, False to remove it.
    Rows that can't be checked (missing data) are kept.
    API errors raise PlacesError so nothing is removed by mistake.
    """
    place_id = get_column(row, ["place_id"])
    name = get_column(row, ["name"])
    latitude = get_column(row, ["latitude", "lat"])
    longitude = get_column(row, ["longitude", "lng", "lon"])

    # Best check: look the place up directly by its ID
    if place_id:
        place = place_details(api_key, place_id)
        if place is not None:
            return is_open(place)
        # Google no longer knows this ID; IDs can change, so fall back below

    if not (name and latitude and longitude):
        return True  # Not enough info to check, so don't delete it

    for place in nearby_search(api_key, latitude, longitude, RADIUS, name):
        if names_match(name, place.get("name", "")) and is_open(place):
            return True

    return False


def main():
    parser = argparse.ArgumentParser(description="Remove locations that no longer exist from a CSV.")
    parser.add_argument("--file_path", required=True, help="Uploaded CSV file path")
    parser.add_argument("--output_path", required=True, help="Where to write the updated CSV")
    args = parser.parse_args()

    api_key = get_api_key()

    with open(args.file_path, "r", newline="", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file)
        fieldnames = reader.fieldnames
        rows = list(reader)

    if not fieldnames:
        raise SystemExit("CSV file has no headers.")

    print(f"Checking {len(rows)} rows.", flush=True)

    keep = []
    executor = ThreadPoolExecutor(max_workers=MAX_WORKERS)
    try:
        for i, result in enumerate(executor.map(lambda r: check_row(api_key, r), rows), 1):
            keep.append(result)
            if i % 10 == 0 or i == len(rows):
                print(f"Progress: {i}/{len(rows)} rows checked, {keep.count(False)} closed", flush=True)
    except PlacesError as e:
        executor.shutdown(wait=False, cancel_futures=True)
        print(f"Stopped, no rows were removed: {e}", file=sys.stderr, flush=True)
        sys.exit(1)
    executor.shutdown()

    kept_rows = [row for row, k in zip(rows, keep) if k]

    with open(args.output_path, "w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(kept_rows)

    print(f"Done: kept {len(kept_rows)}, removed {len(rows) - len(kept_rows)}.", flush=True)


if __name__ == "__main__":
    main()
