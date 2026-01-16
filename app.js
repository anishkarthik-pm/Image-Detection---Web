/**
 * Main Application
 * Orchestrates camera, detection worker, tracker, counter, renderer, and dashboard
 */

class ObjectDetectionApp {
    constructor() {
        // Module instances
        this.camera = null;
        this.worker = null;
        this.tracker = null;
        this.counter = null;
        this.labelRenderer = null;
        this.dashboard = null;

        // State
        this.isRunning = false;
        this.isModelLoaded = false;
        this.frameCount = 0;

        // Configuration
        this.config = {
            frameSkip: 2,           // Process every Nth frame (desktop: 2, mobile: 3-4)
            maxFPS: 30,             // Maximum FPS target
            workerPath: '/detection_worker.js',
            modelPath: '/web_model/model.json'
        };

        // Performance monitoring
        this.performanceMonitor = new PerformanceMonitor();
        this.fpsCounter = new FPSCounter();

        // Detection state
        this.pendingDetection = false;
        this.lastDetectionTime = 0;

        // DOM elements
        this.elements = {
            startBtn: document.getElementById('startBtn'),
            stopBtn: document.getElementById('stopBtn'),
            resetBtn: document.getElementById('resetBtn'),
            exportBtn: document.getElementById('exportBtn'),
            installBtn: document.getElementById('installBtn')
        };
    }

    /**
     * Initializes the application
     */
    async init() {
        try {
            console.log('Initializing Object Detection App...');

            showLoading('Initializing application...');

            // Check browser capabilities
            this.checkBrowserSupport();

            // Detect device type and adjust frame skip
            this.optimizeForDevice();

            // Initialize modules
            await this.initializeModules();

            // Setup event listeners
            this.setupEventListeners();

            // Register service worker for PWA
            this.registerServiceWorker();

            // Setup PWA install prompt
            this.setupPWAInstall();

            // Load AI model
            await this.loadModel();

            // Update UI
            hideLoading();
            this.dashboard.updateStatus('ready', 'Ready to detect');
            this.elements.startBtn.disabled = false;

            console.log('App initialized successfully');
            showSuccess('App ready! Click "Start Detection" to begin.');

        } catch (error) {
            console.error('Initialization failed:', error);
            hideLoading();
            showError(`Initialization failed: ${error.message}`);
            this.dashboard.showError(`Failed to initialize: ${error.message}`);
        }
    }

    /**
     * Checks if browser supports required features
     */
    checkBrowserSupport() {
        const capabilities = checkBrowserCapabilities();

        console.log('Browser capabilities:', capabilities);

        if (!capabilities.webrtc) {
            throw new Error('WebRTC not supported. Camera access unavailable.');
        }

        if (!capabilities.webworker) {
            throw new Error('Web Workers not supported. Cannot run inference.');
        }

        if (!capabilities.webgl) {
            console.warn('WebGL not available. Performance may be slower.');
        }
    }

    /**
     * Optimizes configuration based on device type
     */
    optimizeForDevice() {
        const deviceType = getDeviceType();
        console.log('Device type:', deviceType);

        if (deviceType === 'mobile') {
            this.config.frameSkip = 3; // Process every 3rd frame on mobile
            this.config.maxFPS = 20;
        } else {
            this.config.frameSkip = 2; // Process every 2nd frame on desktop
            this.config.maxFPS = 30;
        }

        console.log('Configuration optimized for', deviceType);
    }

    /**
     * Initializes all modules
     */
    async initializeModules() {
        // Initialize camera
        this.camera = new CameraManager('videoElement');

        // Initialize tracker
        this.tracker = new ObjectTracker({
            maxAge: 30,
            iouThreshold: 0.3,
            minConfidence: 0.3
        });

        // Initialize counter
        this.counter = new ObjectCounter();

        // Initialize label renderer
        this.labelRenderer = new LabelRenderer('overlayCanvas');

        // Initialize dashboard
        this.dashboard = new Dashboard();

        // Initialize Web Worker for detection
        this.worker = new Worker(this.config.workerPath);
        this.worker.onmessage = this.handleWorkerMessage.bind(this);
        this.worker.onerror = (error) => {
            console.error('Worker error:', error);
            showError('Detection worker error. Please refresh the page.');
        };

        console.log('All modules initialized');
    }

    /**
     * Sets up event listeners for UI controls
     */
    setupEventListeners() {
        // Start button
        this.elements.startBtn.addEventListener('click', () => {
            this.start();
        });

        // Stop button
        this.elements.stopBtn.addEventListener('click', () => {
            this.stop();
        });

        // Reset button
        this.elements.resetBtn.addEventListener('click', () => {
            this.reset();
        });

        // Export button
        this.elements.exportBtn.addEventListener('click', () => {
            this.exportData();
        });

        // Window resize handler
        window.addEventListener('resize', debounce(() => {
            this.handleResize();
        }, 250));
    }

    /**
     * Loads the AI model in the worker
     */
    async loadModel() {
        return new Promise((resolve, reject) => {
            console.log('Loading AI model...');
            updateLoadingProgress(0);
            showLoading('Loading AI model...');

            // Set up progress handler
            const progressHandler = (e) => {
                if (e.data.type === 'LOAD_PROGRESS') {
                    updateLoadingProgress(e.data.progress);
                    showLoading(`Loading AI model... ${(e.data.progress * 100).toFixed(0)}%`);
                }
            };

            // Set up completion handler
            const completionHandler = (e) => {
                if (e.data.type === 'MODEL_LOADED') {
                    this.worker.removeEventListener('message', progressHandler);
                    this.worker.removeEventListener('message', completionHandler);
                    this.isModelLoaded = true;
                    console.log('Model loaded successfully');
                    console.log('Backend:', e.data.backend);
                    resolve();
                } else if (e.data.type === 'ERROR') {
                    this.worker.removeEventListener('message', progressHandler);
                    this.worker.removeEventListener('message', completionHandler);
                    reject(new Error(e.data.error));
                }
            };

            this.worker.addEventListener('message', progressHandler);
            this.worker.addEventListener('message', completionHandler);

            // Request model loading
            this.worker.postMessage({
                type: 'LOAD_MODEL',
                modelPath: this.config.modelPath
            });

            // Timeout after 60 seconds
            setTimeout(() => {
                if (!this.isModelLoaded) {
                    reject(new Error('Model loading timeout'));
                }
            }, 60000);
        });
    }

    /**
     * Starts object detection
     */
    async start() {
        try {
            console.log('Starting detection...');

            this.dashboard.updateStatus('loading', 'Starting camera...');

            // Start camera
            const dimensions = await this.camera.start();
            console.log('Camera started:', dimensions);

            // Resize canvas to match video
            this.labelRenderer.resize(dimensions.width, dimensions.height);

            // Update UI
            this.dashboard.updateResolution(dimensions.width, dimensions.height);

            // Update button states
            this.elements.startBtn.disabled = true;
            this.elements.stopBtn.disabled = false;

            // Start detection loop
            this.isRunning = true;
            this.frameCount = 0;
            this.dashboard.updateStatus('active', 'Detecting objects');

            // Begin processing
            this.processFrame();

            showSuccess('Detection started');

        } catch (error) {
            console.error('Failed to start:', error);
            showError(error.message);
            this.dashboard.showError(error.message);

            // Reset button states
            this.elements.startBtn.disabled = false;
            this.elements.stopBtn.disabled = true;
        }
    }

    /**
     * Stops object detection
     */
    stop() {
        console.log('Stopping detection...');

        this.isRunning = false;

        // Stop camera
        this.camera.stop();

        // Clear canvas
        this.labelRenderer.clear();

        // Update UI
        this.dashboard.updateStatus('ready', 'Stopped');
        this.elements.startBtn.disabled = false;
        this.elements.stopBtn.disabled = true;

        showSuccess('Detection stopped');
    }

    /**
     * Resets counters and history
     */
    reset() {
        console.log('Resetting...');

        // Reset modules
        this.tracker.reset();
        this.counter.reset();
        this.dashboard.reset();
        this.labelRenderer.clear();

        // Reset performance monitoring
        this.fpsCounter.reset();
        this.performanceMonitor.reset();

        showSuccess('Counters and history reset');
    }

    /**
     * Main processing loop (runs every frame)
     */
    processFrame() {
        if (!this.isRunning) return;

        this.frameCount++;
        this.fpsCounter.tick();

        // Frame skipping for performance
        if (this.frameCount % this.config.frameSkip === 0 && !this.pendingDetection) {
            this.captureAndDetect();
        }

        // Continue loop
        requestAnimationFrame(() => this.processFrame());
    }

    /**
     * Captures frame and sends to worker for detection
     */
    captureAndDetect() {
        try {
            const startCapture = performance.now();

            // Capture frame from camera
            const imageData = this.camera.captureFrame();

            const captureTime = performance.now() - startCapture;
            this.performanceMonitor.record('frameCapture', captureTime);

            // Send to worker (transfer ownership for zero-copy)
            this.pendingDetection = true;
            this.worker.postMessage({
                type: 'DETECT',
                imageData: imageData,
                timestamp: Date.now()
            }, [imageData.data.buffer]);

        } catch (error) {
            console.error('Frame capture failed:', error);
            this.pendingDetection = false;
        }
    }

    /**
     * Handles messages from detection worker
     */
    handleWorkerMessage(event) {
        const { type, data, error } = event.data;

        switch (type) {
            case 'DETECTION_RESULT':
                this.handleDetectionResult(data);
                break;

            case 'ERROR':
                console.error('Worker error:', error);
                this.pendingDetection = false;
                break;

            case 'LOAD_PROGRESS':
                // Handled in loadModel()
                break;

            case 'MODEL_LOADED':
                // Handled in loadModel()
                break;

            default:
                console.warn('Unknown worker message type:', type);
        }
    }

    /**
     * Handles detection results from worker
     */
    handleDetectionResult(data) {
        this.pendingDetection = false;

        const { detections, inferenceTime, timestamp } = data;

        const startProcessing = performance.now();

        // Record inference time
        this.performanceMonitor.record('inference', inferenceTime);

        // Update tracker with new detections
        const trackedObjects = this.tracker.update(detections);

        // Update counter
        const countUpdate = this.counter.update(trackedObjects);

        // Render bounding boxes and labels
        this.labelRenderer.render(trackedObjects);

        // Update dashboard
        this.dashboard.update({
            trackedObjects,
            countUpdate,
            inferenceTime
        });

        const processingTime = performance.now() - startProcessing;
        this.performanceMonitor.record('rendering', processingTime);

        this.lastDetectionTime = timestamp;
    }

    /**
     * Exports detection data as CSV
     */
    exportData() {
        try {
            this.dashboard.exportCSV(this.counter);
        } catch (error) {
            console.error('Export failed:', error);
            showError('Export failed: ' + error.message);
        }
    }

    /**
     * Handles window resize
     */
    handleResize() {
        if (this.camera && this.camera.isReady()) {
            const dimensions = this.camera.getDimensions();
            this.labelRenderer.resize(dimensions.width, dimensions.height);
        }
    }

    /**
     * Registers service worker for PWA functionality
     */
    registerServiceWorker() {
        if ('serviceWorker' in navigator) {
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('/sw.js')
                    .then(registration => {
                        console.log('Service Worker registered:', registration);
                    })
                    .catch(error => {
                        console.warn('Service Worker registration failed:', error);
                    });
            });
        }
    }

    /**
     * Sets up PWA install prompt
     */
    setupPWAInstall() {
        let deferredPrompt = null;

        window.addEventListener('beforeinstallprompt', (e) => {
            // Prevent default install prompt
            e.preventDefault();
            deferredPrompt = e;

            // Show custom install button
            if (this.elements.installBtn) {
                this.elements.installBtn.style.display = 'block';

                this.elements.installBtn.addEventListener('click', async () => {
                    if (deferredPrompt) {
                        deferredPrompt.prompt();

                        const { outcome } = await deferredPrompt.userChoice;

                        if (outcome === 'accepted') {
                            console.log('PWA installed');
                            showSuccess('App installed successfully!');
                        }

                        deferredPrompt = null;
                        this.elements.installBtn.style.display = 'none';
                    }
                });
            }
        });

        // Handle successful installation
        window.addEventListener('appinstalled', () => {
            console.log('PWA installed');
            deferredPrompt = null;
            if (this.elements.installBtn) {
                this.elements.installBtn.style.display = 'none';
            }
        });
    }

    /**
     * Gets application statistics
     */
    getStats() {
        return {
            frameCount: this.frameCount,
            isRunning: this.isRunning,
            fps: this.fpsCounter.getFPS(),
            performance: this.performanceMonitor.getAllStats(),
            tracker: this.tracker.getStats(),
            counter: this.counter.getSummary()
        };
    }
}

// Initialize app when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}

async function initApp() {
    const app = new ObjectDetectionApp();

    try {
        await app.init();
    } catch (error) {
        console.error('App initialization failed:', error);
        showError(`Failed to initialize app: ${error.message}`);
    }

    // Make app available globally for debugging
    window.app = app;
}
