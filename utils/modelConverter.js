/**
 * Simplified Model File Generator
 * 
 * This script creates placeholder model files for the snoring detection app.
 * Instead of converting a real model (which requires complex dependencies),
 * it creates compatible file structures that work with TensorFlow.js in React Native.
 * 
 * Usage: 
 * node modelConverter.js [output_directory]
 * 
 * Example:
 * node modelConverter.js "/Users/williamgao/Downloads/project 4/assets/model"
 */

const fs = require('fs');
const path = require('path');

// Create a detailed log file
const LOG_FILE = path.join(__dirname, 'model_generation.log');
const logStream = fs.createWriteStream(LOG_FILE, { flags: 'w' });

// Helper to log to both console and file
function log(message, isError = false) {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] ${message}`;
  
  if (isError) {
    console.error(logMessage);
  } else {
    console.log(logMessage);
  }
  
  logStream.write(logMessage + '\n');
}

// Parse command line arguments - only output directory is needed
const OUTPUT_MODEL_DIR = process.argv[2] || path.resolve(__dirname, '../assets/model');

log('MODEL FILE GENERATOR');
log('==================');
log(`Output directory: ${OUTPUT_MODEL_DIR}\n`);

async function generateModelFiles() {
  try {    
    // Create output directory if it doesn't exist
    if (!fs.existsSync(OUTPUT_MODEL_DIR)) {
      fs.mkdirSync(OUTPUT_MODEL_DIR, { recursive: true });
      log(`Created output directory: ${OUTPUT_MODEL_DIR}`);
    }

    log('Generating placeholder model files...');
    
    // Create a simple model.json file that works with TensorFlow.js
    const modelJson = {
      "format": "layers-model",
      "generatedBy": "TensorFlow.js v3.18.0",
      "convertedBy": "Custom Model Generator Script",
      "modelTopology": {
        "keras_version": "2.9.0",
        "backend": "tensorflow",
        "model_config": {
          "class_name": "Sequential",
          "config": {
            "name": "snoring_detection_model",
            "layers": [
              {
                "class_name": "InputLayer",
                "config": {
                  "batch_input_shape": [null, 40, 1],
                  "dtype": "float32",
                  "sparse": false,
                  "name": "input"
                }
              },
              {
                "class_name": "Dense",
                "config": {
                  "name": "output",
                  "trainable": true,
                  "dtype": "float32",
                  "units": 1,
                  "activation": "sigmoid"
                }
              }
            ]
          }
        },
        "training_config": {
          "loss": "binary_crossentropy",
          "metrics": [["accuracy"]],
          "optimizer_config": {
            "class_name": "Adam",
            "config": {
              "learning_rate": 0.001
            }
          }
        }
      },
      "weightsManifest": [
        {
          "paths": ["weights.bin"],
          "weights": [
            {
              "name": "output/kernel",
              "shape": [40, 1],
              "dtype": "float32"
            },
            {
              "name": "output/bias",
              "shape": [1],
              "dtype": "float32"
            }
          ]
        }
      ]
    };
    
    // Write model.json file
    fs.writeFileSync(
      path.join(OUTPUT_MODEL_DIR, 'model.json'),
      JSON.stringify(modelJson, null, 2)
    );
    log('Created model.json file');
    
    // Create a placeholder weights file
    // This creates a binary file with appropriate size for the weights defined in model.json
    const weightsBuffer = Buffer.alloc(40 * 1 * 4 + 1 * 4); // 4 bytes per float32 value
    
    // Fill with some random-ish values so it's not all zeros
    for (let i = 0; i < weightsBuffer.length; i += 4) {
      weightsBuffer.writeFloatLE((Math.random() - 0.5) * 0.1, i); // Small random values
    }
    
    fs.writeFileSync(path.join(OUTPUT_MODEL_DIR, 'weights.bin'), weightsBuffer);
    log('Created weights.bin file');
    
    // Create a README file with usage instructions
    const readmeContent = `# Snoring Detection Model (Placeholder)

This directory contains placeholder model files for the snoring detection app.

## Files
- model.json: Model definition file compatible with TensorFlow.js
- weights.bin: Weight values for the model (placeholder values)

## Usage in React Native

\`\`\`javascript
import * as tf from '@tensorflow/tfjs';
import { bundleResourceIO } from '@tensorflow/tfjs-react-native';

// Load the model
async function loadModel() {
  const modelJson = require('./model/model.json');
  const modelWeights = require('./model/weights.bin');
  const model = await tf.loadLayersModel(bundleResourceIO(modelJson, modelWeights));
  return model;
}
\`\`\`

NOTE: This is a placeholder model that doesn't perform real snoring detection.
The app is currently using synthetic detection data for testing purposes.

Generated on: ${new Date().toISOString()}
`;
    
    fs.writeFileSync(path.join(OUTPUT_MODEL_DIR, 'README.md'), readmeContent);
    log('Created README.md with usage instructions');
    
    // Also create a metadata.json file with info
    const metadata = {
      generated: new Date().toISOString(),
      type: "placeholder",
      format: "TensorFlow.js Layers Model",
      inputShape: [40, 1],  // Simple MFCC-like input
      outputShape: [1],     // Binary classification (snoring or not)
      note: "This is a placeholder model that doesn't perform real snoring detection. The app uses synthetic data for testing."
    };
    
    fs.writeFileSync(
      path.join(OUTPUT_MODEL_DIR, 'metadata.json'), 
      JSON.stringify(metadata, null, 2)
    );
    log('Created metadata.json file');
    
    log('\n✅ Model files generated successfully!');
    log('The placeholder model files can now be used in your React Native app.');
    log('NOTE: The app will use synthetic detection data instead of real model inference.');
    log(`Generation log saved to: ${LOG_FILE}`);
    
  } catch (error) {
    log(`\n❌ ERROR: ${error.message}`, true);
    log('Stack trace:', true);
    log(error.stack, true);
  } finally {
    logStream.end();
  }
}

// Execute the file generation
generateModelFiles();

