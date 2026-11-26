import argparse
import csv
import json
import math
import os
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed

from places import (
    MAX_RESULTS_PER_SEARCH,
    PlacesError,
    get_api_key,
    nearby_search,
)

HERE = os.path.dirname(os.path.abspath(__file__))

# Starting search radius in meters (50 km is Google's maximum)
RADIUS = 50000

# When a search hits Google's 60-result cap, it is split into smaller
# searches. Stop splitting below this radius.
MIN_RADIUS = 1000

# How many searches run at the same time
MAX_WORKERS = 8

REGION_TO_CSV = {
    "Canada": "canada_coord.csv",
    "USA": "usa_coord.csv",
    "Mexico": "mexico_coord.csv",
}

# Output columns, in this order
FIELDS = {
    "name": "Name",
    "latitude": "Latitude",
    "longitude": "Longitude",
    "address": "Address",
    "place_id": "Place_ID",
    "rating": "Rating",
}


def read_coordinates_from_csv(file_path):
    """Reads latitude,longitude pairs from a CSV file with a header row."""
    coordinates = []

    with open(file_path, "r", newline="", encoding="utf-8") as file:
        csv_reader = csv.reader(file)
        next(csv_reader)  # Skip header row

        for row in csv_reader:
            if len(row) < 2:
                continue
            coordinates.append((float(row[0]), float(row[1])))

    return coordinates


def store_matches(place_name, store_name, search_style):
    """
    includes = store keyword appears inside the Google place name
    only     = Google place name must exactly match the keyword
    """
    place_name = place_name.lower().strip()
    store_name = store_name.lower().strip()

    if search_style == "only":
        return place_name == store_name
    return store_name in place_name


def extract_place_data(place, selected_fields):
    location = place.get("geometry", {}).get("location", {})

    values = {
        "name": place.get("name"),
        "latitude": location.get("lat"),
        "longitude": location.get("lng"),
        "address": place.get("vicinity"),
        "place_id": place.get("place_id"),
        "rating": place.get("rating"),
    }

    return [values[field] for field in selected_fields]


def search_area(api_key, latitude, longitude, radius, keyword):
    """
    Searches one circle. If Google's 60-result cap is hit, some stores were
    cut off, so the circle is covered again with 4 smaller overlapping circles.
    """
    results = nearby_search(api_key, latitude, longitude, radius, keyword)

    if len(results) < MAX_RESULTS_PER_SEARCH:
        return results

    if radius / 2 < MIN_RADIUS:
        print(f"Warning: still over 60 results near {latitude},{longitude}; some may be missing.")
        return results

    # 4 circles centered on the quadrants of the bounding square, each with
    # a radius that fully covers its quadrant (half side * sqrt(2))
    offset_m = radius / 2
    child_radius = radius / math.sqrt(2) * 1.02
    dlat = offset_m / 111320
    dlng = offset_m / (111320 * max(math.cos(math.radians(latitude)), 0.01))

    for sign_lat in (-1, 1):
        for sign_lng in (-1, 1):
            results.extend(
                search_area(
                    api_key,
                    latitude + sign_lat * dlat,
                    longitude + sign_lng * dlng,
                    child_radius,
                    keyword,
                )
            )

    return results


def main():
    parser = argparse.ArgumentParser(description="Generate store list using Google Places API.")
    parser.add_argument("--output_path", required=True, help="Where to write the CSV")
    parser.add_argument("--store_keywords", required=True, help="Comma-separated store keywords")
    parser.add_argument("--search_style", required=True, choices=["includes", "only"])
    parser.add_argument("--selected_data", required=True, help="JSON object of selected fields")
    parser.add_argument("--selected_regions", required=True, help="Comma-separated regions")
    args = parser.parse_args()

    api_key = get_api_key()

    store_names = [k.strip() for k in args.store_keywords.split(",") if k.strip()]
    if not store_names:
        raise SystemExit("No valid store keywords were provided.")

    selected = json.loads(args.selected_data)
    selected_fields = [field for field in FIELDS if selected.get(field)]
    if not selected_fields:
        raise SystemExit("No output fields were selected.")

    regions = [r.strip() for r in args.selected_regions.split(",") if r.strip()]
    coordinates = []
    for region in regions:
        csv_file = REGION_TO_CSV.get(region)
        if not csv_file:
            raise SystemExit(f"Unknown region: {region}")
        coordinates.extend(read_coordinates_from_csv(os.path.join(HERE, "coordinates", csv_file)))

    if not coordinates:
        raise SystemExit("No coordinates were loaded.")

    # One search per keyword per point (the keyword parameter has no OR)
    tasks = [(lat, lng, name) for lat, lng in coordinates for name in store_names]

    print(f"Searching {len(coordinates)} points for {store_names} ({len(tasks)} searches).", flush=True)

    rows = []
    seen_place_ids = set()
    done = 0

    executor = ThreadPoolExecutor(max_workers=MAX_WORKERS)
    futures = {
        executor.submit(search_area, api_key, lat, lng, RADIUS, name): name
        for lat, lng, name in tasks
    }

    try:
        for future in as_completed(futures):
            store_name = futures[future]
            places = future.result()  # Raises PlacesError on API failure

            for place in places:
                place_id = place.get("place_id")
                if not place_id or place_id in seen_place_ids:
                    continue
                if not store_matches(place.get("name", ""), store_name, args.search_style):
                    continue
                seen_place_ids.add(place_id)
                rows.append(extract_place_data(place, selected_fields))

            done += 1
            print(f"Progress: {done}/{len(tasks)} searches, {len(rows)} stores found", flush=True)

    except PlacesError as e:
        executor.shutdown(wait=False, cancel_futures=True)
        print(f"Stopped: {e}", file=sys.stderr, flush=True)
        sys.exit(1)

    executor.shutdown()

    with open(args.output_path, "w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow([FIELDS[field] for field in selected_fields])
        writer.writerows(rows)

    print(f"Done: {len(rows)} stores saved.", flush=True)


if __name__ == "__main__":
    main()
