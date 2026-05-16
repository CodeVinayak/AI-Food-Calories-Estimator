import './style.css';
import { aiEngine, MODEL_STATUS } from './ai-engine.js';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const SUPPORTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ANALYZE_ENDPOINT =
  import.meta.env.VITE_ANALYZE_ENDPOINT ||
  (import.meta.env.DEV ? 'http://localhost:8788/analyze-food' : '/analyze-food');

const MODELS = [
  {
    id: 'gemma4-e2b',
    label: 'Gemma 4 E2B',
    size: '2 GB',
    badge: 'Recommended',
    url: 'https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/main/gemma-4-E2B-it-web.task',
  },
  {
    id: 'gemma4-e4b',
    label: 'Gemma 4 E4B',
    size: '3 GB',
    badge: 'Best quality',
    url: 'https://huggingface.co/litert-community/gemma-4-E4B-it-litert-lm/resolve/main/gemma-4-E4B-it-web.task',
  },
];

const DEFAULT_MODEL_ID = 'gemma4-e2b';

const state = {
  file: null,
  imageDataUrl: '',
  result: null,
  status: 'idle',
  error: '',
};

document.querySelector('#app').innerHTML = `
  <main class="app-shell">
    <section class="hero" aria-labelledby="hero-title">
      <div class="hero__media" aria-hidden="true">
        <div class="plate">
          <span class="plate__rice"></span>
          <span class="plate__curry"></span>
          <span class="plate__greens"></span>
          <span class="plate__drink"></span>
        </div>
      </div>
      <div class="hero__copy">
        <p class="eyebrow">Gemma 4 Vision calorie estimator</p>
        <h1 id="hero-title">Estimate Food Calories Using AI</h1>
        <p class="hero__text">
          Upload a food image and instantly estimate calories with a clear food-wise breakdown.
        </p>
      </div>
    </section>

    <section class="workspace" aria-label="Food analysis workspace">
      <div class="upload-panel" id="upload-panel">
        <div class="panel-heading">
          <p class="eyebrow">Meal image</p>
          <h2>Upload food photo</h2>
        </div>

        <label class="drop-zone" id="drop-zone" for="food-input">
          <input id="food-input" type="file" accept="image/jpeg,image/png,image/webp" />
          <span class="drop-zone__icon" aria-hidden="true"></span>
          <span class="drop-zone__title">Drag and drop an image here</span>
          <span class="drop-zone__meta">JPG, PNG, or WEBP up to 10MB</span>
          <span class="button-like">Choose Image</span>
        </label>

        <div class="preview-card" id="preview-card" hidden>
          <img id="preview-image" alt="Uploaded meal preview" />
          <div class="preview-card__meta">
            <strong id="file-name"></strong>
            <span id="file-size"></span>
            <span class="preview-card__hint">Remove this image to upload another meal.</span>
          </div>
        </div>

        <div class="actions">
          <button class="button button--primary" id="analyze-button" type="button" disabled>
            Analyze Meal
          </button>
          <button class="button button--ghost" id="reset-button" type="button" disabled>
            Retry Upload
          </button>
        </div>

        <p class="message" id="message" role="status" aria-live="polite"></p>
      </div>

      <div class="results-panel" aria-live="polite">
        <div class="model-panel" aria-label="Gemma 4 local model setup">
          <div class="model-panel__top">
            <div>
              <p class="eyebrow">Gemma 4 setup</p>
              <h3>Install or upload local model</h3>
            </div>
            <span class="model-status-pill" id="model-status-pill">
              <span class="model-status-dot model-status-dot--idle" id="model-status-dot"></span>
              <span id="model-status-text">No model loaded</span>
            </span>
          </div>

          <div class="model-controls">
            <label class="field">
              <span>Model</span>
              <select id="model-select">
                ${MODELS.map(
                  (model) => `
                    <option value="${model.id}"${model.id === DEFAULT_MODEL_ID ? ' selected' : ''}>
                      ${model.label} - ${model.size} - ${model.badge}
                    </option>
                  `,
                ).join('')}
              </select>
            </label>

            <button class="button button--secondary" id="model-install-button" type="button">
              Install Gemma 4
            </button>
          </div>

          <label class="checkbox-row">
            <input type="checkbox" id="model-persist-check" />
            <span>Save model to local disk cache</span>
          </label>

          <div class="model-progress" id="model-progress" hidden>
            <div class="model-progress__bar">
              <span id="model-progress-bar"></span>
            </div>
            <span id="model-progress-label">Starting...</span>
          </div>

          <details class="advanced-model">
            <summary>Advanced: upload Gemma 4 or load from URL</summary>
            <div class="advanced-model__body">
              <input id="model-file-input" type="file" accept=".task,.bin,.tflite" hidden />
              <button class="button button--ghost" id="model-upload-button" type="button">
                Upload Gemma 4 File
              </button>
              <div class="url-row">
                <input id="model-url-input" type="url" placeholder="https://.../gemma-4-model.task" />
                <button class="button button--ghost" id="model-url-button" type="button">Load URL</button>
              </div>
            </div>
          </details>

          <p class="model-note">
            Local Gemma 4 runs in your browser for privacy. Image calorie analysis still uses the configured vision API when available.
          </p>
        </div>

        <div class="panel-heading">
          <p class="eyebrow">Calorie breakdown</p>
          <h2>Analysis results</h2>
        </div>

        <div class="loading-card" id="loading-card" hidden>
          <div class="loader" aria-hidden="true"></div>
          <strong>Analyzing your meal...</strong>
          <span>Typical response time is 3-10 seconds.</span>
        </div>

        <div class="empty-state" id="empty-state">
          <span class="empty-state__mark" aria-hidden="true"></span>
          <p>Your calorie table will appear here after analysis.</p>
        </div>

        <div class="result-content" id="result-content" hidden>
          <div class="summary-grid">
            <div class="summary-card">
              <span>Total Estimated Calories</span>
              <strong id="total-calories">0 kcal</strong>
            </div>
            <div class="summary-card">
              <span>Confidence Score</span>
              <strong id="confidence-score">--</strong>
            </div>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Food Item</th>
                  <th>Portion</th>
                  <th>Weight</th>
                  <th>Calories</th>
                </tr>
              </thead>
              <tbody id="food-table"></tbody>
            </table>
          </div>

          <p class="disclaimer" id="result-note">
            Calories are AI estimates and can vary by recipe, portion, and preparation method.
          </p>
        </div>
      </div>
    </section>
  </main>
`;

const input = document.querySelector('#food-input');
const dropZone = document.querySelector('#drop-zone');
const analyzeButton = document.querySelector('#analyze-button');
const resetButton = document.querySelector('#reset-button');
const previewCard = document.querySelector('#preview-card');
const previewImage = document.querySelector('#preview-image');
const fileName = document.querySelector('#file-name');
const fileSize = document.querySelector('#file-size');
const message = document.querySelector('#message');
const loadingCard = document.querySelector('#loading-card');
const emptyState = document.querySelector('#empty-state');
const resultContent = document.querySelector('#result-content');
const foodTable = document.querySelector('#food-table');
const totalCalories = document.querySelector('#total-calories');
const confidenceScore = document.querySelector('#confidence-score');
const resultNote = document.querySelector('#result-note');
const modelSelect = document.querySelector('#model-select');
const modelInstallButton = document.querySelector('#model-install-button');
const modelUploadButton = document.querySelector('#model-upload-button');
const modelFileInput = document.querySelector('#model-file-input');
const modelUrlInput = document.querySelector('#model-url-input');
const modelUrlButton = document.querySelector('#model-url-button');
const modelPersistCheck = document.querySelector('#model-persist-check');
const modelProgress = document.querySelector('#model-progress');
const modelProgressBar = document.querySelector('#model-progress-bar');
const modelProgressLabel = document.querySelector('#model-progress-label');
const modelStatusDot = document.querySelector('#model-status-dot');
const modelStatusText = document.querySelector('#model-status-text');

input.addEventListener('change', (event) => {
  const [file] = event.target.files;
  handleFile(file);
});

dropZone.addEventListener('dragover', (event) => {
  event.preventDefault();
  dropZone.classList.add('drop-zone--active');
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('drop-zone--active');
});

dropZone.addEventListener('drop', (event) => {
  event.preventDefault();
  dropZone.classList.remove('drop-zone--active');
  const [file] = event.dataTransfer.files;
  handleFile(file);
});

analyzeButton.addEventListener('click', analyzeMeal);
resetButton.addEventListener('click', resetUpload);
modelSelect.addEventListener('change', updateInstallButtonLabel);
modelInstallButton.addEventListener('click', installSelectedModel);
modelUploadButton.addEventListener('click', () => modelFileInput.click());
modelFileInput.addEventListener('change', uploadLocalModel);
modelUrlButton.addEventListener('click', loadModelFromUrl);

aiEngine.onStatusChange(updateModelStatus);
updateInstallButtonLabel();
updateModelStatus();

function handleFile(file) {
  clearResult();

  if (!file) {
    return;
  }

  const validationError = validateFile(file);
  if (validationError) {
    setError(validationError);
    input.value = '';
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    state.file = file;
    state.imageDataUrl = reader.result;
    state.status = 'ready';
    state.error = '';
    render();
  };
  reader.onerror = () => setError('Unable to read this image. Please try another file.');
  reader.readAsDataURL(file);
}

function validateFile(file) {
  if (!SUPPORTED_TYPES.includes(file.type)) {
    return 'Unsupported file format.';
  }

  if (file.size > MAX_FILE_SIZE) {
    return 'Image is larger than 10MB.';
  }

  return '';
}

async function analyzeMeal() {
  if (!state.file || state.status === 'loading') {
    return;
  }

  state.status = 'loading';
  state.error = '';
  state.result = null;
  render();

  try {
    const response = await fetch(ANALYZE_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: state.imageDataUrl,
        mimeType: state.file.type,
      }),
    });

    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(payload.error || 'AI service unavailable. Try again later.');
    }

    state.result = normalizeResult(payload);
    state.status = 'complete';
  } catch (error) {
    setError(error.message || 'AI service unavailable. Try again later.');
  }

  render();
}

function normalizeResult(payload) {
  const foods = Array.isArray(payload.foods) ? payload.foods : [];
  const normalizedFoods = foods.map((food) => ({
    name: food.name || 'Unknown food',
    portion: food.portion || 'Estimated serving',
    estimated_weight: food.estimated_weight || food.weight || '--',
    calories: Number(food.calories) || 0,
  }));

  const totalFromRows = normalizedFoods.reduce((sum, food) => sum + food.calories, 0);

  if (!normalizedFoods.length) {
    throw new Error('No food detected. Please upload a clearer image.');
  }

  return {
    foods: normalizedFoods,
    total_calories: Number(payload.total_calories || payload.totalCalories) || totalFromRows,
    confidence: typeof payload.confidence === 'number' ? payload.confidence : null,
  };
}

function resetUpload() {
  state.file = null;
  state.imageDataUrl = '';
  state.result = null;
  state.status = 'idle';
  state.error = '';
  input.value = '';
  render();
}

function clearResult() {
  state.result = null;
  state.status = 'idle';
  state.error = '';
  render();
}

function setError(error) {
  state.error = error;
  state.status = 'error';
  state.result = null;
  render();
}

function render() {
  const hasFile = Boolean(state.file);
  const isLoading = state.status === 'loading';
  const hasResult = Boolean(state.result);

  analyzeButton.disabled = !hasFile || isLoading;
  resetButton.disabled = !hasFile && !state.error;

  dropZone.hidden = hasFile;
  previewCard.hidden = !hasFile;
  if (hasFile) {
    previewImage.src = state.imageDataUrl;
    fileName.textContent = state.file.name;
    fileSize.textContent = formatBytes(state.file.size);
  }

  loadingCard.hidden = !isLoading;
  emptyState.hidden = isLoading || hasResult;
  resultContent.hidden = !hasResult;

  message.textContent = getMessage();
  message.classList.toggle('message--error', state.status === 'error');
  message.classList.toggle('message--success', state.status === 'complete');

  if (hasResult) {
    renderResult(state.result);
  }
}

function renderResult(result) {
  foodTable.innerHTML = result.foods
    .map(
      (food) => `
        <tr>
          <td>${escapeHtml(food.name)}</td>
          <td>${escapeHtml(food.portion)}</td>
          <td>${escapeHtml(food.estimated_weight)}</td>
          <td>${food.calories} kcal</td>
        </tr>
      `,
    )
    .join('');

  totalCalories.textContent = `${result.total_calories} kcal`;
  confidenceScore.textContent =
    typeof result.confidence === 'number' ? `${Math.round(result.confidence * 100)}%` : '--';
  resultNote.textContent =
    'Calories are AI estimates and can vary by recipe, portion, and preparation method.';
}

function getMessage() {
  if (state.status === 'loading') {
    return 'Analyzing your meal...';
  }

  if (state.error) {
    return state.error;
  }

  if (state.status === 'complete') {
    return 'Analysis complete.';
  }

  if (state.file) {
    return 'Image ready. Start analysis when you are ready.';
  }

  return '';
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

async function updateInstallButtonLabel() {
  const model = getSelectedModel();
  const filename = model.url.split('/').pop();
  const cached = await aiEngine.getCachedModel(filename);

  if (cached) {
    modelInstallButton.textContent = `Load ${model.label} from Local Disk`;
    modelPersistCheck.checked = true;
    return;
  }

  modelInstallButton.textContent = `Install ${model.label} (${model.size})`;
}

async function installSelectedModel() {
  const model = getSelectedModel();
  showModelProgress('Starting download...', 0);

  try {
    await aiEngine.downloadAndLoad(model.url, modelPersistCheck.checked, (received, total) => {
      if (total > 0) {
        const percent = Math.round((received / total) * 100);
        showModelProgress(
          `${formatBytes(received)} / ${formatBytes(total)} (${percent}%)`,
          percent,
        );
      } else {
        showModelProgress(`${formatBytes(received)} downloaded`, 35);
      }
    });

    hideModelProgress();
    updateInstallButtonLabel();
  } catch (error) {
    hideModelProgress();
    setError(`Gemma 4 install failed: ${error.message}`);
  }
}

async function uploadLocalModel(event) {
  const [file] = event.target.files;

  if (!file) {
    return;
  }

  showModelProgress(`Loading ${file.name}...`, 18);

  try {
    await aiEngine.loadModel(file);
    hideModelProgress();
  } catch (error) {
    hideModelProgress();
    setError(`Gemma 4 upload failed: ${error.message}`);
  }
}

async function loadModelFromUrl() {
  const url = modelUrlInput.value.trim();

  if (!url) {
    setError('Enter a Gemma 4 model URL first.');
    return;
  }

  showModelProgress('Loading model from URL...', 18);

  try {
    await aiEngine.loadModel(url);
    hideModelProgress();
  } catch (error) {
    hideModelProgress();
    setError(`Gemma 4 URL load failed: ${error.message}`);
  }
}

function getSelectedModel() {
  return MODELS.find((model) => model.id === modelSelect.value) || MODELS[0];
}

function showModelProgress(label, percent) {
  modelProgress.hidden = false;
  modelProgressLabel.textContent = label;
  modelProgressBar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
}

function hideModelProgress() {
  modelProgress.hidden = true;
  modelProgressBar.style.width = '0%';
}

function updateModelStatus() {
  modelStatusText.textContent = aiEngine.statusMessage;
  modelStatusDot.className = 'model-status-dot';

  switch (aiEngine.status) {
    case MODEL_STATUS.READY:
      modelStatusDot.classList.add('model-status-dot--ready');
      break;
    case MODEL_STATUS.DOWNLOADING:
    case MODEL_STATUS.LOADING:
    case MODEL_STATUS.GENERATING:
      modelStatusDot.classList.add('model-status-dot--loading');
      break;
    case MODEL_STATUS.ERROR:
      modelStatusDot.classList.add('model-status-dot--error');
      break;
    default:
      modelStatusDot.classList.add('model-status-dot--idle');
  }

  const isBusy = [MODEL_STATUS.DOWNLOADING, MODEL_STATUS.LOADING].includes(aiEngine.status);
  modelInstallButton.disabled = isBusy;
  modelUploadButton.disabled = isBusy;
  modelUrlButton.disabled = isBusy;
}

render();
