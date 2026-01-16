/**
 * Utility Functions
 * Shared helper functions used throughout the app
 */

// ===================================
// File Download Utility
// ===================================

/**
 * Downloads content as a file
 * @param {string} content - File content
 * @param {string} filename - Desired filename
 * @param {string} mimeType - MIME type (e.g., 'text/csv')
 */
function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

// ===================================
// Toast Notifications
// ===================================

/**
 * Shows an error toast message
 * @param {string} message - Error message to display
 * @param {number} duration - Duration in ms (default: 5000)
 */
function showError(message, duration = 5000) {
    const toast = document.getElementById('errorToast');
    toast.textContent = message;
    toast.style.display = 'block';

    setTimeout(() => {
        toast.style.display = 'none';
    }, duration);
}

/**
 * Shows a success toast message
 * @param {string} message - Success message to display
 * @param {number} duration - Duration in ms (default: 3000)
 */
function showSuccess(message, duration = 3000) {
    const toast = document.getElementById('successToast');
    toast.textContent = message;
    toast.style.display = 'block';

    setTimeout(() => {
        toast.style.display = 'none';
    }, duration);
}

// ===================================
// FPS Counter
// ===================================

/**
 * Calculates and tracks FPS (frames per second)
 */
class FPSCounter {
    constructor(windowSize = 30) {
        this.times = [];
        this.windowSize = windowSize;
    }

    /**
     * Records a frame timestamp
     */
    tick() {
        const now = performance.now();
        this.times.push(now);

        if (this.times.length > this.windowSize) {
            this.times.shift();
        }
    }

    /**
     * Gets current FPS
     * @returns {number} Frames per second
     */
    getFPS() {
        if (this.times.length < 2) return 0;

        const elapsed = this.times[this.times.length - 1] - this.times[0];
        return (this.times.length - 1) / (elapsed / 1000);
    }

    /**
     * Resets the counter
     */
    reset() {
        this.times = [];
    }
}

// ===================================
// Performance Monitor
// ===================================

/**
 * Monitors and tracks performance metrics
 */
class PerformanceMonitor {
    constructor() {
        this.metrics = {
            inference: [],
            frameCapture: [],
            rendering: [],
            tracking: []
        };
    }

    /**
     * Records a metric value
     * @param {string} metric - Metric name
     * @param {number} value - Metric value (usually in ms)
     */
    record(metric, value) {
        if (!this.metrics[metric]) {
            this.metrics[metric] = [];
        }
        this.metrics[metric].push(value);

        // Keep only last 100 measurements
        if (this.metrics[metric].length > 100) {
            this.metrics[metric].shift();
        }
    }

    /**
     * Gets average value for a metric
     * @param {string} metric - Metric name
     * @returns {number} Average value
     */
    getAverage(metric) {
        const values = this.metrics[metric];
        if (!values || values.length === 0) return 0;
        return values.reduce((a, b) => a + b, 0) / values.length;
    }

    /**
     * Gets statistics for a metric
     * @param {string} metric - Metric name
     * @returns {Object} Stats object with min, max, avg
     */
    getStats(metric) {
        const values = this.metrics[metric];
        if (!values || values.length === 0) {
            return { avg: 0, min: 0, max: 0 };
        }

        return {
            avg: this.getAverage(metric),
            min: Math.min(...values),
            max: Math.max(...values)
        };
    }

    /**
     * Gets all statistics
     * @returns {Object} All stats
     */
    getAllStats() {
        const stats = {};
        for (const key of Object.keys(this.metrics)) {
            stats[key] = this.getStats(key);
        }
        return stats;
    }

    /**
     * Resets all metrics
     */
    reset() {
        for (const key of Object.keys(this.metrics)) {
            this.metrics[key] = [];
        }
    }
}

// ===================================
// DOM Utilities
// ===================================

/**
 * Safely gets element by ID with error handling
 * @param {string} id - Element ID
 * @returns {HTMLElement|null} Element or null
 */
function getElement(id) {
    const element = document.getElementById(id);
    if (!element) {
        console.warn(`Element with ID '${id}' not found`);
    }
    return element;
}

/**
 * Updates text content of an element
 * @param {string} id - Element ID
 * @param {string} text - Text content
 */
function updateText(id, text) {
    const element = getElement(id);
    if (element) {
        element.textContent = text;
    }
}

/**
 * Updates HTML content of an element
 * @param {string} id - Element ID
 * @param {string} html - HTML content
 */
function updateHTML(id, html) {
    const element = getElement(id);
    if (element) {
        element.innerHTML = html;
    }
}

/**
 * Toggles element visibility
 * @param {string} id - Element ID
 * @param {boolean} show - Whether to show or hide
 */
function toggleElement(id, show) {
    const element = getElement(id);
    if (element) {
        element.style.display = show ? 'block' : 'none';
    }
}

// ===================================
// Math Utilities
// ===================================

/**
 * Clamps a value between min and max
 * @param {number} value - Value to clamp
 * @param {number} min - Minimum value
 * @param {number} max - Maximum value
 * @returns {number} Clamped value
 */
function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

/**
 * Linear interpolation
 * @param {number} a - Start value
 * @param {number} b - End value
 * @param {number} t - Interpolation factor (0-1)
 * @returns {number} Interpolated value
 */
function lerp(a, b, t) {
    return a + (b - a) * t;
}

/**
 * Maps a value from one range to another
 * @param {number} value - Input value
 * @param {number} inMin - Input range minimum
 * @param {number} inMax - Input range maximum
 * @param {number} outMin - Output range minimum
 * @param {number} outMax - Output range maximum
 * @returns {number} Mapped value
 */
function mapRange(value, inMin, inMax, outMin, outMax) {
    return ((value - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin;
}

// ===================================
// Array Utilities
// ===================================

/**
 * Gets the index of maximum value in array
 * @param {number[]} array - Input array
 * @returns {number} Index of max value
 */
function argMax(array) {
    if (!array || array.length === 0) return -1;
    return array.reduce((maxIdx, val, idx, arr) =>
        val > arr[maxIdx] ? idx : maxIdx, 0);
}

/**
 * Gets the index of minimum value in array
 * @param {number[]} array - Input array
 * @returns {number} Index of min value
 */
function argMin(array) {
    if (!array || array.length === 0) return -1;
    return array.reduce((minIdx, val, idx, arr) =>
        val < arr[minIdx] ? idx : minIdx, 0);
}

// ===================================
// Timing Utilities
// ===================================

/**
 * Creates a debounced function
 * @param {Function} func - Function to debounce
 * @param {number} wait - Wait time in ms
 * @returns {Function} Debounced function
 */
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

/**
 * Creates a throttled function
 * @param {Function} func - Function to throttle
 * @param {number} limit - Time limit in ms
 * @returns {Function} Throttled function
 */
function throttle(func, limit) {
    let inThrottle;
    return function(...args) {
        if (!inThrottle) {
            func.apply(this, args);
            inThrottle = true;
            setTimeout(() => inThrottle = false, limit);
        }
    };
}

/**
 * Formats timestamp to readable string
 * @param {Date} date - Date object
 * @returns {string} Formatted time string
 */
function formatTime(date) {
    return date.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
}

/**
 * Formats date to ISO string
 * @param {Date} date - Date object
 * @returns {string} ISO string
 */
function formatDate(date) {
    return date.toISOString();
}

// ===================================
// Color Utilities
// ===================================

/**
 * Converts HSL to RGB
 * @param {number} h - Hue (0-360)
 * @param {number} s - Saturation (0-1)
 * @param {number} l - Lightness (0-1)
 * @returns {Object} RGB object {r, g, b} (0-255)
 */
function hslToRgb(h, s, l) {
    h = h / 360;
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;

    const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1/6) return p + (q - p) * 6 * t;
        if (t < 1/2) return q;
        if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
        return p;
    };

    return {
        r: Math.round(hue2rgb(p, q, h + 1/3) * 255),
        g: Math.round(hue2rgb(p, q, h) * 255),
        b: Math.round(hue2rgb(p, q, h - 1/3) * 255)
    };
}

/**
 * Generates a color based on string hash (for consistent colors per class)
 * @param {string} str - Input string
 * @returns {string} RGB color string
 */
function stringToColor(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }

    const hue = hash % 360;
    const rgb = hslToRgb(hue, 0.7, 0.6);
    return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
}

// ===================================
// Error Handling
// ===================================

/**
 * Global error handler setup
 */
function setupErrorHandling() {
    window.addEventListener('error', (event) => {
        console.error('Global error:', event.error);
        showError('An error occurred. Please refresh the page.');
    });

    window.addEventListener('unhandledrejection', (event) => {
        console.error('Unhandled promise rejection:', event.reason);
        showError('An unexpected error occurred.');
    });
}

// ===================================
// Loading Overlay
// ===================================

/**
 * Shows loading overlay
 * @param {string} text - Loading text
 */
function showLoading(text = 'Loading...') {
    const overlay = getElement('loadingOverlay');
    const loadingText = getElement('loadingText');
    if (overlay) overlay.style.display = 'flex';
    if (loadingText) loadingText.textContent = text;
}

/**
 * Hides loading overlay
 */
function hideLoading() {
    const overlay = getElement('loadingOverlay');
    if (overlay) {
        overlay.classList.add('fade-out');
        setTimeout(() => {
            overlay.style.display = 'none';
            overlay.classList.remove('fade-out');
        }, 300);
    }
}

/**
 * Updates loading progress
 * @param {number} progress - Progress (0-1)
 */
function updateLoadingProgress(progress) {
    const progressBar = getElement('loadingProgress');
    if (progressBar) {
        progressBar.style.width = `${progress * 100}%`;
    }
}

// ===================================
// Browser Capability Detection
// ===================================

/**
 * Checks if browser supports required features
 * @returns {Object} Capability check results
 */
function checkBrowserCapabilities() {
    return {
        webrtc: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
        webgl: (() => {
            try {
                const canvas = document.createElement('canvas');
                return !!(canvas.getContext('webgl') || canvas.getContext('experimental-webgl'));
            } catch(e) {
                return false;
            }
        })(),
        webworker: typeof Worker !== 'undefined',
        serviceworker: 'serviceWorker' in navigator,
        indexeddb: 'indexedDB' in window
    };
}

/**
 * Gets device type based on screen size and user agent
 * @returns {string} Device type: 'mobile', 'tablet', or 'desktop'
 */
function getDeviceType() {
    const width = window.innerWidth;
    const userAgent = navigator.userAgent.toLowerCase();

    if (width <= 768 || /mobile|android|iphone|ipad|ipod/.test(userAgent)) {
        return 'mobile';
    } else if (width <= 1024) {
        return 'tablet';
    } else {
        return 'desktop';
    }
}

// Initialize error handling on load
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupErrorHandling);
} else {
    setupErrorHandling();
}
