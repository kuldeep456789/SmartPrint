import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ShopkeeperAccountStatus } from "@prisma/client";
import * as argon2 from "argon2";
import {
  generateOpaqueToken,
  sha256Hex,
  signHmacSha256,
  verifyHmacSha256,
} from "@/common/utils/crypto.util";
import { PrismaService } from "@/database/prisma.service";
import type {
  LoginShopkeeperDto,
  RefreshTokenDto,
  RegisterShopkeeperDto,
} from "./dto/auth.dto";

export interface ShopkeeperAccessPayload {
  sub: string;
  email: string;
  iat: number;
  exp: number;
}

@Injectable()
export class ShopkeeperAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService
  ) {}

  private getJwtSecret(): string {
    return this.configService.get<string>("shopkeeperJwtSecret") ?? "";
  }

  private signAccessToken(user: { id: string; email: string }): {
    accessToken: string;
    accessExpiresAt: string;
  } {
    const ttlMinutes =
      this.configService.get<number>("shopkeeperAccessTtlMinutes") ?? 15;
    const nowSec = Math.floor(Date.now() / 1000);
    const expSec = nowSec + ttlMinutes * 60;

    const payload: ShopkeeperAccessPayload = {
      sub: user.id,
      email: user.email,
      iat: nowSec,
      exp: expSec,
    };

    const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
      "base64url"
    );
    const sig = signHmacSha256(encoded, this.getJwtSecret());

    return {
      accessToken: `${encoded}.${sig}`,
      accessExpiresAt: new Date(expSec * 1000).toISOString(),
    };
  }

  verifyAccessToken(token: string): ShopkeeperAccessPayload {
    const parts = token.split(".");
    if (parts.length !== 2) {
      throw new UnauthorizedException({
        code: "INVALID_ACCESS_TOKEN",
        message: "Malformed shopkeeper access token.",
      });
    }

    const [encoded, sig] = parts;
    if (!verifyHmacSha256(encoded, sig, this.getJwtSecret())) {
      throw new UnauthorizedException({
        code: "INVALID_ACCESS_TOKEN",
        message: "Invalid shopkeeper access token signature.",
      });
    }

    let payload: ShopkeeperAccessPayload;
    try {
      payload = JSON.parse(
        Buffer.from(encoded, "base64url").toString("utf8")
      ) as ShopkeeperAccessPayload;
    } catch {
      throw new UnauthorizedException({
        code: "INVALID_ACCESS_TOKEN",
        message: "Unreadable shopkeeper access token.",
      });
    }

    if (!payload.sub || payload.exp * 1000 <= Date.now()) {
      throw new UnauthorizedException({
        code: "ACCESS_TOKEN_EXPIRED",
        message: "Shopkeeper access token has expired.",
      });
    }

    return payload;
  }

  private async issueSessionTokens(user: {
    id: string;
    email: string;
    fullName: string;
  }) {
    const refreshTtlDays =
      this.configService.get<number>("shopkeeperRefreshTtlDays") ?? 7;
    const refreshExpiresAt = new Date(
      Date.now() + refreshTtlDays * 24 * 60 * 60 * 1000
    );
    const refreshToken = generateOpaqueToken(36);
    const refreshTokenHash = sha256Hex(refreshToken);

    await this.prisma.shopkeeperSession.create({
      data: {
        userId: user.id,
        refreshTokenHash,
        expiresAt: refreshExpiresAt,
      },
    });

    const { accessToken, accessExpiresAt } = this.signAccessToken(user);

    return {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
      },
      accessToken,
      accessExpiresAt,
      refreshToken,
      refreshExpiresAt: refreshExpiresAt.toISOString(),
    };
  }

  async register(dto: RegisterShopkeeperDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.prisma.shopkeeperUser.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException({
        code: "EMAIL_ALREADY_REGISTERED",
        message: "An account with this email already exists.",
      });
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    const user = await this.prisma.shopkeeperUser.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        fullName: dto.fullName.trim(),
        accountStatus: ShopkeeperAccountStatus.ACTIVE,
      },
      select: { id: true, email: true, fullName: true },
    });

    return this.issueSessionTokens(user);
  }

  async login(dto: LoginShopkeeperDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.prisma.shopkeeperUser.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      throw new UnauthorizedException({
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password.",
      });
    }

    const validPassword = await argon2.verify(user.passwordHash, dto.password);
    if (!validPassword) {
      throw new UnauthorizedException({
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password.",
      });
    }

    if (user.accountStatus !== ShopkeeperAccountStatus.ACTIVE) {
      throw new ForbiddenException({
        code: "ACCOUNT_SUSPENDED",
        message: "This shopkeeper account is suspended.",
      });
    }

    return this.issueSessionTokens({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
    });
  }

  async refresh(dto: RefreshTokenDto) {
    const tokenHash = sha256Hex(dto.refreshToken.trim());
    const session = await this.prisma.shopkeeperSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            accountStatus: true,
          },
        },
      },
    });

    if (!session) {
      throw new UnauthorizedException({
        code: "INVALID_REFRESH_TOKEN",
        message: "Invalid refresh token.",
      });
    }

    // Reuse detection: if a rotated/revoked refresh token is presented, revoke all active user sessions
    if (session.revokedAt !== null) {
      await this.prisma.shopkeeperSession.updateMany({
        where: { userId: session.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException({
        code: "REFRESH_TOKEN_REUSED",
        message: "Refresh token was already used or revoked. Please log in again.",
      });
    }

    if (session.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException({
        code: "REFRESH_TOKEN_EXPIRED",
        message: "Refresh session has expired. Please log in again.",
      });
    }

    if (session.user.accountStatus !== ShopkeeperAccountStatus.ACTIVE) {
      throw new ForbiddenException({
        code: "ACCOUNT_SUSPENDED",
        message: "This shopkeeper account is suspended.",
      });
    }

    // Rotate refresh token atomically
    const refreshTtlDays =
      this.configService.get<number>("shopkeeperRefreshTtlDays") ?? 7;
    const newExpiresAt = new Date(
      Date.now() + refreshTtlDays * 24 * 60 * 60 * 1000
    );
    const newRefreshToken = generateOpaqueToken(36);
    const newRefreshHash = sha256Hex(newRefreshToken);

    await this.prisma.$transaction(async (tx) => {
      await tx.shopkeeperSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      });
      await tx.shopkeeperSession.create({
        data: {
          userId: session.userId,
          refreshTokenHash: newRefreshHash,
          expiresAt: newExpiresAt,
        },
      });
    });

    const { accessToken, accessExpiresAt } = this.signAccessToken(session.user);

    return {
      user: {
        id: session.user.id,
        email: session.user.email,
        fullName: session.user.fullName,
      },
      accessToken,
      accessExpiresAt,
      refreshToken: newRefreshToken,
      refreshExpiresAt: newExpiresAt.toISOString(),
    };
  }

  async logout(dto: RefreshTokenDto) {
    const tokenHash = sha256Hex(dto.refreshToken.trim());
    await this.prisma.shopkeeperSession.updateMany({
      where: { refreshTokenHash: tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { loggedOut: true };
  }
}
