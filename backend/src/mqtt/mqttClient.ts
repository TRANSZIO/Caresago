import mqtt, { MqttClient } from 'mqtt';
import { mqttConfig } from '../config/mqtt';
import { handleIncomingPacket } from './mqttHandlers';

class MQTTService {
  private client: MqttClient | null = null;
  private messageQueue: { topic: string; message: Buffer }[] = [];
  private isProcessingQueue = false;

  /**
   * Initializes persistent connection to the MQTT broker
   */
  connect() {
    try {
      console.log(`[MQTT] Connecting to MQTT broker at ${mqttConfig.url}...`);
      this.client = mqtt.connect(mqttConfig.url, mqttConfig.options);

      this.client.on('connect', () => {
        console.log('✅ [MQTT] Successfully connected to MQTT Broker');

        if (this.client) {
          // Subscribe exclusively to caresago/vmcpub/+
          const subscribeTopic = 'caresago/vmcpub/+';

          this.client.subscribe(subscribeTopic, { qos: 1 }, (err) => {
            if (err) {
              console.error(`[MQTT] Failed to subscribe to ${subscribeTopic}:`, err);
            } else {
              console.log(`📡 [MQTT] Subscribed exclusively to topic: ${subscribeTopic}`);
            }
          });
        }
      });

      this.client.on('error', (err) => {
        console.error('❌ [MQTT] Connection Error:', err.message);
      });

      this.client.on('offline', () => {
        console.warn('⚠️ [MQTT] Broker offline. Reconnecting automatically...');
      });

      this.client.on('reconnect', () => {
        console.log('🔄 [MQTT] Reconnecting to broker...');
      });

      this.client.on('message', (topic, message) => {
        // Enforce incoming messages strictly on caresago/vmcpub/+
        if (!topic.startsWith('caresago/vmcpub/')) {
          console.warn(`[MQTT] Ignoring message from non-permitted topic: ${topic}`);
          return;
        }

        this.messageQueue.push({ topic, message });
        this.processQueue();
      });
    } catch (error) {
      console.error('[MQTT] Initialization error:', error);
    }
  }

  /**
   * Sequentially process incoming messages from the queue
   */
  private async processQueue() {
    if (this.isProcessingQueue) return;
    this.isProcessingQueue = true;

    while (this.messageQueue.length > 0) {
      const { topic, message } = this.messageQueue.shift()!;
      try {
        const payloadStr = message.toString();
        await handleIncomingPacket(topic, payloadStr);
      } catch (error) {
        console.error(`[MQTT] Error processing packet on topic ${topic}:`, error);
      }
    }

    this.isProcessingQueue = false;
  }

  /**
   * Publishes message to a target topic (restricted exclusively to caresago/vmcpub/+)
   */
  publish(topic: string, message: string | any, qos: 0 | 1 | 2 = 1): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.client || !this.client.connected) {
        console.warn(`[MQTT] Client not connected. Cannot publish to ${topic}`);
        return resolve();
      }

      // Enforce caresago/vmcpub topic pattern (redirect any legacy vmcsub topics to vmcpub)
      let targetTopic = topic;
      if (targetTopic.startsWith('caresago/vmcsub/')) {
        targetTopic = targetTopic.replace('caresago/vmcsub/', 'caresago/vmcpub/');
      }

      const payloadStr = typeof message === 'string' ? message : JSON.stringify(message);

      this.client.publish(targetTopic, payloadStr, { qos }, (err) => {
        if (err) {
          console.error(`❌ Failed to publish to ${targetTopic}:`, err);
          return reject(err);
        }

        let prettyPayload: string;
        try {
          const parsed = typeof message === 'string' ? JSON.parse(message) : message;
          prettyPayload = JSON.stringify(parsed, null, 2);
        } catch {
          prettyPayload = payloadStr;
        }

        console.log(`\n[${new Date().toISOString()}] 📤 Published response to ${targetTopic}`);
        console.log(`📦 Payload:`, prettyPayload);
        resolve();
      });
    });
  }

  /**
   * Helper to publish directly to a machine topic: caresago/vmcpub/${machineId}
   */
  publishToMachine(machineId: string, message: string, qos: 0 | 1 | 2 = 1): Promise<void> {
    return this.publish(`caresago/vmcpub/${machineId}`, message, qos);
  }

  /**
   * Disconnects client gracefully
   */
  disconnect() {
    if (this.client) {
      this.client.end();
      this.client = null;
      console.log('[MQTT] Client disconnected.');
    }
  }

  isConnected(): boolean {
    return !!(this.client && this.client.connected);
  }
}

export const mqttService = new MQTTService();
