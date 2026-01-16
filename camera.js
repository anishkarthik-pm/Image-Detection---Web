/**
 * Camera Manager
 * Handles WebRTC camera access, video streaming, and frame capture
 */

class CameraManager {
    constructor(videoElementId) {
        this.video = document.getElementById(videoElementId);
        this.stream = null;
        this.isActive = false;

        // Create off-screen canvas for frame capture
        this.captureCanvas = document.createElement('canvas');
        this.captureCtx = this.captureCanvas.getContext('2d', {
            willReadFrequently: true,
            alpha: false
        });

        // Camera configuration
        this.config = {
            width: 1280,
            height: 720,
            facingMode: 'environment', // Prefer back camera on mobile
            frameRate: 30
        };
    }

    /**
     * Starts the camera stream
     * @param {Object} customConstraints - Optional custom constraints
     * @returns {Promise<Object>} Video dimensions {width, height}
     */
    async start(customConstraints = null) {
        try {
            // Check if camera is already active
            if (this.isActive) {
                console.warn('Camera is already active');
                return this.getDimensions();
            }

            // Build constraints
            const constraints = customConstraints || {
                video: {
                    width: { ideal: this.config.width },
                    height: { ideal: this.config.height },
                    facingMode: this.config.facingMode,
                    frameRate: { ideal: this.config.frameRate }
                },
                audio: false
            };

            console.log('Requesting camera access with constraints:', constraints);

            // Request camera access
            this.stream = await navigator.mediaDevices.getUserMedia(constraints);

            // Set video source
            this.video.srcObject = this.stream;

            // Wait for video metadata to load
            await new Promise((resolve, reject) => {
                this.video.onloadedmetadata = () => {
                    this.video.play()
                        .then(resolve)
                        .catch(reject);
                };

                this.video.onerror = () => {
                    reject(new Error('Video loading failed'));
                };

                // Timeout after 10 seconds
                setTimeout(() => reject(new Error('Camera initialization timeout')), 10000);
            });

            // Set capture canvas size to match video
            this.captureCanvas.width = this.video.videoWidth;
            this.captureCanvas.height = this.video.videoHeight;

            this.isActive = true;

            const dimensions = this.getDimensions();
            console.log('Camera started successfully:', dimensions);

            return dimensions;

        } catch (error) {
            console.error('Camera access failed:', error);

            // Provide user-friendly error messages
            if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
                throw new Error('Camera permission denied. Please allow camera access and try again.');
            } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
                throw new Error('No camera found on this device.');
            } else if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
                throw new Error('Camera is already in use by another application.');
            } else if (error.name === 'OverconstrainedError' || error.name === 'ConstraintNotSatisfiedError') {
                throw new Error('Camera does not support the requested settings.');
            } else {
                throw new Error(`Camera error: ${error.message}`);
            }
        }
    }

    /**
     * Stops the camera stream
     */
    stop() {
        if (this.stream) {
            console.log('Stopping camera...');

            // Stop all tracks
            this.stream.getTracks().forEach(track => {
                track.stop();
            });

            // Clear video source
            this.video.srcObject = null;
            this.stream = null;
            this.isActive = false;

            console.log('Camera stopped');
        }
    }

    /**
     * Captures current video frame as ImageData
     * @returns {ImageData} Image data from current frame
     */
    captureFrame() {
        if (!this.isActive) {
            throw new Error('Camera is not active');
        }

        // Draw current video frame to canvas
        this.captureCtx.drawImage(
            this.video,
            0, 0,
            this.captureCanvas.width,
            this.captureCanvas.height
        );

        // Get ImageData
        return this.captureCtx.getImageData(
            0, 0,
            this.captureCanvas.width,
            this.captureCanvas.height
        );
    }

    /**
     * Captures frame at reduced resolution for performance
     * @param {number} scaleFactor - Scale factor (0-1), default 0.5
     * @returns {ImageData} Scaled image data
     */
    captureScaledFrame(scaleFactor = 0.5) {
        if (!this.isActive) {
            throw new Error('Camera is not active');
        }

        const width = Math.floor(this.captureCanvas.width * scaleFactor);
        const height = Math.floor(this.captureCanvas.height * scaleFactor);

        // Create temporary canvas for scaling
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = width;
        tempCanvas.height = height;
        const tempCtx = tempCanvas.getContext('2d');

        // Draw scaled frame
        tempCtx.drawImage(this.video, 0, 0, width, height);

        return tempCtx.getImageData(0, 0, width, height);
    }

    /**
     * Gets current video dimensions
     * @returns {Object} {width, height}
     */
    getDimensions() {
        return {
            width: this.video.videoWidth || 0,
            height: this.video.videoHeight || 0
        };
    }

    /**
     * Gets current camera settings
     * @returns {Object} Camera settings
     */
    getSettings() {
        if (!this.stream) {
            return null;
        }

        const videoTrack = this.stream.getVideoTracks()[0];
        if (!videoTrack) {
            return null;
        }

        return videoTrack.getSettings();
    }

    /**
     * Switches between front and back camera (mobile)
     * @returns {Promise<Object>} New video dimensions
     */
    async switchCamera() {
        if (!this.stream) {
            throw new Error('No active camera stream');
        }

        console.log('Switching camera...');

        // Get current facing mode
        const currentSettings = this.getSettings();
        const currentFacingMode = currentSettings?.facingMode || 'environment';

        // Determine new facing mode
        const newFacingMode = currentFacingMode === 'user' ? 'environment' : 'user';

        // Stop current stream
        this.stop();

        // Start with new facing mode
        return await this.start({
            video: {
                width: { ideal: this.config.width },
                height: { ideal: this.config.height },
                facingMode: newFacingMode,
                frameRate: { ideal: this.config.frameRate }
            },
            audio: false
        });
    }

    /**
     * Checks if camera is currently active
     * @returns {boolean} True if camera is active
     */
    isReady() {
        return this.isActive && this.video.readyState === this.video.HAVE_ENOUGH_DATA;
    }

    /**
     * Gets available video devices
     * @returns {Promise<Array>} List of available video devices
     */
    static async getAvailableDevices() {
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            return devices.filter(device => device.kind === 'videoinput');
        } catch (error) {
            console.error('Failed to enumerate devices:', error);
            return [];
        }
    }

    /**
     * Checks if camera access is supported
     * @returns {boolean} True if camera access is supported
     */
    static isSupported() {
        return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    }

    /**
     * Requests camera permission (useful for checking permission status)
     * @returns {Promise<boolean>} True if permission granted
     */
    static async requestPermission() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: true,
                audio: false
            });

            // Stop the stream immediately
            stream.getTracks().forEach(track => track.stop());

            return true;
        } catch (error) {
            console.error('Permission request failed:', error);
            return false;
        }
    }

    /**
     * Gets camera stream stats (for debugging)
     * @returns {Object|null} Stream statistics
     */
    getStreamStats() {
        if (!this.stream) {
            return null;
        }

        const videoTrack = this.stream.getVideoTracks()[0];
        if (!videoTrack) {
            return null;
        }

        const settings = videoTrack.getSettings();
        const capabilities = videoTrack.getCapabilities();

        return {
            active: videoTrack.enabled,
            readyState: videoTrack.readyState,
            settings: settings,
            capabilities: capabilities
        };
    }

    /**
     * Sets video resolution
     * @param {number} width - Desired width
     * @param {number} height - Desired height
     * @returns {Promise<Object>} New dimensions
     */
    async setResolution(width, height) {
        this.config.width = width;
        this.config.height = height;

        if (this.isActive) {
            // Restart camera with new resolution
            this.stop();
            return await this.start();
        }

        return { width: 0, height: 0 };
    }

    /**
     * Pauses video playback (keeps stream active)
     */
    pause() {
        if (this.video && !this.video.paused) {
            this.video.pause();
        }
    }

    /**
     * Resumes video playback
     */
    resume() {
        if (this.video && this.video.paused) {
            this.video.play().catch(err => {
                console.error('Failed to resume video:', err);
            });
        }
    }

    /**
     * Takes a snapshot and returns as data URL
     * @param {string} format - Image format ('image/png', 'image/jpeg')
     * @param {number} quality - Image quality (0-1) for JPEG
     * @returns {string} Data URL of the snapshot
     */
    takeSnapshot(format = 'image/png', quality = 0.92) {
        if (!this.isActive) {
            throw new Error('Camera is not active');
        }

        this.captureCtx.drawImage(
            this.video,
            0, 0,
            this.captureCanvas.width,
            this.captureCanvas.height
        );

        return this.captureCanvas.toDataURL(format, quality);
    }
}
