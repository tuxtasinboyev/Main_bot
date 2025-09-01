import { Module } from '@nestjs/common';
import { TelegrafModule } from 'nestjs-telegraf';
import { BotService } from './bot.service';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { SeadersModule } from './seaders/seaders.module';

@Module({
  imports: [ConfigModule.forRoot(), TelegrafModule.forRoot({
    token: process.env.TELEGRAM_BOT_TOKEN as string,
  }),PrismaModule,SeadersModule],
  controllers: [],
  providers: [BotService],
})
export class AppModule { }
