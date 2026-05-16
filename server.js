import { createServer } from 'node:http';

const PORT = Number(process.env.PORT || 8788);
const API_KEY = process.env.GEMMA_API_KEY || process.env.GOOGLE_API_KEY || '';
const MODEL = process.env.GEMMA_MODEL || 'gemma-4-26b-a4b-it';
const AI_PROVIDER = process.env.AI_PROVIDER || (API_KEY ? 'google' : 'lmstudio');
const LMSTUDIO_BASE_URL = process.env.LMSTUDIO_BASE_URL || 'http://127.0.0.1:1234/v1';
const LMSTUDIO_MODEL = process.env.LMSTUDIO_MODEL || 'gemma-4-e2b';
const MAX_BODY_SIZE = 14 * 1024 * 1024;

const PROMPT = `Analyze this food image.

Identify all food items visible.

For each food:
1. Name
2. Estimated serving size
3. Estimated weight in grams
4. Estimated calories

Return ONLY valid JSON.

Format:
{
  "foods": [
    {
      "name": "",
      "portion": "",
      "estimated_weight": "",
      "calories": 0
    }
  ],
  "total_calories": 0,
  "confidence": 0
}`;

const server = createServer(async (request, response) => {
  setCorsHeaders(response);

  if (request.method === 'OPTIONS') {
    response.writeHead(204);
    response.end();
    return;
  }

  if (request.method !== 'POST' || request.url !== '/analyze-food') {
    sendJson(response, 404, { error: 'Not found.' });
    return;
  }

  if (AI_PROVIDER === 'google' && !API_KEY) {
    sendJson(response, 503, {
      error: 'AI service unavailable. Set GEMMA_API_KEY or GOOGLE_API_KEY on the API server.',
    });
    return;
  }

  try {
    const body = await readJsonBody(request);
    const image = normalizeImage(body.image);
    const mimeType = body.mimeType || image.mimeType || 'image/jpeg';

    if (!image.base64) {
      sendJson(response, 400, { error: 'No image provided.' });
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
      sendJson(response, 400, { error: 'Unsupported file format.' });
      return;
    }

    const result =
      AI_PROVIDER === 'lmstudio'
        ? await analyzeWithLmStudio({ dataUrl: `data:${mimeType};base64,${image.base64}` })
        : await analyzeWithGemma({ base64: image.base64, mimeType });
    sendJson(response, 200, result);
  } catch (error) {
    console.error('[analyze-food]', error);
    const status = error.statusCode || 500;
    sendJson(response, status, {
      error:
        AI_PROVIDER === 'lmstudio'
          ? `LM Studio error: ${error.message}`
          : status >= 500
            ? 'AI service unavailable. Try again later.'
            : error.message,
    });
  }
});

server.listen(PORT, () => {
  console.log(`Food analysis API listening on http://localhost:${PORT}`);
  console.log(`AI provider: ${AI_PROVIDER}`);
});

async function analyzeWithLmStudio({ dataUrl }) {
  const endpoint = `${LMSTUDIO_BASE_URL.replace(/\/$/, '')}/chat/completions`;
  let response;

  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: LMSTUDIO_MODEL,
        temperature: 0.15,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: PROMPT },
              {
                type: 'image_url',
                image_url: {
                  url: dataUrl,
                },
              },
            ],
          },
        ],
      }),
    });
  } catch (error) {
    throw new Error(
      `Could not connect to LM Studio at ${LMSTUDIO_BASE_URL}. Start the LM Studio local server and confirm /v1 is enabled. ${error.message}`,
    );
  }

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      payload.error?.message ||
      `LM Studio request failed. Make sure LM Studio server is running at ${LMSTUDIO_BASE_URL}.`;
    const error = new Error(message);
    error.statusCode = response.status;
    throw error;
  }

  const text = payload.choices?.[0]?.message?.content?.trim();

  if (!text) {
    const error = new Error(
      'No food detected. Make sure the model loaded in LM Studio supports image inputs.',
    );
    error.statusCode = 422;
    throw error;
  }

  return normalizeAiJson(text);
}

async function analyzeWithGemma({ base64, mimeType }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            { text: PROMPT },
            {
              inline_data: {
                mime_type: mimeType,
                data: base64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.15,
        response_mime_type: 'application/json',
      },
    }),
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message = payload.error?.message || 'Gemma API request failed.';
    const error = new Error(message);
    error.statusCode = response.status;
    throw error;
  }

  const text = payload.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || '')
    .join('')
    .trim();

  if (!text) {
    const error = new Error('No food detected. Please upload a clearer image.');
    error.statusCode = 422;
    throw error;
  }

  return normalizeAiJson(text);
}

function normalizeAiJson(text) {
  const cleaned = text
    .replace(/^```json/i, '')
    .replace(/^```/, '')
    .replace(/```$/, '')
    .trim();
  const parsed = JSON.parse(extractJsonObject(cleaned));
  const foods = Array.isArray(parsed.foods) ? parsed.foods : [];

  if (!foods.length) {
    const error = new Error('No food detected. Please upload a clearer image.');
    error.statusCode = 422;
    throw error;
  }

  const normalizedFoods = foods.map((food) => ({
    name: food.name || 'Unknown food',
    portion: food.portion || 'Estimated serving',
    estimated_weight: food.estimated_weight || food.weight || '--',
    calories: Number(food.calories) || 0,
  }));

  const total = normalizedFoods.reduce((sum, food) => sum + food.calories, 0);

  return {
    foods: normalizedFoods,
    total_calories: Number(parsed.total_calories || parsed.totalCalories) || total,
    confidence: typeof parsed.confidence === 'number' ? parsed.confidence : null,
  };
}

function extractJsonObject(text) {
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');

  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('AI did not return valid JSON.');
  }

  return text.slice(firstBrace, lastBrace + 1);
}

function normalizeImage(image = '') {
  const match = String(image).match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);

  if (match) {
    return {
      mimeType: match[1],
      base64: match[2],
    };
  }

  return {
    mimeType: '',
    base64: String(image),
  };
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let body = '';

    request.on('data', (chunk) => {
      size += chunk.length;

      if (size > MAX_BODY_SIZE) {
        const error = new Error('Image is larger than 10MB.');
        error.statusCode = 413;
        reject(error);
        request.destroy();
        return;
      }

      body += chunk;
    });

    request.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch {
        const error = new Error('Invalid JSON request body.');
        error.statusCode = 400;
        reject(error);
      }
    });

    request.on('error', reject);
  });
}

function setCorsHeaders(response) {
  response.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
  response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(payload));
}
