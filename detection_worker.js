/**
 * Detection Worker
 * Runs TensorFlow.js inference in a Web Worker for non-blocking detection
 * Handles model loading, preprocessing, inference, and post-processing
 */

// Import TensorFlow.js
importScripts('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.15.0/dist/tf.min.js');

// Model and configuration
let model = null;
let isModelLoaded = false;
let modelInputSize = 416; // YOLO default input size

// Target classes (fruits and vegetables)
const CLASS_NAMES = ['apple', 'banana', 'tomato', 'onion', 'potato'];

// Detection thresholds
const CONFIDENCE_THRESHOLD = 0.3;
const IOU_THRESHOLD = 0.4;
const MAX_DETECTIONS = 50;

console.log('[Worker] Detection worker initialized');

/**
 * Message handler for communication with main thread
 */
self.addEventListener('message', async (event) => {
    const { type, imageData, timestamp, modelPath } = event.data;

    try {
        switch (type) {
            case 'LOAD_MODEL':
                await loadModel(modelPath || '/web_model/model.json');
                break;

            case 'DETECT':
                await performDetection(imageData, timestamp);
                break;

            case 'GET_STATUS':
                sendStatus();
                break;

            default:
                console.warn('[Worker] Unknown message type:', type);
        }
    } catch (error) {
        console.error('[Worker] Error handling message:', error);
        postMessage({
            type: 'ERROR',
            error: error.message,
            stack: error.stack
        });
    }
});

/**
 * Loads the TensorFlow.js model
 * @param {string} modelPath - Path to model.json
 */
async function loadModel(modelPath) {
    try {
        console.log('[Worker] Loading model from:', modelPath);

        // Initialize TensorFlow.js backend
        const backend = await initializeBackend();
        console.log('[Worker] Using backend:', backend);

        // Load the model
        model = await tf.loadGraphModel(modelPath, {
            onProgress: (fraction) => {
                postMessage({
                    type: 'LOAD_PROGRESS',
                    progress: fraction
                });
            }
        });

        console.log('[Worker] Model loaded successfully');
        console.log('[Worker] Model inputs:', model.inputs);
        console.log('[Worker] Model outputs:', model.outputs);

        // Determine input size from model
        const inputShape = model.inputs[0].shape;
        if (inputShape && inputShape.length >= 3) {
            modelInputSize = inputShape[1] || 416;
        }

        console.log('[Worker] Model input size:', modelInputSize);

        // Warmup inference
        await warmupModel();

        isModelLoaded = true;

        postMessage({
            type: 'MODEL_LOADED',
            backend: tf.getBackend(),
            inputSize: modelInputSize
        });

    } catch (error) {
        console.error('[Worker] Model loading failed:', error);
        postMessage({
            type: 'ERROR',
            error: `Model loading failed: ${error.message}`
        });
        throw error;
    }
}

/**
 * Initializes TensorFlow.js backend (tries WebGL first, then WASM)
 * @returns {Promise<string>} Backend name
 */
async function initializeBackend() {
    // Try WebGL first (fastest for inference)
    try {
        await tf.setBackend('webgl');
        await tf.ready();
        console.log('[Worker] WebGL backend initialized');
        return 'webgl';
    } catch (e) {
        console.warn('[Worker] WebGL not available:', e.message);
    }

    // Fallback to WASM
    try {
        await tf.setBackend('wasm');
        await tf.ready();
        console.log('[Worker] WASM backend initialized');
        return 'wasm';
    } catch (e) {
        console.error('[Worker] WASM backend failed:', e.message);
        throw new Error('No suitable TensorFlow.js backend available');
    }
}

/**
 * Warms up the model with a dummy inference
 */
async function warmupModel() {
    console.log('[Worker] Warming up model...');

    const warmupStart = performance.now();

    // Create dummy input
    const dummyInput = tf.zeros([1, modelInputSize, modelInputSize, 3]);

    try {
        const prediction = await model.executeAsync(dummyInput);

        // Dispose prediction tensors
        if (Array.isArray(prediction)) {
            prediction.forEach(t => t.dispose());
        } else {
            prediction.dispose();
        }

        const warmupTime = performance.now() - warmupStart;
        console.log(`[Worker] Warmup complete: ${warmupTime.toFixed(2)}ms`);

    } finally {
        dummyInput.dispose();
    }
}

/**
 * Performs object detection on an image
 * @param {ImageData} imageData - Image data from camera
 * @param {number} timestamp - Timestamp of the frame
 */
async function performDetection(imageData, timestamp) {
    if (!isModelLoaded) {
        postMessage({
            type: 'ERROR',
            error: 'Model not loaded yet'
        });
        return;
    }

    const startTime = performance.now();

    try {
        // Convert ImageData to tensor
        const imageTensor = imageDataToTensor(imageData);

        // Run inference
        const predictions = await model.executeAsync(imageTensor);

        // Post-process predictions
        const detections = await postProcess(predictions, imageData.width, imageData.height);

        // Clean up tensors
        imageTensor.dispose();
        if (Array.isArray(predictions)) {
            predictions.forEach(t => t.dispose());
        } else {
            predictions.dispose();
        }

        const inferenceTime = performance.now() - startTime;

        // Send results back to main thread
        postMessage({
            type: 'DETECTION_RESULT',
            data: {
                detections,
                inferenceTime,
                timestamp
            }
        });

    } catch (error) {
        console.error('[Worker] Detection failed:', error);
        postMessage({
            type: 'ERROR',
            error: `Detection failed: ${error.message}`
        });
    }
}

/**
 * Converts ImageData to TensorFlow.js tensor
 * @param {ImageData} imageData - Input image data
 * @returns {tf.Tensor} Preprocessed tensor
 */
function imageDataToTensor(imageData) {
    return tf.tidy(() => {
        const { width, height, data } = imageData;

        // Create tensor from pixel data
        // Note: fromPixels expects Uint8Array or similar
        const tensor = tf.browser.fromPixels({
            data: new Uint8Array(data.buffer),
            width,
            height
        }, 3); // 3 channels (RGB)

        // Resize to model input size
        const resized = tf.image.resizeBilinear(tensor, [modelInputSize, modelInputSize]);

        // Normalize to [0, 1]
        const normalized = resized.div(255.0);

        // Add batch dimension [1, height, width, 3]
        const batched = normalized.expandDims(0);

        return batched;
    });
}

/**
 * Post-processes model predictions into detections
 * @param {tf.Tensor|Array} predictions - Model output
 * @param {number} originalWidth - Original image width
 * @param {number} originalHeight - Original image height
 * @returns {Promise<Array>} Array of detections
 */
async function postProcess(predictions, originalWidth, originalHeight) {
    // Handle different YOLO output formats
    // This is a simplified version - actual implementation depends on model architecture

    let predictionTensor;

    if (Array.isArray(predictions)) {
        // Multiple outputs - use first one
        predictionTensor = predictions[0];
    } else {
        predictionTensor = predictions;
    }

    // Get prediction data
    const predData = await predictionTensor.array();

    // Parse predictions based on shape
    // Common YOLO format: [batch, num_detections, 5 + num_classes]
    // where each detection is [x, y, w, h, confidence, class_scores...]

    const detections = [];

    try {
        // Assuming shape is [1, N, features] or [1, grid, grid, anchors, features]
        const shape = predictionTensor.shape;

        if (shape.length === 3) {
            // Format: [batch, num_detections, features]
            const batch = predData[0];

            for (let i = 0; i < batch.length; i++) {
                const detection = batch[i];

                // Extract values (format depends on model)
                // Typical YOLO format: [x, y, w, h, objectness, class1, class2, ...]

                let x, y, w, h, confidence, classScores;

                if (detection.length === 85) {
                    // COCO format (80 classes + 5)
                    [x, y, w, h, confidence, ...classScores] = detection;
                } else if (detection.length >= 5 + CLASS_NAMES.length) {
                    // Custom format with our classes
                    [x, y, w, h, confidence, ...classScores] = detection;
                } else {
                    // Try to parse anyway
                    x = detection[0];
                    y = detection[1];
                    w = detection[2];
                    h = detection[3];
                    confidence = detection[4];
                    classScores = detection.slice(5);
                }

                // Check confidence threshold
                if (confidence < CONFIDENCE_THRESHOLD) continue;

                // Get best class
                const classId = argMax(classScores);
                const classScore = classScores[classId];
                const finalScore = confidence * classScore;

                if (finalScore < CONFIDENCE_THRESHOLD) continue;

                // Map class ID to class name
                const className = classId < CLASS_NAMES.length
                    ? CLASS_NAMES[classId]
                    : `class_${classId}`;

                // Convert normalized coordinates to pixel coordinates
                const bbox = {
                    x: (x - w / 2) * originalWidth / modelInputSize,
                    y: (y - h / 2) * originalHeight / modelInputSize,
                    width: w * originalWidth / modelInputSize,
                    height: h * originalHeight / modelInputSize
                };

                detections.push({
                    className,
                    classId,
                    score: finalScore,
                    bbox
                });
            }
        }

    } catch (error) {
        console.error('[Worker] Post-processing error:', error);
    }

    // Apply Non-Maximum Suppression
    const filteredDetections = await applyNMS(detections);

    return filteredDetections;
}

/**
 * Applies Non-Maximum Suppression to remove duplicate detections
 * @param {Array} detections - Array of detections
 * @returns {Promise<Array>} Filtered detections
 */
async function applyNMS(detections) {
    if (detections.length === 0) return [];

    // Group by class
    const detectionsByClass = {};
    for (const det of detections) {
        if (!detectionsByClass[det.className]) {
            detectionsByClass[det.className] = [];
        }
        detectionsByClass[det.className].push(det);
    }

    const finalDetections = [];

    // Apply NMS per class
    for (const [className, dets] of Object.entries(detectionsByClass)) {
        // Sort by confidence
        dets.sort((a, b) => b.score - a.score);

        // Convert to tensors for NMS
        const boxes = dets.map(d => [
            d.bbox.y,
            d.bbox.x,
            d.bbox.y + d.bbox.height,
            d.bbox.x + d.bbox.width
        ]);

        const scores = dets.map(d => d.score);

        try {
            const boxesTensor = tf.tensor2d(boxes);
            const scoresTensor = tf.tensor1d(scores);

            const indices = await tf.image.nonMaxSuppressionAsync(
                boxesTensor,
                scoresTensor,
                MAX_DETECTIONS,
                IOU_THRESHOLD,
                CONFIDENCE_THRESHOLD
            );

            const selectedIndices = await indices.data();

            for (const idx of selectedIndices) {
                finalDetections.push(dets[idx]);
            }

            boxesTensor.dispose();
            scoresTensor.dispose();
            indices.dispose();

        } catch (error) {
            console.error('[Worker] NMS error:', error);
            // Fallback: take top N detections
            finalDetections.push(...dets.slice(0, MAX_DETECTIONS));
        }
    }

    return finalDetections;
}

/**
 * Gets index of maximum value in array
 * @param {Array} array - Input array
 * @returns {number} Index of max value
 */
function argMax(array) {
    if (!array || array.length === 0) return 0;
    return array.reduce((maxIdx, val, idx, arr) =>
        val > arr[maxIdx] ? idx : maxIdx, 0);
}

/**
 * Sends current status to main thread
 */
function sendStatus() {
    postMessage({
        type: 'STATUS',
        data: {
            modelLoaded: isModelLoaded,
            backend: isModelLoaded ? tf.getBackend() : null,
            memoryInfo: isModelLoaded ? tf.memory() : null
        }
    });
}

// Error handler
self.addEventListener('error', (event) => {
    console.error('[Worker] Uncaught error:', event.error);
    postMessage({
        type: 'ERROR',
        error: event.error.message
    });
});

console.log('[Worker] Detection worker ready');
