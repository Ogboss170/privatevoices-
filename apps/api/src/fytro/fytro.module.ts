import { Module } from '@nestjs/common'
import { FytroController } from './fytro.controller'
import { FytroService } from './fytro.service'
import { ModelGatewayService } from './model-gateway.service'
import { ResearchService } from './research.service'
import { QueueService } from './queue.service'

@Module({
  controllers: [FytroController],
  providers: [FytroService, ModelGatewayService, ResearchService, QueueService],
  exports: [FytroService, ModelGatewayService, ResearchService, QueueService],
})
export class FytroModule {}
