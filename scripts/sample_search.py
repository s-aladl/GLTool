import argparse
import json
import sys
import time

from places import PlacesError, get_api_key, nearby_search


# Coordinates that will be used as search centers
COORDINATES = [
    {"latitude": 40.785091, "longitude": -73.968285},   # New York
    {"latitude": 40.758896, "longitude": -73.985130},   # New York
    {"latitude": 40.748817, "longitude": -73.985428},   # New York
    {"latitude": 37.819929, "longitude": -122.478255},  # San Francisco
    {"latitude": 37.787994, "longitude": -122.407437},  # San Francisco
    {"latitude": 41.882702, "longitude": -87.619392},   # Chicago
    {"latitude": 41.891551, "longitude": -87.607375},   # Chicago
    {"latitude": 34.043017, "longitude": -118.267254},  # Los Angeles
    {"latitude": 34.078036, "longitude": -118.474095},  # Los Angeles
    {"latitude": 47.620422, "longitude": -122.349358},  # Seattle
]

# Fixed search radius in meters
RADIUS = 50000


# Extract only the important place data
def extract_place_data(place, searched_near):
    location = place.get("geometry", {}).get("location", {})

    return {
        "place_id": place.get("place_id"),
        "name": place.get("name"),
        "address": place.get("vicinity"),
        "latitude": location.get("lat"),
        "longitude": location.get("lng"),
        "searched_near": searched_near,
    }


def main():
    # Command line inputs
    parser = argparse.ArgumentParser(description="Search Google Places near saved coordinates.")
    parser.add_argument("--query", required=True, help="Place or business to search for, like walmart")

    args = parser.parse_args()
    api_key = get_api_key()

    all_results = []
    seen_place_ids = set()

    # Search around each coordinate
    for coordinate in COORDINATES:
        try:
            places = nearby_search(
                api_key, coordinate["latitude"], coordinate["longitude"], RADIUS, args.query
            )
        except PlacesError as e:
            print(str(e), file=sys.stderr)
            sys.exit(1)

        # Format and deduplicate the places
        for place in places:
            place_id = place.get("place_id")

            if place_id and place_id not in seen_place_ids:
                seen_place_ids.add(place_id)
                all_results.append(extract_place_data(place, coordinate))

        # Small delay between coordinate searches
        time.sleep(0.1)

    # Final JSON output
    output = {
        "query": args.query,
        "radius_meters": RADIUS,
        "total_results": len(all_results),
        "results": all_results,
    }

    print(json.dumps(output, indent=2))


if __name__ == "__main__":
    main()