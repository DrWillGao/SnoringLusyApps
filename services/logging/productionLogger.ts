import * as FileSystem from 'expo-file-system';

/**
 * ProductionLogger - A dedicated logging service for production environments
 * 
 * This service helps track errors and important events in the production app
 * while keeping logs organized and easily accessible for debugging.
 */
class ProductionLogger {
  private logDir: string;
  private errorLogFile: string;
  private infoLogFile: string;
  private debugMode: boolean = false;

  constructor() {
    this.logDir = FileSystem.documentDirectory + 'logs/';
    this.errorLogFile = this.logDir + 'error.log';
    this.infoLogFile = this.logDir + 'info.log';
  }

  /**
   * Initialize the logger by creating necessary directories
   */
  async init(debugMode: boolean = false): Promise<void> {
    this.debugMode = debugMode;
    try {
      const dirInfo = await FileSystem.getInfoAsync(this.logDir);
      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(this.logDir, { intermediates: true });
        console.log('Created log directory at: ' + this.logDir);
      }
    } catch (error) {
      console.error('Failed to initialize logger:', error);
    }
  }

  /**
   * Log an error with timestamp and stack trace
   */
  async error(message: string, error?: any): Promise<void> {
    const timestamp = new Date().toISOString();
    const errorDetails = error ? `\nError: ${error.message}\nStack: ${error.stack || 'No stack trace'}` : '';
    const logEntry = `[${timestamp}] ERROR: ${message}${errorDetails}\n`;
    
    console.error(logEntry);
    
    try {
      await this.appendToFile(this.errorLogFile, logEntry);
    } catch (e) {
      console.error('Failed to write error log:', e);
    }
  }

  /**
   * Log informational message
   */
  async info(message: string): Promise<void> {
    const timestamp = new Date().toISOString();
    const logEntry = `[${timestamp}] INFO: ${message}\n`;
    
    if (this.debugMode) {
      console.log(logEntry);
    }
    
    try {
      await this.appendToFile(this.infoLogFile, logEntry);
    } catch (e) {
      console.error('Failed to write info log:', e);
    }
  }

  /**
   * Log debug message (only in debug mode)
   */
  debug(message: string): void {
    if (this.debugMode) {
      const timestamp = new Date().toISOString();
      console.log(`[${timestamp}] DEBUG: ${message}`);
    }
  }

  /**
   * Get all error logs as a string
   */
  async getErrorLogs(): Promise<string> {
    try {
      const fileInfo = await FileSystem.getInfoAsync(this.errorLogFile);
      if (fileInfo.exists) {
        return await FileSystem.readAsStringAsync(this.errorLogFile);
      }
      return 'No error logs found';
    } catch (error) {
      console.error('Failed to read error logs:', error);
      return 'Failed to read error logs';
    }
  }

  /**
   * Clear all logs
   */
  async clearLogs(): Promise<void> {
    try {
      const errorFileInfo = await FileSystem.getInfoAsync(this.errorLogFile);
      const infoFileInfo = await FileSystem.getInfoAsync(this.infoLogFile);
      
      if (errorFileInfo.exists) {
        await FileSystem.deleteAsync(this.errorLogFile);
      }
      
      if (infoFileInfo.exists) {
        await FileSystem.deleteAsync(this.infoLogFile);
      }
      
      console.log('Cleared all logs');
    } catch (error) {
      console.error('Failed to clear logs:', error);
    }
  }

  /**
   * Helper method to append text to a file
   */
  private async appendToFile(filePath: string, text: string): Promise<void> {
    try {
      const fileInfo = await FileSystem.getInfoAsync(filePath);
      if (!fileInfo.exists) {
        await FileSystem.writeAsStringAsync(filePath, text);
      } else {
        // Read existing content and append new log
        const content = await FileSystem.readAsStringAsync(filePath);
        await FileSystem.writeAsStringAsync(filePath, content + text);
      }
    } catch (error) {
      console.error('Error writing to log file:', error);
    }
  }
}

// Export a singleton instance
export const productionLogger = new ProductionLogger();
