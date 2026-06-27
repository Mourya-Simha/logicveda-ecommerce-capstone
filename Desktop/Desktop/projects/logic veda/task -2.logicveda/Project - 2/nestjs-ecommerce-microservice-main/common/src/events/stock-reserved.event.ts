export class StockReservedEvent {
    orderId: number;
    userId: number;
    items: {
        productId: number;
        quantity: number;
        reservedStock: number;
    }[];

    toString() {
        return JSON.stringify(this);
    }
}

export class StockReservationFailedEvent {
    orderId: number;
    userId: number;
    reason: string;

    toString() {
        return JSON.stringify(this);
    }
}
