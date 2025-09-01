import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class SeadersService implements OnModuleInit {
    constructor(private prisma: PrismaService) { }
    private loger = new Logger(PrismaService.name)

    async onModuleInit() {
        await this.createAdmin();
    }
    async createAdmin() {
        const telegramId = "6785704135"
        const username = '@omadbek_tuxtasinboyev_1709'
        const adminExists = await this.prisma.telegramUser.findFirst({
            where: { telegramId: telegramId }
        });
        if (adminExists) {
            await this.prisma.telegramUser.update({
                where: { telegramId: telegramId }, data: {
                    telegramId,
                    username,
                    role: 'ADMIN'

                }
            })
            this.loger.log(`successfully updated ${username}`)

        }
        if (!adminExists) {
            await this.prisma.telegramUser.create({
                data: {
                    telegramId,
                    username,
                    role: 'ADMIN'

                }
            });
            this.loger.log(`successfully created ${username}`)
        }

    }
}
