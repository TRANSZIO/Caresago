import dotenv from 'dotenv';
import { IClientOptions } from 'mqtt';

dotenv.config();

const mqttServer = process.env.MQTT_SERVER || 'vendsago.online';
const mqttPort = process.env.MQTT_PORT || '1883';
const brokerUrl = `mqtt://${mqttServer}:${mqttPort}`;

export const mqttConfig = {
  url: brokerUrl,
  topicPrefix: process.env.MQTT_TOPIC_PREFIX || 'caresago',
  options: {
    clientId: `caresago_backend_${Math.random().toString(16).substring(2, 8)}`,
    username: process.env.MQTT_USERNAME || undefined,
    password: process.env.MQTT_PASSWORD || undefined,
    clean: true,
    connectTimeout: 5000,
    reconnectPeriod: 2000,
    keepalive: 60,
  } as IClientOptions,
};
