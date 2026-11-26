"""
Shared helpers for calling the Google Places API (legacy endpoints).

Any real API failure raises PlacesError so callers stop instead of
silently treating an error as "no stores here" or "store closed".
"""
import os
import time
import requests

NEARBY_URL = "https://maps.googleapis.com/maps/api/place/nearbysearch/json"
DETAILS_URL = "https://maps.googleapis.com/maps/api/place/details/json"

# Google never returns more than 60 results (3 pages of 20) for one search
MAX_RESULTS_PER_SEARCH = 60


class PlacesError(Exception):
    pass


def get_api_key():
    # The key is passed in an environment variable so it never shows up
    # in process lists or logs
    api_key = os.environ.get("GOOGLE_API_KEY", "").strip()
    if not api_key:
        raise SystemExit("GOOGLE_API_KEY was not provided.")
    return api_key


def _get(url, params, retries=4):
    """GET a Places endpoint, retrying on rate limits and network errors."""
    for attempt in range(retries):
        try:
            response = requests.get(url, params=params, timeout=20)
        except requests.exceptions.RequestException as e:
            if attempt == retries - 1:
                raise PlacesError(f"Network error: {e}")
            time.sleep(2 ** attempt)
            continue

        if response.status_code != 200:
            if attempt == retries - 1:
                raise PlacesError(f"HTTP {response.status_code}: {response.reason}")
            time.sleep(2 ** attempt)
            continue

        data = response.json()
        status = data.get("status")

        if status in ("OVER_QUERY_LIMIT", "UNKNOWN_ERROR") and attempt < retries - 1:
            time.sleep(2 ** (attempt + 1))
            continue

        # A fresh next_page_token sometimes isn't ready yet
        if status == "INVALID_REQUEST" and "pagetoken" in params and attempt < retries - 1:
            time.sleep(2)
            continue

        return data

    raise PlacesError("Request failed after retries.")


def nearby_search(api_key, latitude, longitude, radius, keyword):
    """Return every result (up to Google's 60 cap) for one Nearby Search."""
    params = {
        "location": f"{latitude},{longitude}",
        "radius": int(radius),
        "keyword": keyword,
        "key": api_key,
    }
    results = []

    while True:
        data = _get(NEARBY_URL, params)
        status = data.get("status")

        if status == "ZERO_RESULTS":
            break
        if status != "OK":
            raise PlacesError(f"Google API error: {status} - {data.get('error_message', '')}")

        results.extend(data.get("results", []))

        next_page_token = data.get("next_page_token")
        if not next_page_token:
            break

        time.sleep(2)  # Google requires a short wait before the token works
        params = {"pagetoken": next_page_token, "key": api_key}

    return results


def place_details(api_key, place_id):
    """
    Look up one place by ID.
    Returns the result dict, or None if Google no longer knows this ID.
    """
    params = {
        "place_id": place_id,
        "fields": "place_id,name,business_status",
        "key": api_key,
    }
    data = _get(DETAILS_URL, params)
    status = data.get("status")

    if status == "OK":
        return data.get("result", {})
    if status in ("NOT_FOUND", "ZERO_RESULTS"):
        return None
    if status == "INVALID_REQUEST":
        # Malformed or very old place_id: treat like an unknown ID
        return None

    raise PlacesError(f"Google API error: {status} - {data.get('error_message', '')}")
