import { Injectable, OnModuleDestroy } from '@nestjs/common'
import { Queue, Worker } from 'bullmq'
import IORedis from 'ioredis'
import { createClient } from '@supabase/supabase-js'

export interface FytroJobPayload {
  taskId: string
  userId: string
  title: string
  prompt: string
  projectId?: string | null
}

@Injectable()
export class QueueService implements OnModuleDestroy {
  private connection: IORedis | null = null
  private queue: Queue<FytroJobPayload> | null = null
  private worker: Worker<FytroJobPayload> | null = null

  constructor() {
    const redisUrl = process.env.REDIS_URL
    if (redisUrl) {
      try {
        this.connection = new IORedis(redisUrl, { maxRetriesPerRequest: null })
        this.queue = new Queue<FytroJobPayload>('fytro-background-jobs', {
          connection: this.connection as any,
        })
      } catch (err) {
        console.warn(JSON.stringify({ level: 'warn', service: 'QueueService', msg: 'Redis unavailable, using PostgreSQL fallback', err: String(err) }))
      }
    }
  }

  registerWorker(handler: (payload: FytroJobPayload) => Promise<void>) {
    if (!this.connection || this.worker) return
    this.worker = new Worker<FytroJobPayload>(
      'fytro-background-jobs',
      async (job) => {
        await handler(job.data)
      },
      { connection: this.connection as any }
    )
  }

  async enqueueBackgroundJob(payload: FytroJobPayload): Promise<{ engine: 'bullmq' | 'postgres'; queued: boolean }> {
    if (this.queue) {
      await this.queue.add('execute-task', payload, {
        removeOnComplete: 50,
        removeOnFail: 50,
      })
      return { engine: 'bullmq', queued: true }
    }

    // PostgreSQL / Supabase persistent fallback
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (url && key) {
      const sb = createClient(url, key, { auth: { persistSession: false } })
      await sb
        .from('fytro_tasks')
        .update({ status: 'pending', updated_at: new Date().toISOString() })
        .eq('id', payload.taskId)
    }
    return { engine: 'postgres', queued: true }
  }

  async onModuleDestroy() {
    await this.worker?.close().catch(() => {})
    await this.queue?.close().catch(() => {})
    await this.connection?.quit().catch(() => {})
  }
}
