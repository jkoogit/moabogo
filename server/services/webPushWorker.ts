import * as webPush from 'web-push';

export interface WebPushSubscriptionData {
  endpoint: string;
  expirationTime?: number | null;
  keys?: {
    p256dh?: string;
    auth?: string;
  };
}

export interface PushSubscriptionRecord {
  userId: string;
  endpoint: string;
  subscription: WebPushSubscriptionData;
  updatedAt: string;
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  url?: string;
  tag?: string;
  data?: Record<string, unknown>;
}

export interface PushQueueJob {
  userId: string;
  payload: PushNotificationPayload;
  enqueuedAt: string;
}

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
  configured: boolean;
}

export interface PushSendResult {
  sent: number;
  failed: number;
  expiredRemoved: number;
  skipped: number;
}

export interface WebPushSender {
  setVapidDetails(subject: string, publicKey: string, privateKey: string): void;
  sendNotification(
    subscription: WebPushSubscriptionData,
    payload: string,
  ): Promise<{ statusCode?: number }>;
  generateVAPIDKeys(): { publicKey: string; privateKey: string };
}

const defaultSender: WebPushSender = {
  setVapidDetails: (subject, publicKey, privateKey) => {
    webPush.setVapidDetails(subject, publicKey, privateKey);
  },
  sendNotification: (subscription, payload) =>
    webPush.sendNotification(subscription as webPush.PushSubscription, payload),
  generateVAPIDKeys: () => webPush.generateVAPIDKeys(),
};

export function loadVapidConfigFromEnv(env: NodeJS.ProcessEnv = process.env): VapidConfig {
  const publicKey = (env.VAPID_PUBLIC_KEY ?? '').trim();
  const privateKey = (env.VAPID_PRIVATE_KEY ?? '').trim();
  const subject = (env.VAPID_SUBJECT ?? 'mailto:support@moabogo.app').trim();
  return {
    publicKey,
    privateKey,
    subject,
    configured: Boolean(publicKey && privateKey),
  };
}

export class WebPushWorker {
  private readonly subscriptions = new Map<string, PushSubscriptionRecord>();
  private readonly queue: PushQueueJob[] = [];
  private readonly sender: WebPushSender;
  private vapidConfig: VapidConfig;
  private timer: ReturnType<typeof setInterval> | null = null;
  private flushing = false;
  private stats: PushSendResult = {
    sent: 0,
    failed: 0,
    expiredRemoved: 0,
    skipped: 0,
  };

  constructor(options?: { vapidConfig?: VapidConfig; sender?: WebPushSender }) {
    this.sender = options?.sender ?? defaultSender;
    this.vapidConfig = options?.vapidConfig ?? loadVapidConfigFromEnv();
    this.applyVapidConfig();
  }

  private applyVapidConfig(): void {
    if (!this.vapidConfig.configured) {
      return;
    }
    try {
      this.sender.setVapidDetails(
        this.vapidConfig.subject,
        this.vapidConfig.publicKey,
        this.vapidConfig.privateKey,
      );
    } catch {
      this.vapidConfig = { ...this.vapidConfig, configured: false };
    }
  }

  public getVapidConfig(): { publicKey: string; configured: boolean } {
    return {
      publicKey: this.vapidConfig.publicKey,
      configured: this.vapidConfig.configured,
    };
  }

  public generateVapidKeys(): { publicKey: string; privateKey: string } {
    return this.sender.generateVAPIDKeys();
  }

  public saveSubscription(userId: string, subscription: WebPushSubscriptionData): PushSubscriptionRecord {
    const key = `${userId}:${subscription.endpoint}`;
    const record: PushSubscriptionRecord = {
      userId,
      endpoint: subscription.endpoint,
      subscription,
      updatedAt: new Date().toISOString(),
    };
    this.subscriptions.set(key, record);
    return record;
  }

  public removeSubscription(userId: string, endpoint: string): boolean {
    return this.subscriptions.delete(`${userId}:${endpoint}`);
  }

  public getUserSubscriptions(userId: string): PushSubscriptionRecord[] {
    const result: PushSubscriptionRecord[] = [];
    for (const record of this.subscriptions.values()) {
      if (record.userId === userId) {
        result.push(record);
      }
    }
    return result;
  }

  public enqueue(userId: string, payload: PushNotificationPayload): void {
    this.queue.push({
      userId,
      payload,
      enqueuedAt: new Date().toISOString(),
    });
  }

  public async sendToUser(userId: string, payload: PushNotificationPayload): Promise<PushSendResult> {
    const targets = this.getUserSubscriptions(userId);
    const result: PushSendResult = { sent: 0, failed: 0, expiredRemoved: 0, skipped: 0 };

    if (targets.length === 0) {
      return result;
    }

    if (!this.vapidConfig.configured) {
      result.skipped = targets.length;
      this.stats.skipped += targets.length;
      return result;
    }

    const serialized = JSON.stringify({
      title: payload.title,
      body: payload.body,
      icon: payload.icon ?? '/icons/icon-192x192.png',
      badge: payload.badge ?? '/icons/icon-192x192.png',
      url: payload.url ?? '/',
      tag: payload.tag,
      data: payload.data,
    });

    for (const target of targets) {
      try {
        await this.sender.sendNotification(target.subscription, serialized);
        result.sent += 1;
        this.stats.sent += 1;
      } catch (error) {
        const statusCode = (error as { statusCode?: number })?.statusCode;
        if (statusCode === 410 || statusCode === 404) {
          this.removeSubscription(target.userId, target.endpoint);
          result.expiredRemoved += 1;
          this.stats.expiredRemoved += 1;
        } else {
          result.failed += 1;
          this.stats.failed += 1;
        }
      }
    }

    return result;
  }

  public async flushQueue(): Promise<PushSendResult> {
    const summary: PushSendResult = { sent: 0, failed: 0, expiredRemoved: 0, skipped: 0 };
    if (this.flushing || this.queue.length === 0) {
      return summary;
    }

    this.flushing = true;
    try {
      while (this.queue.length > 0) {
        const job = this.queue.shift();
        if (!job) break;
        const res = await this.sendToUser(job.userId, job.payload);
        summary.sent += res.sent;
        summary.failed += res.failed;
        summary.expiredRemoved += res.expiredRemoved;
        summary.skipped += res.skipped;
      }
    } finally {
      this.flushing = false;
    }
    return summary;
  }

  public start(intervalMs = 5000): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.flushQueue();
    }, intervalMs);
    if (typeof this.timer.unref === 'function') {
      this.timer.unref();
    }
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public getStatus() {
    return {
      configured: this.vapidConfig.configured,
      running: this.timer !== null,
      queueLength: this.queue.length,
      subscriptionCount: this.subscriptions.size,
      stats: { ...this.stats },
    };
  }
}

export const webPushWorker = new WebPushWorker();
