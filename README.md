# Store Locator

Find every location of a store chain across Canada, the USA and Mexico and export it as a CSV.

- **Generate List**: search for one or more stores and download the results.
- **Update List**: upload a list and remove locations that have closed.
- **Sample Search**: quick preview search.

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

