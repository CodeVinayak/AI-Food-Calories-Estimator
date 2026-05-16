# AI Food Calories Estimator

AI Food Calories Estimator is a browser-based meal analysis app that lets users upload a food photo and receive an estimated calorie breakdown by item, portion, weight, and total calories. The frontend is built with Vite and vanilla JavaScript, while the optional API server can route image analysis requests to either Google Gemma or an LM Studio-compatible local vision model.

![Running website screenshot](docs/website-screenshot.png)

## Features

- Upload JPG, PNG, or WEBP food images up to 10 MB.
- Preview the selected meal image before analysis.
- Estimate calories for each detected food item.
- Display total estimated calories and confidence score.
- Show a structured results table with item, portion, weight, and calories.
- Install, upload, or load a Gemma 4 model URL for local browser-side model setup.
- Optionally save the selected Gemma model to local browser disk cache.
- Use either a remote Google Gemma API key or an LM Studio local server for the `/analyze-food` backend endpoint.
- Responsive dark UI that works across desktop and mobile screen sizes.

## Tech Stack

- Vite 8
- JavaScript ES modules
- HTML5 and CSS3
- MediaPipe Tasks GenAI for local model loading
- Node.js HTTP server for the image analysis API
- Google Generative Language API or LM Studio-compatible `/v1/chat/completions`

## Project Structure

```text
.
+-- docs/
|   `-- website-screenshot.png
+-- public/
|   +-- favicon.svg
|   `-- icons.svg
+-- src/
|   +-- ai-engine.js
|   +-- main.js
|   `-- style.css
+-- index.html
+-- package.json
+-- server.js
`-- vite.config.js
```

## Prerequisites

- Node.js 20 or newer is recommended.
- npm, included with Node.js.
- Chrome or another modern Chromium-based browser for the best WebGPU and local model support.
- Optional: an API key for Google Gemma, or LM Studio running locally with a vision-capable model.

## Installation

Clone the repository, then install dependencies:

```bash
npm install
```

## Run the Frontend

Start the Vite development server:

```bash
npm run dev
```

Open the local URL shown in the terminal. By default, Vite serves the app at:

```text
http://localhost:5173
```

## Run the Analysis API

The frontend sends image analysis requests to `/analyze-food`. During development it uses:

```text
http://localhost:8788/analyze-food
```

Start the API server in a second terminal:

```bash
npm run api
```

### Option 1: Google Gemma API

Set a Google API key before starting the API server:

```bash
GEMMA_API_KEY=your_api_key npm run api
```

You can also use `GOOGLE_API_KEY` instead of `GEMMA_API_KEY`.

Optional environment variables:

```text
AI_PROVIDER=google
GEMMA_MODEL=gemma-4-26b-a4b-it
PORT=8788
CORS_ORIGIN=http://localhost:5173
```

### Option 2: LM Studio

If no API key is provided, the server defaults to LM Studio.

1. Open LM Studio.
2. Load a vision-capable model.
3. Start the local server with the OpenAI-compatible API enabled.
4. Run:

```bash
npm run api
```

Optional environment variables:

```text
AI_PROVIDER=lmstudio
LMSTUDIO_BASE_URL=http://127.0.0.1:1234/v1
LMSTUDIO_MODEL=gemma-4-e2b
PORT=8788
```

## Usage

1. Start the frontend with `npm run dev`.
2. Start the API server with `npm run api`.
3. Open `http://localhost:5173`.
4. Upload or drag a food image into the upload panel.
5. Click `Analyze Meal`.
6. Review the total calories, confidence score, and itemized calorie table.

The Gemma 4 setup panel lets you install a model, upload a local model file, or load a model URL. This is separate from the image calorie API flow: the current image analysis request is still handled by the configured `/analyze-food` backend.

## Available Scripts

```bash
npm run dev
```

Runs the Vite development server.

```bash
npm run api
```

Runs the Node.js food analysis API server.

```bash
npm run build
```

Builds the production frontend into `dist/`.

```bash
npm run preview
```

Serves the production build locally for preview.

## Production Build

Create a production build:

```bash
npm run build
```

Preview the build:

```bash
npm run preview
```

For deployment, serve the contents of `dist/` and make sure the `/analyze-food` endpoint is available from the deployed frontend. In production, the frontend uses a relative API path by default:

```text
/analyze-food
```

To point the frontend at a custom endpoint during development, set:

```text
VITE_ANALYZE_ENDPOINT=http://localhost:8788/analyze-food
```

## API Response Format

The frontend expects the API to return JSON in this shape:

```json
{
  "foods": [
    {
      "name": "Rice",
      "portion": "1 cup",
      "estimated_weight": "180 g",
      "calories": 240
    }
  ],
  "total_calories": 240,
  "confidence": 0.86
}
```

## Troubleshooting

### The page loads, but analysis fails

Make sure `npm run api` is running in another terminal and that it is listening on port `8788`.

### LM Studio returns an error

Confirm that the LM Studio server is running, `/v1` is enabled, and the loaded model supports image input.

### Google API returns an authentication error

Check that `GEMMA_API_KEY` or `GOOGLE_API_KEY` is set correctly before starting `npm run api`.

### Large model download fails

Use the advanced model controls to upload a local `.task`, `.bin`, or `.tflite` model file, or try loading a direct model URL.

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.
