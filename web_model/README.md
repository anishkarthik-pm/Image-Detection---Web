# Model Setup Instructions

This directory should contain the TensorFlow.js model files for object detection.

## Required Files

After conversion, you should have:
```
web_model/
├── model.json          (Model architecture)
├── group1-shard1of*.bin (Model weights - one or more files)
└── README.md           (This file)
```

## Quick Start - Use Pre-trained Model

### Option 1: COCO-SSD (Easiest - Includes apple, banana)

```bash
cd web_model

# Download pre-converted COCO-SSD model
wget https://storage.googleapis.com/tfjs-models/savedmodel/ssd_mobilenet_v2/model.json

# Download weight files
wget https://storage.googleapis.com/tfjs-models/savedmodel/ssd_mobilenet_v2/group1-shard1of2.bin
wget https://storage.googleapis.com/tfjs-models/savedmodel/ssd_mobilenet_v2/group1-shard2of2.bin
```

**Note:** COCO-SSD includes apple and banana classes but not tomato, onion, potato.

## Custom Training - Full 5 Classes

### Option 2: Convert YOLOv5 Model

Follow these steps to train and convert a custom YOLO model for all 5 target classes (apple, banana, tomato, onion, potato).

#### Step 1: Install Dependencies

```bash
# Clone YOLOv5
git clone https://github.com/ultralytics/yolov5
cd yolov5

# Install requirements
pip install -r requirements.txt
pip install tensorflowjs
```

#### Step 2: Prepare Dataset

Create a dataset with the following structure:

```
dataset/
├── train/
│   ├── images/
│   │   ├── img001.jpg
│   │   └── ...
│   └── labels/
│       ├── img001.txt  # YOLO format annotations
│       └── ...
└── val/
    ├── images/
    └── labels/
```

**YOLO Label Format:** (one line per object)
```
<class_id> <x_center> <y_center> <width> <height>
```

All values are normalized 0-1.

**Example:** `0 0.716797 0.395833 0.216406 0.147222`

Create `data.yaml`:
```yaml
train: ./dataset/train/images
val: ./dataset/val/images

nc: 5  # number of classes
names: ['apple', 'banana', 'tomato', 'onion', 'potato']
```

#### Step 3: Train the Model (Optional)

```bash
# Train YOLOv5s (small, fast)
python train.py --img 416 --batch 16 --epochs 50 --data data.yaml --weights yolov5s.pt

# Or use pre-trained weights:
wget https://github.com/ultralytics/yolov5/releases/download/v7.0/yolov5s.pt
```

#### Step 4: Export to TensorFlow

```bash
# Export to TensorFlow SavedModel format
python export.py --weights runs/train/exp/weights/best.pt --include saved_model --img 416
```

#### Step 5: Convert to TensorFlow.js

```bash
# Convert SavedModel to TensorFlow.js format
tensorflowjs_converter \
    --input_format=tf_saved_model \
    --output_format=tfjs_graph_model \
    --signature_name=serving_default \
    --saved_model_tags=serve \
    ./runs/train/exp/weights/best_saved_model \
    ./web_model
```

#### Step 6: Copy to Project

```bash
# Copy converted model to project
cp -r web_model/* /path/to/Image-Detection---Web/web_model/
```

### Option 3: Use TensorFlow.js Model Maker

```bash
# Install TensorFlow
pip install tensorflow

# Install TensorFlow.js converter
pip install tensorflowjs

# Use TF Object Detection API to train, then convert
# See: https://github.com/tensorflow/tfjs/tree/master/tfjs-converter
```

## Model Optimization

### Quantization (Reduce Size by 75%)

```bash
tensorflowjs_converter \
    --input_format=tf_saved_model \
    --output_format=tfjs_graph_model \
    --quantize_uint8 \
    ./saved_model \
    ./web_model_quantized
```

**Benefits:**
- 4x smaller file size
- Faster download
- Similar accuracy (~1-2% loss)

### Expected File Sizes

- **Float32 model:** ~25-30 MB
- **Uint8 quantized:** ~7-10 MB
- **Gzipped:** ~3-5 MB (server compression)

## Datasets

### Free Datasets for Fruits/Vegetables:

1. **Fruits 360 Dataset**
   - https://www.kaggle.com/moltean/fruits
   - 90,000+ images, 131 classes

2. **Vegetable Image Dataset**
   - https://www.kaggle.com/misrakahmed/vegetable-image-dataset
   - 15 vegetable classes

3. **Open Images Dataset**
   - https://storage.googleapis.com/openimages/web/index.html
   - Filter for food classes

## Testing the Model

Once you have the model files in this directory:

1. Start the local server:
   ```bash
   python -m http.server 8080 --bind 127.0.0.1
   ```

2. Open the app:
   ```
   http://127.0.0.1:8080
   ```

3. The model will load automatically on app start

## Troubleshooting

### Model Loading Errors

**Error: "Failed to fetch model.json"**
- Ensure files are in `/web_model/` directory
- Check file permissions
- Verify server is serving the directory

**Error: "Model input shape mismatch"**
- Model may expect different input size
- Edit `detection_worker.js` to match your model's expected input size

**Error: "WebGL backend not available"**
- Browser doesn't support WebGL
- Will fallback to WASM (slower)
- Consider upgrading browser

### Performance Issues

If inference is slow:
1. Use quantized model (uint8)
2. Reduce input size (320x320 instead of 416x416)
3. Use YOLOv5n (nano) instead of YOLOv5s
4. Enable WebGL in browser settings

## Model Class Names

If using a different model, update `detection_worker.js`:

```javascript
// Change this array to match your model's classes
const CLASS_NAMES = ['apple', 'banana', 'tomato', 'onion', 'potato'];
```

## References

- [TensorFlow.js Converter](https://github.com/tensorflow/tfjs/tree/master/tfjs-converter)
- [YOLOv5 Documentation](https://docs.ultralytics.com/)
- [TensorFlow.js Object Detection](https://www.tensorflow.org/js/tutorials/conversion/import_saved_model)
- [COCO-SSD Pre-trained Model](https://github.com/tensorflow/tfjs-models/tree/master/coco-ssd)
