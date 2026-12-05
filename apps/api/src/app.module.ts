import { Module } from '@nestjs/common'
import { FytroModule } from './fytro/fytro.module'

@Module({
  imports: [FytroModule],
})
export class AppModule {}
