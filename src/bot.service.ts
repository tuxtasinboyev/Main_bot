import { Injectable } from "@nestjs/common";
import { Ctx, Start, Update, Action, On, Hears } from "nestjs-telegraf";
import { Context, Markup } from "telegraf";
import { PrismaService } from "./prisma/prisma.service";

interface AdminState {
    step: "ask_name" | "ask_username";
    tempData?: { name: string };
}
const adminStates: Record<string, AdminState> = {};

/** API chaqiruvlari uchun username formatlash (@username) */
function formatForApi(input: string): string {
    let username = input.trim();

    if (username.startsWith("https://t.me/")) {
        const lastPart = username.split("/").pop();
        return lastPart?.startsWith("@") ? lastPart : `@${lastPart}`;
    }
    if (!username.startsWith("@")) return `@${username}`;
    return username;
}

/** Inline tugmalar uchun URL formatlash */
function formatForButton(input: string): string {
    let username = input.trim();

    if (username.startsWith("https://t.me/")) return username;
    if (username.startsWith("@")) return `https://t.me/${username.substring(1)}`;
    return `https://t.me/${username}`;
}

@Update()
@Injectable()
export class BotService {
    constructor(private prisma: PrismaService) {}

    /** START komandasi */
    @Start()
    async start(@Ctx() ctx: Context) {
        const telegramId = ctx.from?.id.toString();
        if (!telegramId) return;

        const user = await this.prisma.telegramUser.findUnique({ where: { telegramId } });

        if (user?.role === "ADMIN") {
            await ctx.reply(
                "Admin panel:",
                Markup.keyboard([["➕ Yangi kanal qo'shish"], ["📋 Obunalar ro'yxati"]]).resize()
            );
            return;
        }

        const channels = await this.prisma.channel.findMany();
        let text = "<b>📢 Botdan foydalanish uchun quyidagi kanallarga obuna bo'ling:</b>\n\n";

        const urlButtons = channels.map((ch) => [
            Markup.button.url(`🔗 ${ch.name}`, formatForButton(ch.username)),
        ]);

        const allButtons = [...urlButtons, [Markup.button.callback("✅ Tekshirish", "check_subscriptions")]];

        await ctx.reply(text, { parse_mode: "HTML", ...Markup.inlineKeyboard(allButtons) });
    }

    /** ADMIN: kanal qo‘shish */
    @Hears("➕ Yangi kanal qo'shish")
    async askChannelName(@Ctx() ctx: Context) {
        const telegramId = ctx.from?.id.toString();
        if (!telegramId) return;

        adminStates[telegramId] = { step: "ask_name" };
        await ctx.reply("Kanal yoki guruh nomini kiriting:");
    }

    /** ADMIN: obunalar ro'yxati */
    @Hears("📋 Obunalar ro'yxati")
    async showChannels(@Ctx() ctx: Context) {
        const channels = await this.prisma.channel.findMany();
        if (!channels.length) {
            await ctx.reply("Hali hech qanday kanal mavjud emas.");
            return;
        }

        for (const ch of channels) {
            await ctx.reply(`📢 <b>${ch.name}</b>\n<code>${ch.username}</code>`, {
                parse_mode: "HTML",
                ...Markup.inlineKeyboard([Markup.button.callback("❌ O‘chirish", `delete_channel_${ch.id}`)]),
            });
        }
    }

    /** ADMIN: kanalni o‘chirish */
    @Action(/delete_channel_(\d+)/)
    async deleteChannel(@Ctx() ctx: any) {
        const match = ctx.match as RegExpExecArray;
        const channelId = parseInt(match[1], 10);

        await this.prisma.channel.delete({ where: { id: channelId } });
        await ctx.editMessageText("🗑 Kanal o‘chirildi.", { parse_mode: "HTML" });
    }

    /** ADMIN: matnli javoblar */
    @On("text")
    async handleText(@Ctx() ctx: Context) {
        const telegramId = ctx.from?.id.toString();
        if (!telegramId || !adminStates[telegramId]) return;
        if (!ctx.message || !("text" in ctx.message)) return;

        const state = adminStates[telegramId];

        if (state.step === "ask_name") {
            state.tempData = { name: ctx.message.text };
            state.step = "ask_username";
            await ctx.reply("Endi kanal yoki guruh username ni (@belgisi bilan yoki URL) kiriting:");
            return;
        }

        if (state.step === "ask_username") {
            const usernameForApi = formatForApi(ctx.message.text);

            try {
                const chat = await ctx.telegram.getChat(usernameForApi);
                const chatId = chat.id.toString();

                await this.prisma.channel.create({
                    data: { username: usernameForApi, name: state.tempData!.name, chatId },
                });

                delete adminStates[telegramId];
                await ctx.reply(`✅ Kanal qo'shildi!\nChat ID: <code>${chatId}</code>`, { parse_mode: "HTML" });
            } catch (error) {
                console.log(error);
                await ctx.reply("❌ Chat topilmadi yoki botga admin huquqlari berilmagan!");
            }
        }
    }

    /** OBUNANI TEKSHIRISH */
    @Action("check_subscriptions")
    async checkSubscriptions(@Ctx() ctx: Context) {
        const telegramId = ctx.from?.id.toString();
        if (!telegramId) return;

        const channels = await this.prisma.channel.findMany();
        let allSubscribed = true;

        for (const ch of channels) {
            try {
                const member = await ctx.telegram.getChatMember(ch.chatId, ctx.from!.id);
                if (!["member", "creator", "administrator"].includes(member.status)) {
                    allSubscribed = false;
                    break;
                }
            } catch (error) {
                console.error(`Kanal tekshirilmadi: ${ch.username}`, error);
                allSubscribed = false;
                break;
            }
        }

        if (allSubscribed) {
            await this.prisma.telegramUser.upsert({
                where: { telegramId },
                update: {},
                create: { telegramId, role: "USER" },
            });

            await ctx.reply("✨ <b>Tabriklaymiz!</b>", { parse_mode: "HTML" });
            await ctx.reply(`🆔 <b>Sizning ID:</b> <code>${telegramId}</code>`, { parse_mode: "HTML" });
        } else {
            await ctx.reply("❌ Siz barcha kanallarga obuna bo'lmadingiz!");
        }
    }
}
