# Sleep Tracker App

A React Native mobile application that records, analyzes, and tracks sleep patterns with a focus on snoring detection.

## Features

- **Full 8-hour Sleep Recording**: Records audio during sleep sessions
- **Snoring Detection**: Uses TensorFlow.js to detect snoring patterns in audio recordings
- **Highlight Extraction**: Identifies and extracts the most severe snoring segments
- **Sleep Analytics**: Shows statistics on snoring frequency and severity

## Getting Started

### Prerequisites

- Node.js (v14+)
- Yarn or npm
- Expo CLI (`npm install -g expo-cli`)
- iOS or Android device/emulator

### Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   # or
   yarn install
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```

### Running in Production Mode

To test the app in production mode:

```bash
npm run start
```

## Testing the Pipeline

Test the snoring detection pipeline with:

```bash
npm run test
```

## Building for Production

### Android

```bash
npm run build:android
```

### iOS

```bash
npm run build:ios
```

## Project Structure

- `/app`: Main application screens and navigation
- `/services`: Business logic services
  - `/audio`: Audio recording and processing services
  - `/logging`: Production logging services
- `/assets`: Static assets including ML model files
- `/constants`: App-wide constants
- `/utils`: Utility functions and helpers

## ML Model

The app uses a TensorFlow.js model for snoring detection. The model is located in `/assets/model/`.

## Error Logging

The app includes a comprehensive production logging system that tracks errors and important events to help with debugging and quality assurance. Logs are stored locally in the app's document directory under `/logs/`.

## Configuration

App configuration is managed through `app.config.js`. You can modify settings such as:

- Debug logging
- Maximum recording duration
- Snoring detection thresholds
- Maximum number of highlights to extract

## License

[Your License Here]

## Acknowledgments

- TensorFlow.js team for ML capabilities
- Expo for React Native tooling
