// Basic test file for the snoring detection pipeline
import { SnoringDetectionService } from '../services/audio/snoringDetectionService';
import { AudioExtractorService } from '../services/audio/audioExtractorService';
import * as FileSystem from 'expo-file-system';

// Create log directory if it doesn't exist
async function setupTestEnvironment() {
  const logDir = FileSystem.documentDirectory + 'logs/';
  const dirInfo = await FileSystem.getInfoAsync(logDir);
  
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(logDir, { intermediates: true });
  }
  
  console.log('Test environment set up successfully.');
}

// Test the snoring detection service model loading
async function testModelLoading() {
  try {
    const service = new SnoringDetectionService();
    await service.loadModel();
    console.log('✅ Model loaded successfully');
    return true;
  } catch (error) {
    console.error('❌ Model loading failed:', error);
    return false;
  }
}

// Main test function
async function runTests() {
  console.log('=== Running Pipeline Tests ===');
  await setupTestEnvironment();
  
  // Test model loading
  const modelLoaded = await testModelLoading();
  
  if (!modelLoaded) {
    console.error('Critical test failed: Model loading');
    return;
  }
  
  console.log('All tests completed!');
}

// Run the tests
runTests().catch(error => {
  console.error('Test suite failed with error:', error);
});
