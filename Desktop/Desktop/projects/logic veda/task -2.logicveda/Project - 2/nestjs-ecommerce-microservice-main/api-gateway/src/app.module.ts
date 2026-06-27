import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { CartModule } from './cart/cart.module';
import { UsersModule } from './users/users.module';
import { OrdersModule } from './orders/orders.module';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ProductsModule } from './products/products.module';
import { ShippingModule } from './shipping/shipping.module';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ResponseInterceptor } from './common/interceptors/transform-response.interceptor';
import { HttpLoggingInterceptor } from './common/interceptors/logging.interceptor';
import { CorrelationIdMiddleware } from '@my/common';

@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [
        {
          ttl: 60000,
          limit: 1000,
        },
      ],
    }),
    UsersModule,
    ProductsModule,
    AuthModule,
    OrdersModule,
    CartModule,
    ShippingModule,
  ],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: HttpLoggingInterceptor,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
// ─── F-08: Apply CorrelationIdMiddleware globally ───────────────────────────
// NestMiddleware registered via configure() runs on every HTTP route that passes
// through the api-gateway. Using forRoutes('*') ensures coverage of all paths.
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*');
  }
}
