# Store Locator

Find every location of a store chain across Canada, the USA and Mexico and export it as a CSV.

- **Generate List**: search for one or more stores and download the results.
- **Update List**: upload a list and remove locations that have closed.
- **Sample Search**: quick preview search.

## How it works

Google's Places API only searches a circle of up to 50 km and returns at most 60 results per search, so there's no single "find every Costco in Canada" call. Instead:

1. **Cover the map.** Each country is covered by a grid of points ([scripts/coordinates/](scripts/coordinates/)), and the app runs a Nearby Search for the store name at every point.
2. **Split busy areas.** If a search hits the 60-result cap, some stores were cut off, so that circle is searched again as 4 smaller overlapping circles, repeating down to 1 km.
3. **Clean up.** Results are matched against the store name (either the name contains it or matches it exactly), duplicates from overlapping circles are removed by place ID, and the list is saved as a CSV.

**Update List** checks each row of an uploaded CSV. It looks the store up by place ID. Rows marked permanently closed are removed. If the API fails, the run stops and nothing is deleted.

The React app sends each job to an Express server, which runs the Python scripts in the background and streams their progress back to the page.

## Requirements

A Google API key with the **Places API** enabled on your account.

## Run

```bash
pip install -r requirements.txt
cd app
npm install
npm start
```

`npm start` runs both the backend (port 5000) and the React app (port 3000).
To run them separately, use `npm run server` and `npm run client`.

